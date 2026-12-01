import type { FastifyInstance, FastifyRequest } from 'fastify';
import { randomUUID, createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DomainError } from '../../packages/domain/project.ts';
import { ProjectService } from '../../packages/projects/service.ts';
import { WorkspaceService } from '../../packages/workspace/workspace.ts';
import type { ProjectRepository } from '../../packages/database/repository.ts';
import { RunStore } from '../../packages/factory/store.ts';
import type { JobQueue } from '../../packages/factory/queue.ts';
import type { RunState } from '../../packages/factory/contracts.ts';
import { RequirementApproval } from '../../packages/factory/requirements.ts';
import { PlanRevisions } from '../../packages/testing/plan-revisions.ts';
import { uncoveredRequirements } from '../../packages/testing/coverage.ts';
import { TestImport } from '../../packages/testing/test-import.ts';
import { ReleaseService } from '../../packages/release/service.ts';
import { RemoteRepository, remoteConfig } from '../../packages/release/remote.ts';
interface Params {
    id: string;
    run: string;
}
export class FactoryRoutes {
    private readonly projects: ProjectService;
    private readonly workspace: WorkspaceService;
    private readonly repo: ProjectRepository;
    private readonly store: RunStore;
    private readonly queue: Pick<JobQueue, 'active' | 'enqueue'>;
    private readonly user: (req: FastifyRequest) => string;
    constructor(projects: ProjectService, workspace: WorkspaceService, repo: ProjectRepository, store: RunStore, queue: Pick<JobQueue, 'active' | 'enqueue'>, user: (req: FastifyRequest) => string) { this.projects = projects; this.workspace = workspace; this.repo = repo; this.store = store; this.queue = queue; this.user = user; }
    private async state(req: FastifyRequest<{
        Params: Params;
    }>): Promise<RunState> {
        await this.projects.get(this.user(req), req.params.id);
        try {
            return await this.store.load(req.params.id, req.params.run);
        }
        catch {
            throw new DomainError('Durchlauf nicht gefunden.', 404);
        }
    }
    private async unlocked(id: string) {
        if (await this.queue.active(id))
            throw new DomainError('Ein Entwicklungsauftrag läuft bereits.', 409);
    }
    private async safe<T>(work: () => Promise<T>): Promise<T> {
        try {
            return await work();
        }
        catch (e) {
            if (e instanceof DomainError)
                throw e;
            throw new DomainError(e instanceof Error ? e.message.slice(0, 400) : 'Aktion fehlgeschlagen.', 409);
        }
    }
    register(app: FastifyInstance) {
        const root = '/api/projects/:id/factory';
        app.get<{
            Params: Params;
        }>(root, async (req) => { await this.projects.get(this.user(req), req.params.id); return (await this.store.list(req.params.id)).map(({ concepts, proposedRequirements, conceptRevision, plan, report, baseline, approvedRequirements, functionalPlan, testReviewFeedback, legacyRegression, revisionRequest, events, ...r }) => ({ ...r, events: [events[0], ...events.slice(-1)].filter((e, i, a) => i === 0 || e !== a[0]) })); });
        app.get<{
            Params: Params;
        }>(root + '/:run', async (req) => { const s = await this.state(req); return { ...s, concepts: s.concepts?.map(c => ({ ...c, prototype: '' })) }; });
        app.post<{
            Params: Params;
            Body: {
                request?: unknown;
                cycles?: unknown;
                mode?: unknown;
                testDepth?: unknown;
            };
        }>(root, async (req) => this.safe(async () => {
            const p = await this.projects.get(this.user(req), req.params.id);
            return this.repo.withProjectLock(p.id, async () => {
                await this.unlocked(p.id);
                const request = req.body?.request, cycles = Number(req.body?.cycles ?? 3);
                if (typeof request !== 'string' || !request.trim() || request.length > 30000 || !Number.isInteger(cycles) || cycles < 1 || cycles > 8)
                    throw new DomainError('Auftrag oder Zyklen ungültig.');
                const mode = p.mode === 'test' || req.body?.mode === 'test' ? 'test' : p.originalHash || await this.hasRelease(p.id) ? 'modify' : 'create';
                const s: RunState = { id: randomUUID(), projectId: p.id, status: 'queued', base: await this.workspace.head(p.id), request, mode, maxCycles: cycles, events: [{ at: new Date().toISOString(), message: 'Auftrag angelegt.' }] };
                s.manualTestApproval = true;
                s.testDepth = req.body.testDepth === 'basic' || req.body.testDepth === 'deep' ? req.body.testDepth : 'standard';
                s.jobKind = mode === 'test' ? 'develop' : 'concept';
                await this.store.save(s);
                await this.enqueue(s, s.jobKind);
                return s;
            });
        }));
        app.post<{
            Params: Params;
            Body: { selected?: unknown; instruction?: unknown; requirementsDraft?: unknown };
        }>(root + '/:run/refine-concept', async (req) => this.safe(async () => {
            const initial = await this.state(req);
            return this.repo.withProjectLock(initial.projectId, async () => {
                await this.unlocked(initial.projectId);
                const source = await this.state(req);
                const { selected, instruction, requirementsDraft } = req.body ?? {};
                if (source.status !== 'concept_ready' || source.mode === 'test' || typeof selected !== 'number'
                    || !Number.isInteger(selected) || !source.concepts?.[selected]
                    || source.base !== await this.workspace.head(source.projectId))
                    throw new DomainError('Basisentwurf nicht mehr gültig.');
                if (typeof instruction !== 'string' || !instruction.trim() || instruction.length > 4000)
                    throw new DomainError('Änderungswunsch mit 1–4000 Zeichen erforderlich.');
                if (requirementsDraft !== undefined && typeof requirementsDraft !== 'string')
                    throw new DomainError('Anforderungsentwurf muss Text sein.');
                const draft = requirementsDraft?.trim()
                    ? new RequirementApproval().fromText(requirementsDraft).map(r => r.description).join('\n')
                    : undefined;
                const s: RunState = {
                    id: randomUUID(), projectId: source.projectId, status: 'queued',
                    base: source.base, request: source.request, mode: source.mode, maxCycles: source.maxCycles,
                    testDepth: source.testDepth, manualTestApproval: source.manualTestApproval,
                    jobKind: 'concept',
                    conceptRevision: { sourceRunId: source.id, variant: selected, instruction: instruction.trim(), requirementsDraft: draft },
                    events: [{ at: new Date().toISOString(), message: 'Neue Varianten zur Verfeinerung eingeplant.' }],
                };
                await this.store.save(s);
                await this.enqueue(s, 'concept');
                return s;
            });
        }));
        app.post<{
            Params: Params;
            Body: {
                selected?: unknown;
                requirements?: unknown;
                manualTestApproval?: unknown;
            };
        }>(root + '/:run/approve', async (req) => this.safe(async () => {
            const initial = await this.state(req);
            return this.repo.withProjectLock(initial.projectId, async () => {
                await this.unlocked(initial.projectId);
                const s = await this.state(req);
                const selected = req.body?.selected;
                if (s.status !== 'concept_ready' || typeof selected !== 'number' || !Number.isInteger(selected) || !s.concepts?.[selected] || s.base !== await this.workspace.head(s.projectId))
                    throw new DomainError('Konzept nicht mehr gültig.');
                if (typeof req.body.requirements !== 'string')
                    throw new DomainError('Fachliche Anforderungen ausdrücklich bestätigen.');
                s.approvedRequirements = new RequirementApproval().fromText(req.body.requirements);
                s.manualTestApproval = req.body.manualTestApproval !== false;
                s.selected = selected;
                s.jobKind = 'develop';
                await this.store.event(s, 'queued', 'Konzept ausdrücklich freigegeben.');
                await this.enqueue(s, 'develop');
                return s;
            });
        }));
        app.post<{
            Params: Params;
            Body: {
                hash?: unknown;
            };
        }>(root + '/:run/approve-tests', async (req) => this.safe(async () => {
            const initial = await this.state(req);
            return this.repo.withProjectLock(initial.projectId, async () => {
                await this.unlocked(initial.projectId);
                const s = await this.state(req);
                if (s.status !== 'test_plan_ready' || s.base !== await this.workspace.head(s.projectId)) throw new DomainError('Testplan nicht mehr gültig.');
                await new PlanRevisions(this.store).approve(s,req.body?.hash);
                s.jobKind = 'implement-'+randomUUID();
                await this.store.event(s, 'queued', 'Testplan fachlich bestätigt.');
                await this.enqueue(s, s.jobKind);
                return s;
            });
        }));
        app.post<{Params:Params;Body:{hash?:unknown;patch?:unknown;instruction?:unknown;file?:unknown;fillCoverage?:unknown}}>(root+'/:run/revise-tests',async req=>this.safe(async()=>{
            const initial=await this.state(req);
            return this.repo.withProjectLock(initial.projectId,async()=>{
                await this.unlocked(initial.projectId);
                const s=await this.state(req), revisions=new PlanRevisions(this.store);
                if(s.status!=='test_plan_ready'||s.base!==await this.workspace.head(s.projectId))throw new DomainError('Testplan nicht bearbeitbar.');
                revisions.assertCurrent(s,req.body?.hash);
                const body=req.body;
                if([body.patch,body.instruction,body.file,body.fillCoverage].filter(v=>v!==undefined).length!==1)throw new DomainError('Genau eine Änderungsaktion erforderlich.');
                if (body.fillCoverage !== undefined) {
                    if (body.fillCoverage !== true || !uncoveredRequirements(s.functionalPlan!).length)
                        throw new DomainError('Keine offenen Anforderungen für diese Ergänzung.');
                    s.jobKind = 'revise-coverage-' + randomUUID();
                    await this.store.event(s, 'queued', 'Ergänzung fehlender Sollprüfungen vorgemerkt.');
                    await this.enqueue(s, s.jobKind);
                    return s;
                }
                if(body.instruction!==undefined){
                    if(typeof body.instruction!=='string'||!body.instruction.trim()||body.instruction.length>10000)throw new DomainError('Änderungsauftrag ungültig.');
                    s.revisionRequest=body.instruction;s.jobKind='revise-'+randomUUID();
                    await this.store.event(s,'queued','KI-Überarbeitung vorgemerkt.');await this.enqueue(s,s.jobKind);return s;
                }
                const imported=body.file!==undefined?await new TestImport().parse(body.file):undefined;
                const next=revisions.patch(s.functionalPlan!,imported?imported.patch:body.patch,s.approvedRequirements,imported?'imported':'manual');
                if(imported)await revisions.archiveImport(s,imported.name,imported.base64,imported.hash);
                await revisions.save(s,next,imported?'Dateiimport':'Manuelle Änderung');return s;
            });
        }));
        app.post<{
            Params: Params;
            Body: {
                version?: unknown;
                notes?: unknown;
            };
        }>(root + '/:run/release', async (req) => this.safe(async () => {
            const initial = await this.state(req);
            return this.repo.withProjectLock(initial.projectId, async () => {
                await this.unlocked(initial.projectId);
                const s = await this.state(req);
                if (typeof req.body?.version !== 'string' || typeof req.body?.notes !== 'string' || req.body.notes.length > 20000)
                    throw new DomainError('Version/Release Notes fehlen.');
                return { commit: await new ReleaseService(this.store, this.workspace).release(s, req.body.version, req.body.notes) };
            });
        }));
        app.post<{
            Params: Params;
        }>(root + '/:run/restore', async (req) => this.safe(async () => {
            const original = await this.state(req);
            return this.repo.withProjectLock(original.projectId, async () => {
                await this.unlocked(original.projectId);
                if (original.status !== 'released' || !original.version)
                    throw new DomainError('Nur freigegebene Versionen können wiederhergestellt werden.');
                const s: RunState = { id: randomUUID(), projectId: original.projectId, status: 'queued', base: await this.workspace.head(original.projectId), request: 'Bewusste Wiederherstellung von v' + original.version, mode: 'modify', maxCycles: 1, restoreFrom: 'v' + original.version, events: [{ at: new Date().toISOString(), message: 'Historische Version zur erneuten Prüfung vorgemerkt.' }] };
                s.jobKind = 'restore';
                await this.store.save(s);
                await this.enqueue(s, 'restore');
                return s;
            });
        }));
        app.get<{
            Params: Params & {
                file: string;
            };
        }>(root + '/:run/files/:file', async (req, reply) => {
            const s = await this.state(req);
            const name = req.params.file;
            try {
                const data = await this.store.read(s, name);
                return reply.header('Content-Disposition', `attachment; filename="${name}"`).type('application/octet-stream').send(data);
            }
            catch {
                throw new DomainError('Datei nicht verfügbar.', 404);
            }
        });
        app.get<{
            Params: Params & {
                browser: string;
                caseId: string;
            };
        }>(root + '/:run/screenshots/:browser/:caseId', async (req, reply) => {
            const s = await this.state(req);
            const prefix = s.mode === 'test' ? 'baseline' : `cycle-${s.cycle}`;
            const report = JSON.parse(await this.store.read(s, prefix + '-report.json')) as import('../../packages/factory/contracts.ts').TestReport;
            const screenshot = report.results.find(r => r.browser === req.params.browser && r.id === req.params.caseId)?.screenshot;
            if (!screenshot || screenshot.length > 250000 || !/^[A-Za-z0-9+/=]+$/.test(screenshot))
                throw new DomainError('Screenshot nicht verfügbar.', 404);
            const bytes = Buffer.from(screenshot, 'base64');
            if (bytes[0] !== 255 || bytes[1] !== 216)
                throw new DomainError('Screenshotformat ungültig.', 404);
            return reply.type('image/jpeg').send(bytes);
        });
        app.get<{
            Params: Params;
        }>(root + '/:run/knowledge', async (req) => {
            const s = await this.state(req);
            try {
                return JSON.parse(await this.store.read(s, 'knowledge.json'));
            }
            catch {
                throw new DomainError('Dokumentation noch nicht verfügbar.', 404);
            }
        });
        app.get<{
            Params: Params;
            Querystring: {
                variant?: string;
            };
        }>(root + '/:run/preview', async (req) => this.safe(async () => {
            const s = await this.state(req);
            const origin = process.env.PREVIEW_ORIGIN, key = process.env.PREVIEW_SECRET;
            if (!origin || !key)
                throw new DomainError('Separate Preview-Site nicht eingerichtet.', 503);
            const variant = req.query.variant;
            const file = variant !== undefined ? 'concept-' + Number(variant) + '.html' : 'app.html';
            if (variant !== undefined) {
                const concept = s.concepts?.[Number(variant)];
                if (!concept)
                    throw new DomainError('Konzept fehlt.', 404);
                await this.store.read(s, file);
            }
            else
                await this.store.read(s, file);
            const payload = Buffer.from(JSON.stringify({ p: s.projectId, r: s.id, f: file, exp: Date.now() + 3600000 })).toString('base64url');
            const sig = createHmac('sha256', key).update(payload).digest('base64url');
            return { url: origin.replace(/\/$/, '') + '/view/' + payload + '.' + sig };
        }));
        app.post<{
            Params: Params;
            Body: {
                provider?: unknown;
                repo?: unknown;
                base?: unknown;
                action?: unknown;
                confirmHistory?: unknown;
            };
        }>(root + '/:run/remote', async (req) => this.safe(async () => {
            const initial = await this.state(req);
            return this.repo.withProjectLock(initial.projectId, async () => {
                await this.unlocked(initial.projectId);
                const s = await this.state(req);
                const remote = new RemoteRepository(remoteConfig(req.body), s.projectId), dir = this.workspace.path(s.projectId), action = req.body.action;
                if (action === 'pull') {
                    const commit = await remote.fetch(dir);
                    const html = await remote.inspect(dir, commit);
                    const incoming: RunState = { id: randomUUID(), projectId: s.projectId, status: 'queued', base: await this.workspace.head(s.projectId), request: 'Remote-Stand ' + commit + ' prüfen; keine Änderung übernehmen.', mode: 'test', maxCycles: 1, incomingCommit: commit, events: [{ at: new Date().toISOString(), message: 'Remote-HTML abgerufen, lokale Version unverändert.' }] };
                    incoming.status = 'preparing';
                    await this.store.save(incoming);
                    await this.store.file(incoming, 'incoming.html', html);
                    await this.store.file(incoming, 'incoming-inventory.json', JSON.stringify(await remote.inventory(dir, commit, incoming.base), null, 2));
                    try {
                        await this.store.file(incoming, 'incoming-diff.patch', await remote.diff(dir, commit, incoming.base));
                    }
                    catch {
                        await this.store.file(incoming, 'incoming-diff-unavailable.txt', 'Diff überschreitet das Prüflimit oder ist nicht lesbar.');
                    }
                    incoming.jobKind = 'develop';
                    incoming.manualTestApproval=true;
                    await this.store.event(incoming, 'queued', 'Remote-Testauftrag vollständig gespeichert.');
                    await this.enqueue(incoming, 'develop');
                    return { commit, runId: incoming.id, message: 'Remote-HTML separat gesichert; Testlauf eingeplant. Nicht automatisch übernommen.' };
                }
                if (req.body.confirmHistory !== true)
                    throw new DomainError('Übertragung der gesamten Git-Historie ausdrücklich bestätigen.');
                if (s.status !== 'released' || !s.version)
                    throw new DomainError('Zuerst lokale Version freigeben.');
                if (action === 'bootstrap') {
                    await remote.bootstrap(dir, s.version);
                    return { message: 'Leeres Repository initialisiert.' };
                }
                if (action !== 'push' && action !== 'request')
                    throw new DomainError('Aktion ungültig.');
                const notes = await readFile(join(dir, 'releases', 'v' + s.version, 'RELEASE_NOTES.md'), 'utf8');
                const report = s.report!;
                const description = notes + '\n\n## Qualitätsnachweise\n' + report.results.filter(r => r.status === 'passed').length + '/' + report.results.length + ' Browserprüfungen bestanden.\nBuild SHA-256: ' + s.hash + '\nDokumentation und Testnachweise: releases/v' + s.version + '/\n';
                const result = await remote.publish(dir, s.version, description, action === 'request');
                await this.store.file(s, 'remote-' + Date.now() + '.json', JSON.stringify({ provider: req.body.provider, repo: req.body.repo, base: req.body.base, action, result, at: new Date().toISOString() }, null, 2));
                return result;
            });
        }));
    }
    private async enqueue(s: RunState, kind: string) {
        try {
            await this.queue.enqueue(s.projectId, s.id, kind);
        }
        catch (e) {
            await this.store.event(s, 'blocked', 'Queue-Eintrag fehlgeschlagen. Auftrag prüfen.');
            throw e;
        }
    }
    private async hasRelease(id: string) {
        try {
            await readFile(join(this.workspace.path(id), 'dist', 'app.html'));
            return true;
        }
        catch {
            return false;
        }
    }
}
