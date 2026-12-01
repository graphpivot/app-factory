
    
  
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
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
    async generate<T>(task: string, _input: unknown): Promise<T> {
        this.calls.push(task);
        this.inputs.push(_input);
        let out: unknown;
        if (task.startsWith('Concept'))
            out = { concepts: ['A', 'B', 'C'].map(title => ({ title, description: 'Kompakt', tradeoffs: 'Klein', prototype: `<h1>${title}</h1>` })) };
        else if (task.startsWith('Unabhängiger Test Review'))
            out = { approved: true, findings: 'OK' };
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
                return (task.includes('Validierungsfehler') && correct ? { concepts: valid } : invalid) as T;
            },
        };
        const engine = new FactoryEngine(store, workspace, model, new FakeRunner());
        await engine.execute(state, 'concept');
        assert.equal(tasks.length, 2);
        assert.match(tasks[1], /^Concept Agent:.*Vorschlag 2 \/ tradeoffs/);
        assert.equal(state.status, 'concept_ready');
        assert.deepEqual(state.concepts, valid);
        assert.equal(await store.read(state, 'concept-2.html'), '<h1>C</h1>');

        correct = false;
        const newRun = { ...state, id: randomUUID(), status: 'queued' as const, concepts: undefined };
        await assert.rejects(engine.execute(newRun, 'concept'), /Vorschlag 2 \/ tradeoffs.*JSON-String/);
        assert.equal(tasks.length, 4);

