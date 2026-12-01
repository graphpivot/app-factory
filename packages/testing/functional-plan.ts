import type { Dataset, Step, TestPlan } from '../factory/contracts.ts';
import { identifier, record, text, validateStep, validateDatasets } from '../factory/validate.ts';
import { FixtureSet } from './fixture-set.ts';

export type TestDepth = 'basic' | 'standard' | 'deep';
export type LogicalStep = Omit<Step, 'selector' | 'locator'> & { target?: string };
export interface FunctionalCase {
    id: string; requirements: string[]; title: string; category: string;
    origin: 'ai' | 'manual' | 'imported' | 'standard' | 'regression';
    viewport: 'desktop' | 'mobile'; steps: LogicalStep[];
}
export interface FunctionalPlan {
    requirements: TestPlan['requirements']; datasets: Dataset[]; cases: FunctionalCase[];
    depth: TestDepth; exclusions: { category: string; reason: string }[];
}
export const noTarget = (action: string) => ['reload', 'overflow', 'healthy'].includes(action);
export const standardRequirements = [
    {id: 'G_START', description: 'Anwendung startet ohne unbehandelte JavaScript-Fehler und unbeabsichtigte Netzwerkzugriffe.'},
    {id: 'G_LAYOUT', description: 'Kein horizontaler Seitenüberlauf auf Desktop und Mobil.'}
];
const standardCases: FunctionalCase[] = [
    {id:'G_START_CHECK', requirements:['G_START'], title:'Anwendung starten', category:'Allgemeine Qualität', origin:'standard', viewport:'desktop', steps:[{action:'healthy'}]},
    {id:'G_LAYOUT_DESKTOP', requirements:['G_LAYOUT'], title:'Desktop-Layout', category:'Allgemeine Qualität', origin:'standard', viewport:'desktop', steps:[{action:'overflow'}]},
    {id:'G_LAYOUT_MOBILE', requirements:['G_LAYOUT'], title:'Mobiles Layout', category:'Allgemeine Qualität', origin:'standard', viewport:'mobile', steps:[{action:'overflow'}]}
];
export const standardCaseIds = standardCases.map(c=>c.id);
export class InvalidFunctionalTarget extends Error {
    constructor(caseId: string, stepNumber: number) {
        super(`Testfall ${caseId}, Schritt ${stepNumber}: Fachliches Ziel statt HTML-Selektor erforderlich. Beschreibe das Bedienelement fachlich. Technische Selektoren und Locator-Felder gehören in die spätere Zuordnung.`);
    }
}
function list(v: unknown, max: number): unknown[] { if (!Array.isArray(v) || v.length > max) throw Error('Ungültige Liste / Limit'); return v; }
function distinct(ids: string[]) { if (new Set(ids).size !== ids.length) throw Error('Doppelte IDs'); }
export class FunctionalPlanValidator {
    validate(raw: unknown, approved: TestPlan['requirements'], depth: TestDepth, enforceCoverage = true): FunctionalPlan {
        const input = record(raw);
        const extra = list(input.requirements ?? [], 250).map(r => { const o = record(r); return {id:identifier(o.id), description:text(o.description,4000)}; });
        // The approved and mandatory global requirements are owned by the application, not the model.
        const fixed = [...approved, ...standardRequirements];
        for (const r of extra) { const match = fixed.find(x => x.id === r.id); if (match && match.description !== r.description) throw Error('Verbindliche Anforderung verändert: '+r.id); }
        const requirements = [...fixed, ...extra.filter(r => !fixed.some(x => x.id === r.id))];
        distinct(requirements.map(r=>r.id));
        const datasets = validateDatasets(input.datasets);
        const cases = list(input.cases, 160).filter(x=>!standardCases.some(c=>c.id===record(x).id)).map(x=>this.case(x, requirements, datasets));
        cases.push(...structuredClone(standardCases)); if(cases.length>160)throw Error('Testfalllimit'); distinct(cases.map(c=>c.id));
        const plan: FunctionalPlan = {requirements,datasets,cases,depth,exclusions:list(input.exclusions ?? [],50).map(x=>{const o=record(x);return {category:text(o.category,150),reason:text(o.reason,1000)};})};
        new FixtureSet().generate(plan);
        if (enforceCoverage) this.assertCoverage(plan);
        return plan;
    }
    private case(raw:unknown, requirements:TestPlan['requirements'], datasets:Dataset[]):FunctionalCase {
        const c=record(raw), id=identifier(c.id), refs=list(c.requirements,50).map(identifier); distinct(refs);
        if(!refs.length || refs.some(id=>!requirements.some(r=>r.id===id))) throw Error('Unbekannte Anforderung');
        const steps=list(c.steps,25).map((rawStep, index)=>{
            const s=record(rawStep);
            if ('selector' in s || 'locator' in s) throw new InvalidFunctionalTarget(id, index + 1);
            const action=text(s.action,20), target=noTarget(action)?undefined:text(s.target,300);
            if(target && /^(#|\[|\.|\/\/)|data-testid\s*=|getBy(Role|TestId|Label)\(/.test(target.trim()))
                throw new InvalidFunctionalTarget(id, index + 1);
            // Reuse the executable step schema for structural validation only; no synthetic selector is persisted.
            const check={...s,selector:noTarget(action)?undefined:'logicalTarget'};
            const safe = validateStep(check, datasets);
            const {selector:_selector,locator:_locator,...logical}=safe;
            return {...logical,target};
        });
        if(!steps.length || !steps.some(s=>['text','value','download','call','visible','overflow','healthy'].includes(s.action))) throw Error('Test ohne Prüfergebnis');
        const origin=c.origin==='manual'||c.origin==='imported'||c.origin==='regression' ? c.origin : 'ai';
        return {id,requirements:refs,title:text(c.title,200),category:text(c.category??'Fachliche Funktionen',100),origin,viewport:c.viewport==='mobile'?'mobile':'desktop',steps};
    }
    gaps(plan:FunctionalPlan):string[] {
        return plan.requirements.filter(r=>!plan.cases.some(c=>c.requirements.includes(r.id)&&c.steps.some(s=>['text','value','download','call',...(/(?:^|_)(G|Q)_/.test(r.id)?['visible','healthy','overflow']:[])].includes(s.action)))).map(r=>r.id);
    }
    assertCoverage(plan:FunctionalPlan) {
        const gaps=this.gaps(plan); if(gaps.length) throw Error('Anforderungen ohne passenden Sollwert: '+gaps.join(', '));
        for(const d of plan.datasets.filter(d=>d.profile==='invalid')) if(!plan.cases.some(c=>c.steps.some((s,i)=>s.action==='upload'&&s.dataset===d.id&&c.steps.slice(i+1).some(t=>['text','value','download','call'].includes(t.action))))) throw Error('Fehlertestdaten ohne nachfolgenden Sollwert: '+d.id);
    }
}
