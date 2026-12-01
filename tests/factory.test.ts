import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { FactoryRoutes } from '../apps/api/factory-routes.ts';
import { ProjectService } from '../packages/projects/service.ts';
import type { ProjectRepository } from '../packages/database/repository.ts';
import { WorkspaceService } from '../packages/workspace/workspace.ts';
import { GitService } from '../packages/workspace/git.ts';
import { RunStore } from '../packages/factory/store.ts';
import { FactoryEngine } from '../packages/factory/engine.ts';
import { ReleaseService } from '../packages/release/service.ts';
import { FixtureGenerator } from '../packages/testing/fixtures.ts';
import { SingleHtmlBuilder, sha256 } from '../packages/factory/build.ts';
import { testPlan, passed } from '../packages/factory/validate.ts';
import { PlanRevisions } from '../packages/testing/plan-revisions.ts';
import { ModulePlanner } from '../packages/factory/module-planner.ts';
import { remoteConfig } from '../packages/release/remote.ts';
import type { RunState, JsonProvider, BrowserRunner, TestPlan, TestReport } from '../packages/factory/contracts.ts';
const rawPlan = { requirements: [{ id: 'R1', description: 'Berechnung' }], datasets: [{ id: 'data', seed: 42, count: 5, fields: [{ name: 'amount', type: 'integer', min: 1, max: 10 }] }], cases: [{ id: 'T1', requirement: 'R1', title: 'Rechnet', steps: [{ action: 'text', selector: '#total', expected: '42' }] }] };
const doc = Object.fromEntries(['APPLICATION_BEHAVIOR', 'FUNCTIONAL_SPEC', 'DATA_MODEL', 'BUSINESS_RULES', 'ARCHITECTURE', 'DESIGN', 'KNOWN_ISSUES'].map(k => [k, 'Testdokumentation – ' + k]));
const shell = '<!doctype html><html><head><!--FACTORY_CSS--></head><body><span id="total"></span><!--FACTORY_JS--></body></html>';
class FakeModel implements JsonProvider {
    calls: string[] = [];
    inputs: unknown[] = [];
    allowCoverage = true;
    reviewFindings?: string;
    async generate<T>(task: string, _input: unknown): Promise<T> {
        this.calls.push(task);
        this.inputs.push(_input);
        let out: unknown;
        if (task.startsWith('Concept Requirements Agent')) {
            const input = _input as { request: string; instructions?: string[] };
            out = { requirements: [input.request, ...(input.instructions ?? [])] };
        }
        else if (task.startsWith('Concept Agent')) {
            const round = (_input as { refinement?: { instructions: string[] } }).refinement?.instructions.length ?? 0;
            out = { concepts: ['A', 'B', 'C'].map(title => ({ title, description: 'Kompakt', tradeoffs: 'Klein', prototype: `<h1>${title} / ${round}</h1>` })) };
        }
        else if (task.startsWith('Unabhängiger Test Review'))
            out = { approved: this.reviewFindings === undefined, findings: this.reviewFindings ?? 'OK' };
        else if (task.startsWith('Unabhängiger Test Agent: Ergänze gezielt'))
            out = { upsertCases: this.allowCoverage ? [{ id: 'COVER-R2', requirements: ['R2'], title: 'Summenzeile prüfen', steps: [{ action: 'text', target: 'Summenzeile', expected: '42' }] }] : [] };
        else if (task.startsWith('Unabhängiger Test Agent'))
            out = {...rawPlan,cases:rawPlan.cases.map(c=>({id:c.id,title:c.title,requirements:[c.requirement],category:'Berechnung',steps:c.steps.map(({selector,...step})=>({...step,target:'Gesamtsumme'}))}))};
        else if (task.startsWith('Unabhängiger UI Discovery'))
            out = {bindings:(_input as {contract:{caseId:string;index:number}[]}).contract.map(c=>({caseId:c.caseId,index:c.index,selector:'#total'}))};
        else if (task.startsWith('Architecture'))
            out = { html: shell, css: '', tasks: [{ name: 'calc', goal: 'Berechnung', contract: 'globalThis.calculate', dependencies: [] }, { name: 'ui', goal: 'Anzeige', contract: 'span#total', dependencies: ['calc'] }] };
        else if (task.startsWith('Module Coding'))
            out = { code: task && 'globalThis.testValue=42;document.getElementById("total").textContent="42";' };
        else if (task.startsWith('Coding Agent'))
            out = { html: '<!doctype html><span id="total">42</span>', css: '', modules: [], imported: true };
        else if (task.startsWith('Documentation'))
            out = doc;
        else
            throw Error(task);
        return structuredClone(out) as T;
    }
}
class FakeRunner implements BrowserRunner {
    calls = 0;
    private readonly failFirst: boolean;
    constructor(failFirst = false) { this.failFirst = failFirst; }
    async test(html: string, plan: TestPlan, _datasets: Record<string, string>): Promise<TestReport> { this.calls++; return { artifactHash: sha256(html), browsers: { chrome: 'test-double', firefox: 'test-double' }, results: ['chrome', 'firefox'].flatMap(browser => plan.cases.map(c => ({ id: c.id, browser, status: this.failFirst && this.calls === 1 ? 'failed' as const : 'passed' as const }))) }; }
}
async function setup(mode: 'create' | 'modify' | 'test' = 'create') { const root = await mkdtemp(join(tmpdir(), 'factory-test-')); const projectId = randomUUID(), id = randomUUID(), workspace = new WorkspaceService(root), store = new RunStore(root); await workspace.create(projectId, { name: 'Test', mode, requirements: 'Berechnung', html: mode === 'create' ? undefined : Buffer.from('<span id="total">42</span>').toString('base64') }); const state: RunState = { id, projectId, status: 'queued', base: await workspace.head(projectId), request: 'Berechnung', mode, maxCycles: 2, events: [{ at: new Date().toISOString(), message: 'Start' }] }; await store.save(state); return { root, workspace, store, state }; }
test('Validierung verhindert fehlende Assertions und ungetestete Anforderungen', () => { assert.equal(testPlan(rawPlan).cases.length, 1); const p = structuredClone(rawPlan); p.cases[0].steps = [{ action: 'click', selector: '#total', expected: '42' }]; assert.throws(() => testPlan(p)); const q = structuredClone(rawPlan); q.requirements.push({ id: 'R2', description: 'Ungetestet' }); assert.throws(() => testPlan(q)); });
test('Reproduzierbare Fixtures und Datenbereiche', () => {
    const d = testPlan(rawPlan).datasets[0], g = new FixtureGenerator();
    const a = g.generate(d);
    assert.equal(a, g.generate(d));
    assert.notEqual(a, g.generate({ ...d, seed: 43 }));
    assert.ok(JSON.parse(a).every((r: {
        amount: number;
    }) => r.amount >= 1 && r.amount <= 10));
});
test('Build deterministisch, Platzhalter und Modulgrenzen validiert', () => { const b = new SingleHtmlBuilder(), s = { html: shell, css: 'body{color:black}', modules: [{ name: 'core', code: 'window.x=1;' }] }; assert.equal(b.build(s), b.build(s)); assert.ok(b.build(s).includes('window.x=1;')); assert.throws(() => b.build({ ...s, html: '<p>kein Template</p>' })); assert.throws(() => b.build({ ...s, modules: [{ name: 'bad', code: '</script>' }] })); });
test('Quality Gate verlangt beide Browser, alle Testfälle und exakten Hash', () => { const plan = testPlan(rawPlan); const report: TestReport = { artifactHash: 'abc', browsers: { chrome: '1', firefox: '2' }, results: [{ id: 'T1', browser: 'chrome', status: 'passed' }, { id: 'T1', browser: 'firefox', status: 'passed' }] }; assert.ok(passed(report, plan, 'abc')); assert.equal(passed(report, plan, 'wrong'), false); assert.equal(passed({ ...report, results: report.results.slice(0, 1) }, plan, 'abc'), false); });
test('Modulplan weist Zyklen bzw. falsche Reihenfolge zurück', async () => { const ai: JsonProvider = { async generate<T>() { return { html: shell, css: '', tasks: [{ name: 'a', goal: 'A', contract: 'A', dependencies: ['b'] }, { name: 'b', goal: 'B', contract: 'B', dependencies: ['a'] }] } as T; } }; await assert.rejects(new ModulePlanner(ai).plan({}), /topologisch/); });
test('Konzept-Agent korrigiert einen ungültigen Vorschlag einmal vor der Freigabe', async () => {
    const { root, workspace, store, state } = await setup();
    try {
        const valid = ['A', 'B', 'C'].map(title => ({
            title, description: 'Entwurf ' + title, tradeoffs: 'Kompaktes Layout', prototype: `<h1>${title}</h1>`,
        }));
        const invalid = { concepts: [valid[0], { ...valid[1], tradeoffs: ['Kompakt'] }, valid[2]] };
        const tasks: string[] = [];
        let correct = true;
        const model: JsonProvider = {
            async generate<T>(task: string): Promise<T> {
                tasks.push(task);
                if (task.startsWith('Concept Requirements Agent'))
                    return { requirements: ['Berechnung'] } as T;
                return (task.includes('Validierungsfehler') && correct ? { concepts: valid } : invalid) as T;
            },
        };
        const engine = new FactoryEngine(store, workspace, model, new FakeRunner());
        await engine.execute(state, 'concept');
        assert.equal(tasks.length, 3);
        assert.match(tasks[1], /^Concept Agent:.*Vorschlag 2 \/ tradeoffs/);
        assert.equal(state.status, 'concept_ready');
        assert.deepEqual(state.concepts, valid);
        assert.equal(await store.read(state, 'concept-2.html'), '<h1>C</h1>');

        correct = false;
        const newRun = { ...state, id: randomUUID(), status: 'queued' as const, concepts: undefined };
        await assert.rejects(engine.execute(newRun, 'concept'), /Vorschlag 2 \/ tradeoffs.*JSON-String/);
        assert.equal(tasks.length, 5);
        assert.equal(newRun.status, 'concepting');
        assert.equal(newRun.concepts, undefined);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('Konzeptverfeinerung erhält frühere Entwürfe und bindet die Anforderungen erst bei Freigabe', async () => {
    const { root, workspace, store, state } = await setup();
    const app = Fastify();
    try {
        const repo: ProjectRepository = {
            async find(owner, id) {
                return id === state.projectId && owner === 'admin'
                    ? { id, ownerId: owner, name: 'Test', mode: 'create', status: 'draft', requirements: state.request, originalHash: null, createdAt: '', updatedAt: '' }
                    : null;
            },
            async withProjectLock(_id, work) { return work(); },
            async list() { return []; },
            async insert() {},
            async updateRequirements() {},
        };
        const jobs: { run: string; kind: string }[] = [];
        const queue = {
            async active() { return jobs.length > 0; },
            async enqueue(_project: string, run: string, kind: string) { jobs.push({ run, kind }); },
        };
        new FactoryRoutes(new ProjectService(repo, workspace), workspace, repo, store, queue, () => 'admin').register(app);
        const model = new FakeModel();
        const engine = new FactoryEngine(store, workspace, model, new FakeRunner());
        const api = '/api/projects/' + state.projectId + '/factory/';
        await engine.execute(state, 'concept');
        assert.equal(state.proposedRequirements, 'Berechnung');
        assert.equal(state.approvedRequirements, undefined);
        const original = await store.load(state.projectId, state.id);

        const refine = async (parent: RunState, selected: number, instruction: string, requirementsDraft?: string) => {
            const response = await app.inject({ method: 'POST', url: api + parent.id + '/refine-concept', payload: { selected, instruction, requirementsDraft } });
            assert.equal(response.statusCode, 200, response.body);
            const child = response.json<RunState>();
            assert.deepEqual(jobs.shift(), { run: child.id, kind: 'concept' });
            assert.equal(child.status, 'queued');
            assert.equal(child.approvedRequirements, undefined);
            await engine.execute(child, 'concept');
            assert.equal(child.concepts?.length, 3);
            assert.equal(child.request, state.request);
            return child;
        };
        const first = await refine(state, 1, 'Tabelle kompakt darstellen', 'Berechnung pro Sparkasse');
        const second = await refine(first, 2, 'Summenzeile ergänzen');
        assert.equal(first.proposedRequirements, 'Berechnung\nTabelle kompakt darstellen');
        assert.equal(second.proposedRequirements, 'Berechnung\nTabelle kompakt darstellen\nSummenzeile ergänzen');
        assert.deepEqual(await store.load(state.projectId, state.id), original);
        const designs = model.inputs.filter((_, index) => model.calls[index].startsWith('Concept Agent'));
        const refined = designs[1] as { refinement: { selected: unknown; requirementsDraft: string } };
        assert.deepEqual(refined.refinement.selected, state.concepts?.[1]);
        assert.equal(refined.refinement.requirementsDraft, 'Berechnung pro Sparkasse');
        const latest = designs[2] as { refinement: { selected: unknown; instructions: string[] } };
        assert.deepEqual(latest.refinement.selected, first.concepts?.[2]);
        assert.deepEqual(latest.refinement.instructions, ['Tabelle kompakt darstellen', 'Summenzeile ergänzen']);

        const approve = await app.inject({
            method: 'POST', url: api + second.id + '/approve',
            payload: { selected: 0, requirements: 'Summe je Sparkasse anzeigen\nSummenzeile anzeigen', manualTestApproval: false },
        });
        assert.equal(approve.statusCode, 200, approve.body);
        assert.deepEqual(jobs.shift(), { run: second.id, kind: 'develop' });
        const approved = await store.load(state.projectId, second.id);
        assert.deepEqual(approved.approvedRequirements, [
            { id: 'R1', description: 'Summe je Sparkasse anzeigen' },
            { id: 'R2', description: 'Summenzeile anzeigen' },
        ]);
        model.allowCoverage = false;
        await engine.execute(approved, 'develop');
        assert.equal(approved.status, 'test_plan_ready');
        assert.equal(approved.manualTestApproval, true);
        assert.equal(approved.functionalPlan?.requirements[0].description, 'Summe je Sparkasse anzeigen');
        const draft = (await store.load(state.projectId, second.id)).functionalPlan!;
        const revisions = new PlanRevisions(store);
        await assert.rejects(revisions.approve(approved, approved.functionalHash), /R2/);
        const fill = await app.inject({
            method: 'POST', url: api + second.id + '/revise-tests',
            payload: { hash: approved.functionalHash, fillCoverage: true },
        });
        assert.equal(fill.statusCode, 200, fill.body);
        const job = jobs.shift()!;
        assert.equal(job.run, second.id);
        assert.match(job.kind, /^revise-coverage-/);
        const revised = await store.load(state.projectId, second.id);
        model.allowCoverage = true;
        await engine.execute(revised, job.kind);
        assert.equal(revised.status, 'test_plan_ready');
        assert.equal(revised.revision, 2);
        assert.equal(revised.approvedFunctionalHash, undefined);
        assert.deepEqual(revised.functionalPlan?.cases.slice(0, draft.cases.length), draft.cases);
        const input = model.inputs[model.calls.findIndex(task => task.startsWith('Unabhängiger Test Agent: Ergänze gezielt'))] as { gaps: unknown };
        assert.deepEqual(input.gaps, [{ id: 'R2', description: 'Summenzeile anzeigen' }]);
        await revisions.approve(revised, revised.functionalHash);
    } finally {
        await app.close();
        await rm(root, { recursive: true, force: true });
    }
});
test('Erster Testplan ergänzt offene Anforderungen automatisch vor der manuellen Freigabe', async () => {
    const { root, workspace, store, state } = await setup();
    try {
        const model = new FakeModel();
        const runner = new FakeRunner();
        const engine = new FactoryEngine(store, workspace, model, runner);
        await engine.execute(state, 'concept');
        state.selected = 0;
        state.manualTestApproval = true;
        state.approvedRequirements = [...rawPlan.requirements, { id: 'R2', description: 'Summenzeile anzeigen' }];
        await engine.execute(state, 'develop');
        assert.equal(state.status, 'test_plan_ready');
        assert.equal(state.revision, 1);
        assert.equal(state.approvedFunctionalHash, undefined);
        assert.equal(state.functionalPlan?.cases.find(testCase => testCase.id === 'COVER-R2')?.steps[0].expected, '42');
        assert.equal(model.calls.filter(task => task.startsWith('Unabhängiger Test Agent: Ergänze gezielt')).length, 1);
        assert.equal(runner.calls, 0);
        await new PlanRevisions(store).approve(state, state.functionalHash);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('Abgelehnter Testplan zeigt vollständige Review-Hinweise und startet keine Implementierung', async () => {
    const { root, workspace, store, state } = await setup();
    try {
        const model = new FakeModel();
        const findings = ['T1: Abgleich der Werte für alle Vergleichsgruppen ergänzen. '.repeat(8), 'T2: Status nach erneutem Öffnen prüfen.'].join('\n');
        model.reviewFindings = findings;
        const runner = new FakeRunner();
        const engine = new FactoryEngine(store, workspace, model, runner);
        const revisions = new PlanRevisions(store);
        await engine.execute(state, 'concept');
        state.selected = 0;
        state.manualTestApproval = true;
        state.approvedRequirements = rawPlan.requirements;
        await engine.execute(state, 'develop');
        await revisions.approve(state, state.functionalHash);
        await engine.execute(state, 'implement-test');

        assert.ok(findings.length > 300);
        const rejected = await store.load(state.projectId, state.id);
        assert.equal(rejected.status, 'test_plan_ready');
        assert.equal(rejected.testReviewFeedback, findings);
        assert.equal(rejected.approvedFunctionalHash, undefined);
        assert.equal(runner.calls, 0);
        assert.ok(!model.calls.some(task => task.startsWith('Architecture')));

        await revisions.save(rejected, rejected.functionalPlan!, 'Überarbeitung');
        assert.equal((await store.load(state.projectId, state.id)).testReviewFeedback, undefined);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('Entwicklung mit Testdoubles: Konzeptfreigabe, Korrektur, echte Dateien/Git-Tag, unveränderlicher Testplan', async () => {
    const { root, workspace, store, state } = await setup();
    try {
        const model = new FakeModel(), runner = new FakeRunner(true), engine = new FactoryEngine(store, workspace, model, runner), release = new ReleaseService(store, workspace);
        await engine.execute(state, 'concept');
        assert.equal(state.status, 'concept_ready');
        await assert.rejects(engine.execute(state, 'develop'), /Konzeptfreigabe/);
        state.selected = 2;
        state.approvedRequirements = rawPlan.requirements;
        await engine.execute(state, 'develop');
        const architectureIndex = model.calls.findIndex(task => task.startsWith('Architecture'));
        const moduleIndex = model.calls.findIndex(task => task.startsWith('Module Coding'));
        assert.deepEqual((model.inputs[architectureIndex] as { selected: unknown }).selected, state.concepts?.[2]);
        assert.deepEqual((model.inputs[moduleIndex] as { context: { selected: unknown } }).context.selected, state.concepts?.[2]);
        assert.equal(state.cycle, 2);
        assert.equal(state.status, 'review');
        assert.equal(runner.calls, 2);
        assert.equal(await store.read(state, 'cycle-1-plan.json'), await store.read(state, 'cycle-2-plan.json'));
        assert.equal(await workspace.head(state.projectId), state.base);
        const commit = await release.release(state, '1.0.0', 'Erste Freigabe');
        assert.equal(state.status, 'released');
        assert.equal(await workspace.head(state.projectId), commit);
        assert.match(await new GitService().command(workspace.path(state.projectId), ['tag', '--list']), /v1.0.0/);
        assert.match(await readFile(join(workspace.path(state.projectId), 'knowledge', 'FUNCTIONAL_SPEC.md'), 'utf8'), /Testdokumentation/);
        assert.equal(sha256(await readFile(join(workspace.path(state.projectId), 'dist', 'app.html'))), state.hash);
        await assert.rejects(release.release(state, '1.0.0', 'Doppelt'));
    }
    finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('Nicht bestandener Durchlauf kann nicht freigegeben werden', async () => {
    const { root, workspace, store, state } = await setup();
    try {
        const engine = new FactoryEngine(store, workspace, new FakeModel(), new FakeRunner(true));
        state.maxCycles = 1;
        await engine.execute(state, 'concept');
        state.selected = 0;
        state.approvedRequirements = rawPlan.requirements;
        await engine.execute(state, 'develop');
        assert.equal(state.status, 'blocked');
        await assert.rejects(new ReleaseService(store, workspace).release(state, '1.0.0', 'Ungültig'));
        assert.equal(await workspace.head(state.projectId), state.base);
    }
    finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('Reiner Testlauf erhält Original und Projekt-Commit unverändert', async () => {
    const { root, workspace, store, state } = await setup('test');
    try {
        const engine = new FactoryEngine(store, workspace, new FakeModel(), new FakeRunner());
        await engine.execute(state, 'develop');
        assert.equal(state.status, 'test_complete');
        assert.equal(await workspace.head(state.projectId), state.base);
        assert.equal(await readFile(join(workspace.path(state.projectId), 'original', 'app.html'), 'utf8'), '<span id="total">42</span>');
        assert.ok(await store.read(state, 'baseline-report.json'));
        assert.ok(await store.read(state, 'knowledge.json'));
    }
    finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('Remote-Konfiguration akzeptiert nur GitHub/GitLab und sichere Refs', () => {
    assert.equal(remoteConfig({ provider: 'gitlab', repo: 'group/sub/project', base: 'main' }).provider, 'gitlab');
    for (const invalid of [{ provider: 'file', repo: 'a/b', base: 'main' }, { provider: 'github', repo: 'a/../b', base: 'main' }, { provider: 'github', repo: 'a/b', base: '--help' }])
        assert.throws(() => remoteConfig(invalid));
});
test('Folgeversion übernimmt Regressionstests, bleibt modular; Rollback wird neu geprüft und versioniert', async () => {
    const { root, workspace, store, state } = await setup();
    try {
        const model = new FakeModel(), runner = new FakeRunner(), engine = new FactoryEngine(store, workspace, model, runner), release = new ReleaseService(store, workspace);
        await engine.execute(state, 'concept');
        state.selected = 0;
        state.approvedRequirements = rawPlan.requirements;
        await engine.execute(state, 'develop');
        await release.release(state, '1.0.0', 'Initial');
        const second: RunState = { id: randomUUID(), projectId: state.projectId, base: await workspace.head(state.projectId), request: 'Erweiterung', mode: 'modify', status: 'queued', maxCycles: 1, events: [{ at: new Date().toISOString(), message: 'Start' }] };
        await store.save(second);
        await engine.execute(second, 'concept');
        second.selected = 0;
        second.approvedRequirements = rawPlan.requirements;
        await engine.execute(second, 'develop');
        assert.equal(second.status, 'review');
        assert.ok(state.plan!.cases.every(c => second.plan!.cases.some(x => JSON.stringify(x) === JSON.stringify(c))));
        assert.equal(JSON.parse(await store.read(second, 'cycle-1-source.json')).modules.length, 2);
        await release.release(second, '1.1.0', 'Erweiterung');
        const rollback: RunState = { id: randomUUID(), projectId: state.projectId, base: await workspace.head(state.projectId), request: 'Rollback auf 1.0.0', mode: 'modify', status: 'queued', maxCycles: 1, restoreFrom: 'v1.0.0', events: [{ at: new Date().toISOString(), message: 'Rollback' }] };
        await store.save(rollback);
        await engine.execute(rollback, 'restore');
        assert.equal(rollback.status, 'review');
        assert.equal(rollback.hash, state.hash);
        await release.release(rollback, '1.2.0', 'Rollback');
        assert.match(await new GitService().command(workspace.path(state.projectId), ['tag', '--list']), /v1.2.0/);
    }
    finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('R03/R04: Release prüft Rebuild, Fixtures und Dokumentation; Benutzerregeln bleiben erhalten', async () => {
    const { root, workspace, store, state } = await setup();
    try {
        const dir = workspace.path(state.projectId), git = new GitService();
        const { appendFile } = await import('node:fs/promises');
        await appendFile(join(dir, 'AGENTS.md'), '\nIndividuelle Projektregel.\n');
        state.base = await git.checkpoint(dir, 'Benutzerregel');
        const engine = new FactoryEngine(store, workspace, new FakeModel(), new FakeRunner()), release = new ReleaseService(store, workspace);
        await engine.execute(state, 'concept');
        state.selected = 0;
        state.approvedRequirements = rawPlan.requirements;
        await engine.execute(state, 'develop');
        assert.equal(state.status, 'review');
        const prefix = `cycle-${state.cycle}`, src = await store.read(state, prefix + '-source.json'), doc = await store.read(state, 'knowledge.json');
        const altered = JSON.parse(src);
        altered.modules[0].code += '\nglobalThis.unapproved=true;';
        await store.file(state, prefix + '-source.json', JSON.stringify(altered));
        await assert.rejects(release.release(state, '1.0.0', 'Fail'), /Rebuild/);
        await store.file(state, prefix + '-source.json', src);
        const fixture = prefix + '-fixture-' + state.plan!.datasets[0].id + '.json', data = await store.read(state, fixture);
        await store.file(state, fixture, '[]');
        await assert.rejects(release.release(state, '1.0.0', 'Fail'), /Fixture/);
        await store.file(state, fixture, data);
        await store.file(state, 'knowledge.json', doc + ' ');
        await assert.rejects(release.release(state, '1.0.0', 'Fail'), /verändert/);
        await store.file(state, 'knowledge.json', doc);
        assert.equal(await git.head(dir), state.base);
        await release.release(state, '1.0.0', 'OK');
        assert.match(await readFile(join(dir, 'AGENTS.md'), 'utf8'), /Individuelle Projektregel/);
        const manifest = JSON.parse(await readFile(join(dir, 'releases/v1.0.0/manifest.json'), 'utf8'));
        assert.ok(manifest.evidenceHashes['approved-test-plan.json']);
        assert.ok(manifest.evidenceSeal);
    }
    finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('R05: erster Import behält auch in einem oder beiden Browsern fehlgeschlagene Baseline-Fälle', async () => {
    const { root, workspace, store, state } = await setup('modify');
    try {
        const runner: BrowserRunner = { async test(html, p) { return { artifactHash: sha256(html), browsers: { chrome: 'double', firefox: 'double' }, results: ['chrome', 'firefox'].flatMap(browser => p.cases.map(c => ({ browser, id: c.id, status: 'failed' as const }))) }; } };
        const engine = new FactoryEngine(store, workspace, new FakeModel(), runner);
        state.maxCycles = 1;
        await engine.execute(state, 'concept');
        state.selected = 0;
        state.approvedRequirements = rawPlan.requirements;
        await engine.execute(state, 'develop');
        assert.equal(state.status, 'blocked');
        assert.equal(state.plan!.cases.length, 5);
        assert.equal(state.baseline!.results.length, 8);
    }
    finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('R05: isolierter Testlauf speichert Tests zur Wiederverwendung, ohne Quell-HEAD zu ändern', async () => {
    const { root, workspace, store, state } = await setup('modify');
    try {
        const engine = new FactoryEngine(store, workspace, new FakeModel(), new FakeRunner());
        const scan: RunState = { ...state, id: randomUUID(), mode: 'test' };
        await store.save(scan);
        await engine.execute(scan, 'develop');
        assert.equal(await workspace.head(state.projectId), state.base);
        await engine.execute(state, 'concept');
        state.selected = 0;
        state.approvedRequirements = rawPlan.requirements;
        await engine.execute(state, 'develop');
        assert.equal(state.status, 'review');
        assert.ok(scan.plan!.cases.every(c => state.plan!.cases.some(t => t.id === c.id)));
    }
    finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('R02: optionaler manueller Testplan-Gate verhindert Coding vor Freigabe und erkennt nachträgliche Änderungen', async () => {
    const { root, workspace, store, state } = await setup();
    try {
        const model = new FakeModel(), engine = new FactoryEngine(store, workspace, model, new FakeRunner());
        await engine.execute(state, 'concept');
        state.selected = 0;
        state.approvedRequirements = rawPlan.requirements;
        state.manualTestApproval = true;
        await engine.execute(state, 'develop');
        assert.equal(state.status, 'test_plan_ready');
        assert.ok(!model.calls.some(c => c.startsWith('Module Coding')));
        await new PlanRevisions(store).approve(state,state.functionalHash);
        const plan = await store.read(state, 'approved-functional-plan.json');
        await store.file(state, 'approved-functional-plan.json', plan + ' ');
        await assert.rejects(engine.execute(state, 'implement'), /verändert/);
        await store.file(state, 'approved-functional-plan.json', plan);
        await engine.execute(state, 'implement');
        assert.equal(state.status, 'review');
        assert.ok(model.calls.some(c => c.startsWith('Module Coding')));
    }
    finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('R03: Release-Recovery taggt keinen zwischenzeitlich veränderten Projektstand', async () => {
    const { root, workspace, store, state } = await setup();
    try {
        const engine = new FactoryEngine(store, workspace, new FakeModel(), new FakeRunner()), release = new ReleaseService(store, workspace);
        await engine.execute(state, 'concept');
        state.selected = 0;
        state.approvedRequirements = rawPlan.requirements;
        await engine.execute(state, 'develop');
        const commit = await release.release(state, '1.0.0', 'OK');
        state.status = 'review';
        state.version = undefined;
        await workspace.updateRequirements(state.projectId, 'Spätere Änderung');
        await assert.rejects(release.release(state, '1.0.0', 'OK'), /weicht/);
        assert.equal((await new GitService().command(workspace.path(state.projectId), ['rev-parse', 'refs/tags/v1.0.0^{commit}'])).trim(), commit);
    }
    finally {
        await rm(root, { recursive: true, force: true });
    }
});
