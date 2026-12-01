
    
  
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { FixtureGenerator } from '../packages/testing/fixtures.ts';
import { FixtureSet } from '../packages/testing/fixture-set.ts';
import { concepts, testPlan } from '../packages/factory/validate.ts';
import { RequirementApproval } from '../packages/factory/requirements.ts';
import { SingleHtmlBuilder } from '../packages/factory/build.ts';
import { RepositorySecurity } from '../packages/release/repository-security.ts';
import { WorkspaceService } from '../packages/workspace/workspace.ts';
import { GitService } from '../packages/workspace/git.ts';
import { RunStore } from '../packages/factory/store.ts';
import { RecoveryService } from '../packages/factory/recovery.ts';
import { assertSeparatePreview } from '../packages/security/preview-origin.ts';
import { FunctionalPlanValidator } from '../packages/testing/functional-plan.ts';
import { ModulePlanner } from '../packages/factory/module-planner.ts';
import type { RunState, TestPlan, Dataset, Source, JsonProvider } from '../packages/factory/contracts.ts';
const plan: TestPlan = { requirements: [{ id: 'R1', description: 'Berechnung' }], datasets: [], cases: [{ id: 'T1', requirement: 'R1', title: '42', steps: [{ action: 'text', selector: '#total', expected: '42' }] }] };
const shell = '<!doctype html><html><head><!--FACTORY_CSS--></head><body><!--FACTORY_JS--></body></html>';
test('R02: Testplan darf genehmigte Anforderungen weder weglassen noch umformulieren', () => {
    const approval = new RequirementApproval();
    const req = approval.fromText('Berechnung\nExport');
    const raw={requirements:plan.requirements,datasets:[],cases:[{id:'T1',title:'42',requirements:['R1'],steps:[{action:'text',target:'Gesamtsumme',expected:'42'}]}]};
    const validator=new FunctionalPlanValidator();
    assert.throws(() => validator.validate(raw, req,'standard'), /Anforderungen ohne/);
    assert.throws(() => validator.validate(raw, approval.fromText('Falscher Zweck'),'standard'));
    validator.validate(raw, approval.fromText('Berechnung'),'standard');
});
test('R02: reine Sichtbarkeitsprüfung ersetzt keine fachliche Assertion', () => {
    const p = structuredClone(plan);
    p.cases[0].steps = [{ action: 'visible', selector: '#total' }];
    assert.throws(() => testPlan(p));
});
test('R06: numerisches Enum kann keine Strings enthalten; generierte Daten werden ebenfalls geprüft', () => {
    const d: Dataset = { id: 'd', seed: 1, count: 1, fields: [{ name: 'x', type: 'integer', values: ['not-a-number'] }] };
    assert.throws(() => testPlan({ ...plan, datasets: [d] }));
    assert.throws(() => new FixtureGenerator().generate(d));
});
test('R06: eindeutige IDs und Beziehungen werden erzeugt und validiert', () => {
    const customers: Dataset = { id: 'customers', seed: 3, count: 4, fields: [{ name: 'id', type: 'integer', min: 1, max: 4, unique: true }] };
    const orders: Dataset = { id: 'orders', seed: 7, count: 6, fields: [{ name: 'customer', type: 'integer', reference: { dataset: 'customers', field: 'id' } }] };
    const p = { ...plan, datasets: [customers, orders] };
    const actual = new FixtureSet().generate(testPlan(p));
    assert.deepEqual(JSON.parse(actual.customers).map((r: {
        id: number;
    }) => r.id), [1, 2, 3, 4]);
    assert.ok(JSON.parse(actual.orders).every((r: {
        customer: number;
    }) => [1, 2, 3, 4].includes(r.customer)));
    assert.throws(() => new FixtureSet().generate({ ...p, datasets: [customers, { ...orders, count: 1, rows: [{ customer: 99 }] }] }));
    assert.throws(() => testPlan({ ...p, datasets: [orders, customers] }), /Referenz/);
});
test('R06: bewusst ungültige Daten benötigen exakt erwartete Fehler und einen Test', () => {
    const d: Dataset = { id: 'bad', seed: 1, count: 1, fields: [{ name: 'id', type: 'integer' }], rows: [{ id: 'broken' }], profile: 'invalid', expectedErrors: ['id:type'] };
    const generator = new FixtureGenerator();
    assert.deepEqual(JSON.parse(generator.generate(d)), d.rows);
    assert.throws(() => generator.generate({ ...d, profile: 'valid' }));
    assert.throws(() => generator.generate({ ...d, expectedErrors: ['id:unique'] }));
    assert.throws(() => testPlan({ ...plan, datasets: [d] }), /anschließendem Sollwert/);
    const p = { ...plan, datasets: [d], cases: [{ ...plan.cases[0], steps: [{ action: 'upload', selector: '#file', dataset: 'bad' }, { action: 'text', selector: '#error', expected: 'Ungültige ID' }] }] };
    assert.equal(testPlan(p).datasets[0].profile, 'invalid');
});
test('R07: eingefügte CSS-Marker werden nicht als Build-Anweisung interpretiert', () => {
    const html = new SingleHtmlBuilder().build({ html: shell, css: '/* <!--FACTORY_JS--> */', modules: [{ name: 'core', code: 'globalThis.x=1;' }] });
    assert.match(html, /<style>\n\/\* <!--FACTORY_JS--> \*\/\n<\/style>/);
    assert.match(html, /<body><script>/);
    assert.equal(html.match(/<script>/g)?.length, 1);
    assert.throws(() => new SingleHtmlBuilder().build({ html: shell, css: '', modules: [{ name: 'core', code: 'const =' }] }));
});
test('R08: Konzeptprototypen mit Skript oder aktiven Attributen werden abgelehnt', () => {
    const proposals = (prototype: string) => [prototype, '<h1>B</h1>', '<h1>C</h1>']
        .map((html, i) => ({ title: `Entwurf ${i + 1}`, description: 'A', tradeoffs: 'A', prototype: html }));
    for (const html of ['<script>1</script>', '<img onerror="x">', '<iframe src="x"></iframe>', '<style>@import "x";</style>', '<meta http-equiv="refresh" content="0">', '<meta charset="utf-8" onload="x">'])
        assert.throws(() => concepts({ concepts: proposals(html) }), /Vorschlag 1 \/ prototype/);
    const html = '<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>h1{color:navy}</style></head><body><h1>A</h1></body></html>';
    assert.equal(concepts({ concepts: proposals(html) })[0].prototype, html);
    assert.throws(() => concepts({ concepts: proposals(html).slice(0, 2) }), /genau drei/);
    assert.throws(() => concepts({ concepts: proposals('Nur Text') }), /muss HTML enthalten/);
    assert.throws(() => concepts({ concepts: proposals('<h1>B</h1>') }), /müssen sich unterscheiden/);
});
test('R09: explizit unverändertes Modul bleibt bei Reparatur bytegenau erhalten', async () => {
    let calls = 0;
    const ai: JsonProvider = { async generate<T>() { calls++; return { code: 'globalThis.x=2;' } as T; } };
    const planner = new ModulePlanner(ai), prior = { html: shell, css: '', tasks: [{ name: 'core', goal: 'G', contract: 'C', dependencies: [] }, { name: 'ui', goal: 'U', contract: 'UI', dependencies: [] }] };
    const source: Source = { html: shell, css: '', modules: [{ name: 'core', code: 'globalThis.x=1;' }, { name: 'ui', code: 'globalThis.y=1;' }] };
    const updated = await planner.implement({ ...prior, tasks: [{ ...prior.tasks[0], reuse: true }, prior.tasks[1]] }, {}, source, {}, prior);
    assert.equal(calls, 1);
    assert.equal(updated.modules[0].code, source.modules[0].code);
    assert.notEqual(updated.modules[1].code, source.modules[1].code);
});
test('R10: Recovery erhält Artefakte und kennzeichnet nur verwaiste aktive Aufträge', async () => {
    const root = await mkdtemp(join(tmpdir(), 'factory-recovery-'));
    try {

