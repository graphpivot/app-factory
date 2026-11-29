import type { JsonProvider, Step, TestPlan } from '../factory/contracts.ts';
import { record, text, validateLocator, testPlan } from '../factory/validate.ts';
import { noTarget, type FunctionalPlan } from './functional-plan.ts';
export type Binding = {caseId:string; index:number; selector?:string; locator?:Step['locator']; reason?:string};
export class UiContractManager {
    contract(plan:FunctionalPlan) {
        return plan.cases.flatMap(c=>c.steps.flatMap((s,index)=>noTarget(s.action)?[]:[{caseId:c.id,index,target:s.target,action:s.action}]));
    }
    async discover(ai:JsonProvider, plan:FunctionalPlan, html:string, previous?:Binding[], failures?:unknown, original?:string):Promise<Binding[]> {
        const contract=this.contract(plan);
        if(!contract.length) return [];
        const answer=record(await ai.generate('Unabhängiger UI Discovery Agent: Ordne fachliche Referenzen ausschließlich tatsächlich vorhandenen HTML/JS-Elementen im Build zu. Berücksichtige dynamische Zustände. Bevorzuge locator:{kind:"role",role:"button",name:"..."}, kind:label/testid mit name; alternativ selector (CSS), für call exakter globaler Funktionspfad. JSON {bindings:[{caseId,index,locator? oder selector?,reason?}]}. Keine Sollwerte, keine Schritte verändern, keine Elemente erfinden. Unauflösbare Zuordnungen auslassen; diese führen zu einem technischen Fehler. Vorherige Zuordnungen nur bei fachlich identischer Bedeutung ändern, mit konkretem reason.',{contract,html,previous,failures,original}));
        if(!Array.isArray(answer.bindings)) throw Error('Zuordnungen fehlen.');
        const bindings=answer.bindings.map(raw=>{const b=record(raw);if(typeof b.index!=='number'||!Number.isInteger(b.index))throw Error('Index');const entry=contract.find(c=>c.caseId===b.caseId&&c.index===b.index);if(!entry)throw Error('Unbekannte Zuordnung');if((b.selector===undefined)===(b.locator===undefined))throw Error('Genau ein Locator erforderlich');const binding:Binding={caseId:entry.caseId,index:entry.index,...(b.locator!==undefined?{locator:validateLocator(b.locator)}:{selector:text(b.selector,500)})}; const prior=previous?.find(x=>x.caseId===binding.caseId&&x.index===binding.index); if(prior&&(prior.selector!==binding.selector||JSON.stringify(prior.locator)!==JSON.stringify(binding.locator)))binding.reason=text(b.reason,1000);return binding;});
        if(new Set(bindings.map(b=>b.caseId+':'+b.index)).size!==bindings.length)throw Error('Mehrdeutige Zuordnung');
        return bindings;
    }
    compile(plan:FunctionalPlan, bindings:Binding[]):TestPlan {
        const contract=this.contract(plan);
        if(bindings.length!==contract.length || contract.some(c=>bindings.filter(b=>b.caseId===c.caseId&&b.index===c.index).length!==1))throw Error('Technische Zuordnung unvollständig');
        return testPlan({requirements:plan.requirements,datasets:plan.datasets,cases:plan.cases.map(c=>({id:c.id,requirements:c.requirements,title:c.title,origin:c.origin,logicalTargets:c.steps.map(s=>s.target??null),viewport:c.viewport,steps:c.steps.map((s,index)=>{const {target,...step}=s; const b=bindings.find(x=>x.caseId===c.id&&x.index===index);return {...step,...(b?{selector:b.selector,locator:b.locator}:{})};})}))});
    }
}
