import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { FunctionalPlanValidator } from '../packages/testing/functional-plan.ts';
import { TestPlanner } from '../packages/testing/test-planner.ts';
import { UiContractManager } from '../packages/testing/ui-contract.ts';
import { RegressionCatalog } from '../packages/testing/regression-catalog.ts';
import { ExecutionPlanComposer } from '../packages/testing/execution-plan.ts';
import { PlanRevisions } from '../packages/testing/plan-revisions.ts';
import { CsvRows, TestImport } from '../packages/testing/test-import.ts';
import { RunStore } from '../packages/factory/store.ts';
import { sha256 } from '../packages/factory/build.ts';
import type { RunState,JsonProvider } from '../packages/factory/contracts.ts';
const requirements=[{id:'R1',description:'Auftrag berechnen'},{id:'R2',description:'Auftrag anzeigen'}];
const raw={requirements,datasets:[],cases:[{id:'T1',title:'Summe prüfen',requirements:['R1','R2'],category:'Geschäftsregeln',steps:[{action:'text',target:'Auftragssumme',expected:'42'}]},{id:'T2',title:'Nullpreis prüfen',requirements:['R1'],steps:[{action:'text',target:'Auftragssumme',expected:'0'}]}]};
const validator=new FunctionalPlanValidator();
const make=()=>validator.validate(raw,requirements,'standard');
const bindings=()=>[{caseId:'T1',index:0,selector:'#total'},{caseId:'T2',index:0,selector:'#total'}];
async function stateFixture(){const root=await mkdtemp(join(tmpdir(),'factory-plan-')); const store=new RunStore(root);const s:RunState={id:randomUUID(),projectId:randomUUID(),status:'planning',request:'Test',base:'abc',mode:'create',maxCycles:1,approvedRequirements:requirements,events:[{at:new Date().toISOString(),message:'Test'}]};await store.save(s);return {root,store,s};}
test('Fachliche n:m-Referenzen, mehrere Fälle und obligatorische globale Tests ohne HTML',()=>{const p=make();assert.equal(p.cases.length,5);assert.equal(p.cases.filter(c=>c.requirements.includes('R1')).length,2);assert.equal(p.cases.filter(c=>c.requirements.includes('R2')).length,1);assert.equal(p.cases.filter(c=>c.origin==='standard').length,3);assert.ok(!JSON.stringify(p).includes('selector'));});
test('Testplanung übernimmt freigegebene Texte aus der Anwendung und prüft Sollwerte weiterhin', async () => {
    const approved = [
        { id: 'R1', description: 'Sechs KPI für Sparkasse, Regionalverband, Deutschland und das obere Drittel anzeigen.' },
        { id: 'R2', description: 'Maßnahmen lassen sich als erledigt markieren.' },
    ];
    const draft = structuredClone(raw);
    draft.requirements = [{ id: 'R1', description: 'KPI mit vier Vergleichsgruppen darstellen.' }];
    draft.cases[0] = {
        ...draft.cases[0], title: 'KPI-Anzahl prüfen', requirements: ['R1'],
        steps: [{ action: 'text', target: 'Anzahl der KPI', expected: '6' }],
    };
    const ai: JsonProvider = {
        async generate<T>(task: string) {
            assert.match(task, /Referenziere die vorhandenen IDs/);
            return draft as T;
        },
    };
    const planner = new TestPlanner(ai);
    const result = await planner.create({}, approved, 'standard', true);
    assert.deepEqual(result.requirements.slice(0, 2), approved);
    assert.equal(result.cases[0].steps[0].expected, '6');
    assert.deepEqual(validator.gaps(result), ['R2']);
    await assert.rejects(planner.create({}, approved), /Anforderungen ohne passenden Sollwert: R2/);
});
test('Testplaner korrigiert ein unbekanntes Fixture-Profil höchstens einmal', async () => {
    const dataset = { id: 'kpi-werte', seed: 1, count: 1, fields: [{ name: 'menge', type: 'integer' }] };
    const broken = { ...raw, datasets: [{ ...dataset, profile: 'Grenzfall' }] };
    const valid = { ...raw, datasets: [{ ...dataset, profile: 'valid' }] };
    let attempts = 0;
    let repair = true;
    const ai: JsonProvider = {
        async generate<T>(task: string, input: unknown): Promise<T> {
            attempts++;
            assert.match(task, /datasets\[\]\.profile.*"valid".*"invalid"/);
            if (task.includes('Validierungsfehler:')) {
                assert.match(task, /Testdatensatz kpi-werte/);
                assert.deepEqual((input as { draftToCorrect: unknown }).draftToCorrect, broken);
                return (repair ? valid : broken) as T;
            }
            return broken as T;
        },
    };
    const planner = new TestPlanner(ai);
    const result = await planner.create({}, requirements, 'standard', true);
    assert.equal(result.datasets[0].profile, 'valid');
    assert.equal(attempts, 2);
    repair = false;
    await assert.rejects(planner.create({}, requirements, 'standard', true), /Testdatensatz kpi-werte: profile muss/);
    assert.equal(attempts, 4);
});
test('Fachliche Planung lehnt CSS/HTML-Selektoren ab',()=>{const p=structuredClone(raw);p.cases[0].steps[0].target='#total';assert.throws(()=>validator.validate(p,requirements,'standard'),/fachliches Ziel/i);const q=structuredClone(raw);Object.assign(q.cases[0].steps[0],{selector:'#total'});assert.throws(()=>validator.validate(q,requirements,'standard'),/Selektoren/);});
test('Gezielte Ergänzungen dürfen bestehende Tests nicht ersetzen und brauchen fachliche Sollwerte', async () => {
    const { root, store } = await stateFixture();
    try {
        const revisions = new PlanRevisions(store);
        const plan = validator.validate({ ...raw, cases: [raw.cases[1]] }, requirements, 'standard', false);
        const supplemental = { ...raw.cases[0], requirements: ['R2'] };
        assert.throws(() => revisions.addCoverage(plan, { removeCases: ['T2'], upsertCases: [supplemental] }, requirements), /nur neue Testfälle/);
        assert.throws(() => revisions.addCoverage(plan, { upsertCases: [{ ...supplemental, id: 'T2' }] }, requirements), /neue, eindeutige IDs/);
        const visible = { ...supplemental, steps: [{ action: 'visible', target: 'Auftragssumme' }] };
        assert.throws(() => revisions.addCoverage(plan, { upsertCases: [visible] }, requirements), /keinen passenden Sollwert/);
        const next = revisions.addCoverage(plan, { upsertCases: [supplemental] }, requirements);
        assert.deepEqual(next.cases.slice(0, plan.cases.length), plan.cases);
        assert.deepEqual(next.requirements, plan.requirements);
        assert.deepEqual(validator.gaps(next), []);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('Testplaner korrigiert Selektoren im fachlichen Ziel und behält fachliche Sollwerte', async () => {
    const invalid = structuredClone(raw);
    invalid.cases[1].steps[0].target = '  [data-testid=kpi-value]';
    const corrected = structuredClone(raw);
    corrected.cases[1].steps[0].target = 'KPI-Wert in der Zeile Deutschland';
    let responses = 0;
    let repair = true;
    const ai: JsonProvider = {
        async generate<T>(task: string, input: unknown): Promise<T> {
            responses++;
            assert.match(task, /Schaltfläche KPI-Details/);
            if (task.includes('Validierungsfehler:')) {
                assert.match(task, /Testfall T2, Schritt 1/);
                assert.deepEqual((input as { draftToCorrect: unknown }).draftToCorrect, invalid);
                return (repair ? corrected : invalid) as T;
            }
            return invalid as T;
        },
    };
    const planner = new TestPlanner(ai);
    const plan = await planner.create({}, requirements, 'standard', true);
    assert.equal(plan.cases[1].steps[0].target, 'KPI-Wert in der Zeile Deutschland');
    assert.equal(plan.cases[1].steps[0].expected, '0');
    assert.deepEqual(validator.gaps(plan), []);
    assert.equal(responses, 2);
    repair = false;
    await assert.rejects(planner.create({}, requirements, 'standard', true), /Testfall T2, Schritt 1: Fachliches Ziel/);
    assert.equal(responses, 4);
});
test('Nur technische Zuordnung wird kompiliert; Sollwerte und Daten bleiben erhalten',()=>{const p=make();const compiled=new UiContractManager().compile(p,bindings());assert.equal(compiled.cases[0].steps[0].expected,'42');assert.equal(compiled.cases[1].steps[0].expected,'0');assert.equal(compiled.cases[0].steps[0].selector,'#total');assert.deepEqual(compiled.cases[0].requirements,['R1','R2']);assert.throws(()=>new UiContractManager().compile(p,bindings().slice(1)),/unvollständig/);});
test('Geänderte UI-Zuordnung braucht eine Begründung',async()=>{const ai:JsonProvider={async generate<T>(){return {bindings:[{caseId:'T1',index:0,selector:'#new'},{caseId:'T2',index:0,selector:'#total'}]} as T;}};await assert.rejects(new UiContractManager().discover(ai,make(),'<span id="new">42</span>',bindings()));});
test('Semantische Locator-Zuordnung und mehrdeutige Antwort',async()=>{const b=[{caseId:'T1',index:0,locator:{kind:'role' as const,role:'status',name:'Summe'}},{caseId:'T2',index:0,selector:'#total'}];assert.equal(new UiContractManager().compile(make(),b).cases[0].steps[0].locator?.name,'Summe');assert.throws(()=>new UiContractManager().compile(make(),[b[0],b[0]]));});
test('Manuell gelöschter Fall zeigt Prüflücke; neue Revision sperrt Freigabe',async()=>{const {root,store,s}=await stateFixture();try{const r=new PlanRevisions(store);await r.save(s,make(),'Initial');const original=s.functionalHash;const next=r.patch(s.functionalPlan!,{removeCases:['T1']},requirements,'manual');await r.save(s,next,'Löschung');assert.equal(s.revision,2);assert.ok(s.revisionDelta?.removed.includes('T1'));assert.throws(()=>r.assertCurrent(s,original),/veraltet/);await assert.rejects(r.approve(s,s.functionalHash),/R2/);assert.ok((await store.read(s,'functional-revision-1.json')).includes('T1'));const replacement={...raw.cases[0],id:'T3'};await r.save(s,r.patch(next,{upsertCases:[replacement]},requirements,'manual'),'Ersatz');await r.approve(s,s.functionalHash);assert.equal(s.approvedFunctionalHash,s.functionalHash);}finally{await rm(root,{recursive:true,force:true});}});
test('Manuelle Fälle, globale Tests und konkrete Testdaten vor KI-Patch geschützt',async()=>{const {root,store}=await stateFixture();try{const r=new PlanRevisions(store);const plan=r.patch(make(),{upsertCases:[{...raw.cases[0],id:'T3'}],upsertDatasets:[{id:'D',seed:42,count:1,fields:[{name:'amount',type:'integer'}],rows:[{amount:0}]}]},requirements,'manual');assert.throws(()=>r.patch(plan,{removeCases:['T3']},requirements,'ai'),/geschützt/);assert.throws(()=>r.patch(plan,{removeDatasets:['D']},requirements,'ai'),/geschützt/);assert.throws(()=>r.patch(plan,{removeCases:['G_START_CHECK']},requirements,'manual'),/geschützt/);}finally{await rm(root,{recursive:true,force:true});}});
test('Historische Testfälle werden fachlich migriert und technisch neu zugeordnet, ohne Sollwerte zu ändern',()=>{const old=new ExecutionPlanComposer().namespace(new UiContractManager().compile(make(),bindings()),'old_');const next=new RegressionCatalog().extend(make(),old,requirements);const migrated=next.cases.find(c=>c.id==='old_T1')!;assert.equal(migrated.steps[0].expected,'42');assert.equal(migrated.steps[0].target,'Auftragssumme');assert.ok(!('selector' in migrated.steps[0]));const hints=new RegressionCatalog().hints(old,next);assert.equal(hints.find(b=>b.caseId==='old_T1')?.selector,'#total');const execution=new ExecutionPlanComposer().namespace(new UiContractManager().compile(next,[...bindings(),...hints.map(h=>({...h,selector:'#changed'}))]),'new_',old);assert.equal(execution.cases.find(c=>c.id==='old_T1')?.steps[0].expected,'42');assert.equal(execution.cases.find(c=>c.id==='old_T1')?.steps[0].selector,'#changed');assert.equal(execution.cases.filter(c=>c.id==='G_START_CHECK').length,1);});
test('CSV mit Quotes, Kommas und CRLF; beschädigte Tabellen abweisen',()=>{const csv=new CsvRows();assert.deepEqual(csv.parse('id,name\r\n1,"Müller, GmbH"\r\n2,"A""B"'),[{id:'1',name:'Müller, GmbH'},{id:'2',name:'A"B'}]);assert.throws(()=>csv.parse('id,id\n1,2'));assert.throws(()=>csv.parse('id,name\n1,"oops'));});
test('Dateiimport erhält Originalbytes und validiert Datentypen nach Schema',async()=>{const text='\uFEFFid,amount\r\nK-001,0\r\n';const bytes=Buffer.from(text);const parsed=await new TestImport().parse({name:'test.csv',kind:'dataset',base64:bytes.toString('base64'),schema:{id:'D',seed:1,fields:[{name:'id',type:'string'},{name:'amount',type:'integer'}]}});assert.equal(parsed.hash,sha256(bytes));assert.equal(parsed.base64,bytes.toString('base64'));const {root,store,s}=await stateFixture();try{const r=new PlanRevisions(store);const p=r.patch(make(),parsed.patch,requirements,'imported');assert.deepEqual(p.datasets[0].rows,[{id:'K-001',amount:0}]);assert.equal(p.datasets[0].origin,'imported');await r.archiveImport(s,parsed.name,parsed.base64,parsed.hash);}finally{await rm(root,{recursive:true,force:true});}});
test('Dateiimport lehnt fehlerhaftes UTF-8 und unerlaubte Formate ab',async()=>{const p=new TestImport();await assert.rejects(p.parse({name:'x.csv',kind:'cases',base64:Buffer.from([255,254]).toString('base64')}));await assert.rejects(p.parse({name:'x.js',kind:'cases',base64:Buffer.from('[]').toString('base64')}));});
test('Veränderte Revisions-Fixtures verhindern Freigabe',async()=>{const {root,store,s}=await stateFixture();try{const r=new PlanRevisions(store);const p=r.patch(make(),{upsertDatasets:[{id:'D',seed:1,count:1,fields:[{name:'x',type:'integer'}],rows:[{x:1}]}]},requirements,'manual');await r.save(s,p,'Daten');await store.file(s,'revision-1-fixture-D.json','[]');await assert.rejects(r.approve(s,s.functionalHash),/Testdatenrevision/);}finally{await rm(root,{recursive:true,force:true});}});
