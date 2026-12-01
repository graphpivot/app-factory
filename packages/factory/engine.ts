import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BrowserRunner, JsonProvider, RunState, Source, TestPlan } from './contracts.ts';
import { RunStore } from './store.ts';
import { WorkspaceService } from '../workspace/workspace.ts';
import { FixtureSet } from '../testing/fixture-set.ts';
import { SingleHtmlBuilder, sha256 } from './build.ts';
import { concepts, InvalidAgentOutput, source, knowledge, passed } from './validate.ts';
import { GitService } from '../workspace/git.ts';
import { ModulePlanner } from './module-planner.ts';
import { TestPlanner, TestReviewRejected } from '../testing/test-planner.ts';
import { ContextManager } from './context.ts';
import { EvidenceValidator } from '../release/evidence.ts';
import { PlanRevisions } from '../testing/plan-revisions.ts';
import { UiContractManager, type Binding } from '../testing/ui-contract.ts';
import { RegressionCatalog } from '../testing/regression-catalog.ts';
import { ExecutionPlanComposer } from '../testing/execution-plan.ts';
import type { FunctionalPlan } from '../testing/functional-plan.ts';
import { BoundedProvider } from '../providers/budget.ts';
import { RequirementApproval } from './requirements.ts';
import { uncoveredRequirements } from '../testing/coverage.ts';
export class FactoryEngine {
    private readonly store: RunStore;
    private readonly workspace: WorkspaceService;
    private ai: JsonProvider;
    private readonly provider: JsonProvider;
    private readonly runner: BrowserRunner;
    constructor(store: RunStore, workspace: WorkspaceService, ai: JsonProvider, runner: BrowserRunner) { this.store = store; this.workspace = workspace; this.ai = ai; this.provider = ai; this.runner = runner; }
    private context(s: RunState) { return new ContextManager(this.workspace, this.store).load(s); }
    private existing(s: RunState) { return new ContextManager(this.workspace, this.store).existing(s); }
    async execute(s: RunState, kind: string): Promise<void> {
        this.ai = new BoundedProvider(this.provider, Math.min(120, 10 + s.maxCycles * 10), 90 * 60 * 1000);
        if (await this.workspace.head(s.projectId) !== s.base)
            throw new Error('Projektstand geändert. Neuen Auftrag anlegen.');
        if (kind === 'concept') {
            await this.store.event(s, 'concepting', 'KI erstellt Lösungsvarianten.');
            const context = await this.context(s);
            const refinement = await this.conceptRefinement(s);
            const variants = await this.generateConcepts({ ...context, refinement });
            const proposedRequirements = await this.proposeRequirements(context, refinement);
            for (const [i, c] of variants.entries())
                await this.store.file(s, 'concept-' + i + '.html', c.prototype);
            await this.store.file(s, 'concepts.json', JSON.stringify(variants, null, 2));
            s.concepts = variants;
            s.proposedRequirements = proposedRequirements;
            await this.store.event(s, 'concept_ready', 'Konzepte zur Freigabe bereit.');
            return;
        }
        if (kind === 'restore') {
            await this.restore(s);
            return;
        }
        if (kind.startsWith('revise-')) { await this.revise(s, kind.startsWith('revise-coverage-')); return; }
        await this.develop(s);
    }
    private async conceptRefinement(s: RunState) {
        const revision = s.conceptRevision;
        if (!revision)
            return undefined;
        const source = await this.store.load(s.projectId, revision.sourceRunId);
        const selected = source.concepts?.[revision.variant];
        if (source.base !== s.base || source.request !== s.request || !selected)
            throw new Error('Basisentwurf für die Verfeinerung ist nicht verfügbar.');
        const instructions = [revision.instruction];
        const visited = new Set([s.id, source.id]);
        let earlier = source.conceptRevision;
        while (earlier) {
            if (visited.has(earlier.sourceRunId))
                throw new Error('Konzeptverlauf ist ungültig.');
            instructions.push(earlier.instruction);
            visited.add(earlier.sourceRunId);
            earlier = (await this.store.load(s.projectId, earlier.sourceRunId)).conceptRevision;
        }
        return {
            selected,
            instructions: instructions.reverse(),
            requirementsDraft: revision.requirementsDraft ?? source.proposedRequirements,
        };
    }
    private async proposeRequirements(
        context: Awaited<ReturnType<ContextManager['load']>>,
        refinement: Awaited<ReturnType<FactoryEngine['conceptRefinement']>>,
    ): Promise<string> {
        const task = 'Concept Requirements Agent: Formuliere einen prüfbaren, bearbeitbaren Anforderungsvorschlag für die fachlichen Tests. '
            + 'Nutze request als ursprünglichen Nutzerauftrag. Die Änderungswünsche in instructions ergänzen oder ersetzen ihn in zeitlicher Reihenfolge. '
            + 'Berücksichtige requirementsDraft als bisherigen Vorschlag, erhalte unbetroffene Punkte und entferne Anforderungen, die der Nutzer ausdrücklich zurückgezogen hat. '
            + 'Erfinde keine Funktionen oder Sollwerte und übernimm keine bloßen Gestaltungsideen aus dem Prototyp als Pflicht. '
            + 'Antwort: {"requirements":["Eine konkrete Anforderung pro Eintrag"]}. 1–50 nichtleere Strings ohne Zeilenumbrüche, je höchstens 4000 Zeichen.';
        const input = {
            request: context.request,
            instructions: refinement?.instructions,
            requirementsDraft: refinement?.requirementsDraft,
            referenceDesign: refinement?.selected,
        };
        const validator = new RequirementApproval();
        const result = await this.ai.generate(task, input);
        try {
            return validator.fromProposal(result);
        } catch (error) {
            if (!(error instanceof InvalidAgentOutput))
                throw error;
            return validator.fromProposal(await this.ai.generate(`${task} Korrigiere das Format. ${error.message}`, input));
        }
    }
    private async generateConcepts(context: Awaited<ReturnType<ContextManager['load']>> & { refinement?: Awaited<ReturnType<FactoryEngine['conceptRefinement']>> }) {
        const task = 'Concept Agent: Liefere genau drei unterschiedliche Konzepte zur Auswahl. Bestand erhalten. '
            + 'Wenn refinement vorliegt, verwende refinement.selected.prototype als gemeinsame Basis aller drei Alternativen. '
            + 'Setze die Änderungswünsche in refinement.instructions in zeitlicher Reihenfolge um. Bewahre nicht betroffene Gestaltung und Funktionen. '
            + 'Variiere, wie die neuen Wünsche gelöst werden, und berücksichtige refinement.requirementsDraft. '
            + 'Antworte mit einem JSON-Objekt mit dem Array concepts, das genau drei Objekte enthält. Form eines Objekts: {"title":"Titel","description":"Beschreibung","tradeoffs":"Vor- und Nachteile als Fließtext","prototype":"<!doctype html><html><head><style>body{font-family:system-ui}</style></head><body><h1>Prototyp</h1></body></html>"}. '
            + 'Alle vier Felder sind Pflichtfelder und nichtleere JSON-Strings, auch tradeoffs. Keine Arrays oder Objekte in diesen Feldern. '
            + 'Maximale Zeichenlängen: title 100, description und tradeoffs je 4000, prototype 150000. '
            + 'Jedes prototype enthält das vollständige HTML mit eigenem CSS im style-Element und sichtbaren Beispielinhalten. Kein Markdown. '
            + 'Erlaubte Metadaten: <meta charset="utf-8"> und <meta name="viewport" content="width=device-width, initial-scale=1">. '
            + 'Keine weiteren meta-Tags, Skripte, Eventhandler, externen Ressourcen, iframe-, object-, embed-, svg-, math-, base- oder link-Tags und kein CSS mit @import oder url().';
        const result = await this.ai.generate(task, context);
        try {
            return concepts(result);
        } catch (error) {
            if (!(error instanceof InvalidAgentOutput))
                throw error;
            const correction = `${task} Korrigiere die vollständige Antwort. Validierungsfehler der ersten Antwort: ${error.message}`;
            return concepts(await this.ai.generate(correction, context));
        }
    }
    private async revise(s: RunState, fillCoverage: boolean) {
        const revisions = new PlanRevisions(this.store);
        try {
            if (!s.functionalPlan) throw Error('Testplan fehlt.');
            const planner = new TestPlanner(this.ai), ctx = await this.context(s);
            if (fillCoverage) {
                const gaps = uncoveredRequirements(s.functionalPlan);
                if (!gaps.length) throw Error('Keine offenen Anforderungen.');
                const patch = await planner.coverGaps(ctx, s.functionalPlan, gaps);
                const next = revisions.addCoverage(s.functionalPlan, patch, s.approvedRequirements);
                await revisions.save(s, next, 'Fehlende Sollprüfungen ergänzt');
                return;
            }
            if (!s.revisionRequest) throw Error('Änderungsauftrag fehlt.');
            const patch = await planner.revise(ctx, s.functionalPlan, s.revisionRequest);
            const next = revisions.patch(s.functionalPlan, patch, s.approvedRequirements, 'ai');
            await revisions.save(s, next, 'KI-Änderungsentwurf');
        } catch (e) {
            s.error = e instanceof Error ? e.message.slice(0, 300) : 'Änderung fehlgeschlagen';
            await this.store.event(s, 'test_plan_ready', 'Änderung nicht übernommen; bisheriger Entwurf erhalten.');
        } finally { s.revisionRequest=undefined; await this.store.save(s); }
    }
    private async compile(s:RunState, plan:FunctionalPlan, html:string, prefix:string, previous?:Binding[], failures?:unknown, regression?:TestPlan, original?:string) {
        const ui=new UiContractManager(), bindings=await ui.discover(this.ai,plan,html,previous,failures,original);
        await this.store.file(s,prefix+'-bindings.json',JSON.stringify(bindings,null,2));
        const composer=new ExecutionPlanComposer();
        return {bindings,plan:composer.namespace(ui.compile(plan,bindings),s.executionNamespace??('N'+s.id.slice(0,8)+'_'),regression)};
    }
    private async persistExecution(s:RunState,plan:TestPlan) {
        s.plan=plan;
        const serialized=JSON.stringify(plan,null,2);
        await this.store.file(s,'approved-test-plan.json',serialized);
        for(const [id,data] of Object.entries(new FixtureSet().generate(plan))) await this.store.file(s,'approved-fixture-'+id+'.json',data);
        s.testPlanHash=sha256(serialized);s.approvedTestPlanHash=s.testPlanHash;
        await this.store.save(s);
    }
    private async check(s: RunState, html: string, plan: TestPlan, prefix: string) {
        const datasets = new FixtureSet().generate(plan);
        await this.store.file(s, prefix + '-plan.json', JSON.stringify(plan, null, 2));
        for (const [id, data] of Object.entries(datasets))
            await this.store.file(s, prefix + '-fixture-' + id + '.json', data);
        const report = await this.runner.test(html, plan, datasets);
        if (report.artifactHash !== sha256(html))
            throw Error('Runner-Bericht gehört nicht zum geprüften HTML.');
        await this.store.file(s, prefix + '-report.json', JSON.stringify(report, null, 2));
        return { ...report, results: report.results.map(({ screenshot, ...r }) => r) };
    }
    private async develop(s: RunState): Promise<void> {
        if (s.mode !== 'test' && (s.selected === undefined || !s.concepts?.[s.selected]))
            throw Error('Konzeptfreigabe fehlt.');
        let ctx = await this.context(s);
        const original = ctx.existing;
        const selected = s.concepts?.[s.selected ?? 0];
        const revisions=new PlanRevisions(this.store);
        if (!s.approvedFunctionalHash) {
            await this.preparePlan(s, ctx, original, selected);
            if (s.manualTestApproval) return;
            await revisions.approve(s,s.functionalHash);
            await this.store.save(s);
        }
        const plan=await revisions.readApproved(s);
        // Human-confirmed edits remain subject to an independent review before coding.
        try {
            await new TestPlanner(this.ai).review({ ...ctx, selected }, plan);
        } catch (error) {
            if (error instanceof TestReviewRejected) {
                s.manualTestApproval = true;
                s.testReviewFeedback = error.findings;
                s.error = undefined;
            } else {
                if (!s.manualTestApproval) throw error;
                s.error = error instanceof Error ? error.message : 'Testreview fehlgeschlagen';
            }
            s.approvedFunctionalHash = undefined;
            await this.store.event(s, 'test_plan_ready', 'Testreview beanstandet den Entwurf. Bitte prüfen.');
            return;
        }
        s.testReviewFeedback = undefined;
        s.error = undefined;
        if (s.mode==='test') {
            if(!original) throw Error('Keine Testgrundlage');
            const execution=await this.compile(s,plan,original,'baseline',new RegressionCatalog().hints(s.legacyRegression,plan),undefined,s.legacyRegression,original);
            await this.persistExecution(s,execution.plan);
            s.baseline=await this.check(s,original,execution.plan,'baseline');s.report=s.baseline;s.hash=sha256(original);
            await this.store.file(s,'app.html',original);await this.document(s,original);await this.checkpoint(s);
            await this.store.event(s,'test_complete','Reiner Testlauf abgeschlossen; Quellcode unverändert.');return;
        }
        const uiContract=new UiContractManager().contract(plan);
        const planner = new ModulePlanner(this.ai);
        const priorSource = await this.previousSource(s);
        let architecture = !original || (priorSource && !priorSource.imported) ? await planner.plan({ ...ctx, selected, plan, uiContract, regression:s.legacyRegression, priorSource }) : undefined;
        if (architecture)
            await this.store.file(s, 'architecture.json', JSON.stringify(architecture, null, 2));
        let bindings:Binding[]|undefined=new RegressionCatalog().hints(s.legacyRegression,plan), bindingFailure:string|undefined;
        let previous: Source | undefined = priorSource;
        for (let cycle = 1; cycle <= s.maxCycles; cycle++) {
            if (cycle > 1) { const fresh=await this.context(s); ctx={...fresh,knowledge:{...fresh.knowledge,...(s.report?JSON.parse(await this.store.read(s,'knowledge.json')):{})}}; }
            s.cycle = cycle;
            await this.store.event(s, 'implementing', `Zyklus ${cycle}: Implementierung`);
            const failures = bindingFailure ? [{id:'binding',error:bindingFailure}] : s.report?.results.filter(r => r.status === 'failed').map(({ id, browser, error }) => ({ id, browser, error }));
            const priorArchitecture = cycle > 1 ? architecture : undefined;
            if (architecture && cycle > 1) {
                architecture = await planner.plan({ ...ctx, selected, plan, uiContract, regression:s.legacyRegression, previous, failures, architecture });
                await this.store.file(s, `cycle-${cycle}-architecture.json`, JSON.stringify(architecture, null, 2));
            }
            const generated = architecture ? await planner.implement(architecture, { request: s.request, approvedRequirements: s.approvedRequirements, selected, plan, uiContract, regression:s.legacyRegression, globalRules: ctx.globalRules, rules: ctx.rules, knowledge: ctx.knowledge, observedKnowledge: ctx.observedKnowledge }, previous, failures, priorArchitecture) : source(await this.ai.generate('Coding Agent: JSON {html,css,modules:[{name,code}],imported?:boolean}. Implementiere die freigegebenen Anforderungen auf Grundlage des ausgewählten Entwurfs selected (Layout und Gestaltung aus selected.prototype). Ersetze Beispielinhalte und statische Platzhalter durch die benötigte Funktionalität. Neuentwicklung: vollständige HTML-Shell mit <!--FACTORY_CSS--> und <!--FACTORY_JS-->, kleine geordnete klassische JS-Module (IIFEs oder eindeutige Namen, keine Imports, keine externen Ressourcen). Bestehende HTML: gezielter Patch als vollständiges HTML mit imported:true, css:"", modules:[] erlaubt. Erhalte vorhandene Funktionen. Beachte fachliche UI-Verträge; ändere keine Testfälle/Sollwerte. Objektorientierte Services und kleine Methoden.', { ...ctx, selected, plan, uiContract, regression:s.legacyRegression, previous, failures }));
            previous = generated;
            const html = new SingleHtmlBuilder().build(generated);
            s.hash = sha256(html);
            await this.store.file(s, `cycle-${cycle}-source.json`, JSON.stringify(generated, null, 2));
            await this.store.file(s, `cycle-${cycle}.html`, html);
            await this.store.file(s, 'app.html', html);
            await this.store.event(s, 'testing', `Zyklus ${cycle}: Chrome und Firefox`);
            let execution:TestPlan;
            try {
                const compiled=await this.compile(s,plan,html,`cycle-${cycle}`,bindings,failures,s.legacyRegression,original);
                bindings=compiled.bindings; execution=compiled.plan; bindingFailure=undefined;s.error=undefined;
            } catch(e) {
                bindingFailure=e instanceof Error?e.message:'Zuordnung fehlgeschlagen';
                s.report=undefined;s.plan=undefined;s.error=bindingFailure;
                await this.store.file(s,`cycle-${cycle}-binding-error.txt`,bindingFailure);
                await this.store.event(s,'implementing','Technische Zuordnung fehlgeschlagen; kein Test als ausgeführt gewertet.');
                continue;
            }
            await this.persistExecution(s,execution);
            s.report = await this.check(s, html, execution, `cycle-${cycle}`);
            await this.store.save(s);
            await this.document(s, html);
            await this.store.file(s, `cycle-${cycle}-knowledge.json`, await this.store.read(s, 'knowledge.json'));
            await this.checkpoint(s);
            if (passed(s.report, execution, s.hash)) {
                s.evidenceSeal = await new EvidenceValidator(this.store).seal(s);
                await this.store.event(s, 'review', 'Pflichtprüfungen bestanden. Fachliche Abnahme erforderlich.');
                return;
            }
        }
        await this.store.event(s, 'blocked', 'Zykluslimit erreicht. Pflichtprüfungen nicht bestanden.');
    }
    private async preparePlan(s: RunState, ctx: Awaited<ReturnType<ContextManager['load']>>, original: string, selected: import('./contracts.ts').Concept | undefined): Promise<void> {
        await this.store.event(s,'planning','Fachliche Teststrategie und Daten werden erstellt.');
        const planner=new TestPlanner(this.ai), depth=s.testDepth??'standard';
        s.executionNamespace='N'+s.id.slice(0,8)+'_';
        if(original && s.mode!=='create') {
            let baseline=await this.previousPlan(s);
            if(!baseline && s.mode!=='test') {
                const discovered=await planner.create({...ctx,request:'Nur vorhandene Funktionen analysieren; keine neuen Funktionen erfinden.'},[],depth);
                const ui=new UiContractManager();
                const bindings=await ui.discover(this.ai,discovered,original);
                await this.store.file(s,'baseline-bindings.json',JSON.stringify(bindings,null,2));
                baseline=new ExecutionPlanComposer().namespace(ui.compile(discovered,bindings),'B'+s.id.slice(0,8)+'_');
            }
            s.legacyRegression=baseline;
            if(baseline&&s.mode!=='test') s.baseline=await this.check(s,original,baseline,'baseline');
        }
        if(s.mode!=='test'&&!s.approvedRequirements)throw Error('Fachliche Anforderungsfreigabe fehlt.');
        const context = { ...ctx, selected };
        const newPlan = await planner.create(context, s.approvedRequirements ?? [], depth, true);
        let plan = s.legacyRegression
            ? new RegressionCatalog().extend(newPlan, s.legacyRegression, s.approvedRequirements ?? [])
            : newPlan;
        const revisions = new PlanRevisions(this.store);
        const gaps = uncoveredRequirements(plan);
        if (gaps.length) {
            await this.store.event(s, 'planning', 'KI ergänzt fehlende Sollprüfungen für ' + gaps.map(requirement => requirement.id).join(', ') + '.');
            try {
                const patch = await planner.coverGaps(context, plan, gaps);
                plan = revisions.addCoverage(plan, patch, s.approvedRequirements);
            } catch {
                await this.store.event(s, 'planning', 'Automatische Ergänzung war nicht möglich. Der Entwurf bleibt zur Prüfung erhalten.');
            }
        }
        if (uncoveredRequirements(plan).length)
            s.manualTestApproval = true;
        await revisions.save(s, plan, 'Erste fachliche Teststrategie');
    }
    private async restore(s: RunState): Promise<void> {
        if (!s.restoreFrom || !/^v[0-9]+\.[0-9]+\.[0-9]+$/.test(s.restoreFrom))
            throw Error('Historische Version ungültig.');
        const dir = join(this.workspace.path(s.projectId), 'releases', s.restoreFrom);
        const html = await readFile(join(dir, 'app.html'), 'utf8');
        const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
        if (sha256(html) !== manifest.artifactHash)
            throw Error('Historischer Build beschädigt.');
        try {
            await new GitService().command(this.workspace.path(s.projectId), ['diff', '--quiet', 'refs/tags/' + s.restoreFrom, '--', 'releases/' + s.restoreFrom]);
        }
        catch {
            throw Error('Historischer Release-Ordner weicht vom Git-Tag ab.');
        }
        s.plan = JSON.parse(await readFile(join(dir, 'TEST_PLAN.json'), 'utf8')) as TestPlan;
        s.hash = sha256(html);
        s.cycle = 1;
        const historicState = JSON.parse(await readFile(join(dir, 'evidence', 'state.json'), 'utf8')) as RunState;
        if (manifest.evidenceHashes) {
            for (const [name, hash] of Object.entries(manifest.evidenceHashes)) {
                if (name === 'approvedRequirements' || name === 'approvedConcept')
                    continue;
                if (!/^[A-Za-z0-9_.-]+$/.test(name))
                    throw Error('Historisches Manifest ungültig.');
                const file = name === 'app.html' ? join(dir, name) : join(dir, 'evidence', name);
                if (sha256(await readFile(file)) !== hash)
                    throw Error('Historische Evidenz beschädigt: ' + name);
            }
            if (sha256(await readFile(join(dir, 'TEST_PLAN.json'))) !== manifest.evidenceHashes[`cycle-${historicState.cycle}-plan.json`])
                throw Error('Historische Tests weichen ab.');
        }
        s.testPlanHash = sha256(JSON.stringify(s.plan, null, 2));
        s.approvedTestPlanHash = s.testPlanHash;
        s.approvedRequirements = historicState.approvedRequirements;
        if(historicState.functionalPlan) {
            s.functionalPlan=historicState.functionalPlan;s.functionalHash=historicState.functionalHash;s.approvedFunctionalHash=historicState.approvedFunctionalHash;s.revision=historicState.revision;s.executionNamespace=historicState.executionNamespace;s.legacyRegression=historicState.legacyRegression;
            const functional=await readFile(join(dir,'evidence','approved-functional-plan.json'),'utf8');
            await this.store.file(s,'approved-functional-plan.json',functional);
            await this.store.file(s,`functional-revision-${s.revision}.json`,functional);
            await this.store.file(s,'cycle-1-bindings.json',await readFile(join(dir,'evidence',`cycle-${historicState.cycle}-bindings.json`),'utf8'));
        }
        s.concepts = historicState.concepts;
        s.selected = historicState.selected;
        await this.store.file(s, 'approved-test-plan.json', JSON.stringify(s.plan, null, 2));
        for (const [id, data] of Object.entries(new FixtureSet().generate(s.plan)))
            await this.store.file(s, 'approved-fixture-' + id + '.json', data);
        const generated = source(JSON.parse(await readFile(join(dir, 'evidence', `cycle-${historicState.cycle}-source.json`), 'utf8')));
        if (new SingleHtmlBuilder().build(generated) !== html)
            throw Error('Historischer Quellcode stimmt nicht überein.');
        await this.store.file(s, 'cycle-1-source.json', JSON.stringify(generated, null, 2));
        await this.store.file(s, 'app.html', html);
        await this.store.file(s, 'cycle-1.html', html);
        await this.store.event(s, 'testing', 'Historische Version wird erneut gegen ihre ursprünglichen Tests geprüft.');
        s.report = await this.check(s, html, s.plan, 'cycle-1');
        await this.store.save(s);
        await this.document(s, html);
        await this.checkpoint(s);
        if (passed(s.report, s.plan, s.hash)) {
            s.evidenceSeal = await new EvidenceValidator(this.store).seal(s);
            await this.store.event(s, 'review', 'Rollback geprüft. Neuere Funktionen können bewusst entfallen; neue Freigabe erforderlich.');
        }
        else
            await this.store.event(s, 'blocked', 'Historische Version besteht ihre ursprünglichen Tests nicht.');
    }
    private async previousSource(s: RunState): Promise<Source | undefined> {
        try {
            return source(JSON.parse(await readFile(join(this.workspace.path(s.projectId), 'src', 'source.json'), 'utf8')));
        }
        catch (e) {
            if ((e as NodeJS.ErrnoException).code === 'ENOENT')
                return undefined;
            throw e;
        }
    }
    private async previousPlan(s: RunState): Promise<TestPlan | undefined> {
        const currentHash = sha256(await this.existing(s));
        const tested = (await this.store.list(s.projectId)).find(r => r.id !== s.id && r.status === 'test_complete' && !r.incomingCommit && r.hash === currentHash && r.base===s.base && r.plan);
        const data = JSON.parse(await readFile(join(this.workspace.path(s.projectId), 'tests', 'TEST_CASES.json'), 'utf8'));
        const released = Array.isArray(data) && !data.length ? undefined : data as TestPlan;
        if (!tested?.plan) return released;
        if (!released) return tested.plan;
        // A confirmed current test-only catalog may revise cases, but not remove released requirements.
        if(tested.functionalPlan && tested.approvedFunctionalHash && released.requirements.every(r=>tested.plan!.requirements.some(x=>x.id===r.id&&x.description===r.description))) return tested.plan;
        const merge=<T extends {id:string}>(a:T[],b:T[]):T[]=>{const result=new Map(a.map(x=>[x.id,x]));for(const item of b){const known=result.get(item.id);if(known&&JSON.stringify(known)!==JSON.stringify(item))throw Error('Widersprüchlicher historischer Testkatalog: '+item.id);result.set(item.id,item);}return [...result.values()];};
        return {requirements:merge(released.requirements,tested.plan.requirements),datasets:merge(released.datasets,tested.plan.datasets),cases:merge(released.cases,tested.plan.cases)};
    }
    private async checkpoint(s: RunState): Promise<void> {
        const dir = this.store.directory(s.projectId, s.id), git = new GitService();
        try {
            await git.head(dir);
        }
        catch {
            await git.initialize(dir);
            return;
        }
        await git.checkpoint(dir, `Development cycle ${s.cycle ?? 0}`);
    }
    private async document(s: RunState, html: string): Promise<void> { await this.store.event(s, 'documenting', 'Funktionsweise und Spezifikation aktualisieren.'); const doc = knowledge(await this.ai.generate('Documentation Agent: JSON mit APPLICATION_BEHAVIOR, FUNCTIONAL_SPEC, DATA_MODEL, BUSINESS_RULES, ARCHITECTURE, DESIGN, KNOWN_ISSUES (Markdown-Strings). Beschreibe ausschließlich tatsächliche Funktionen anhand des Codes; kennzeichne ungetestete Aussagen. Testergebnisse sind die vorliegenden Nachweise, erfinde keine.', { request: s.request, html, functionalPlan:s.functionalPlan, plan: s.plan, report: s.report && { ...s.report, results: s.report.results.map(({ screenshot, ...r }) => r) }, baseline: s.baseline?.results.map(({ screenshot, ...r }) => r) })); await this.store.file(s, 'knowledge.json', JSON.stringify(doc, null, 2)); }
}
