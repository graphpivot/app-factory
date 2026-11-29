import type { RunState } from '../factory/contracts.ts';
import { RunStore } from '../factory/store.ts';
import { sha256 } from '../factory/build.ts';
import { record, identifier } from '../factory/validate.ts';
import { FunctionalPlanValidator, type FunctionalPlan } from './functional-plan.ts';
import { FixtureSet } from './fixture-set.ts';
import { randomUUID } from 'node:crypto';
export class PlanRevisions {
    private readonly store:RunStore;
    private readonly validator=new FunctionalPlanValidator();
    constructor(store:RunStore){this.store=store;}
    assertCurrent(s:RunState,hash:unknown){if(!s.functionalPlan||!s.functionalHash||hash!==s.functionalHash||sha256(JSON.stringify(s.functionalPlan,null,2))!==s.functionalHash)throw Error('Testplan veraltet. Bitte neu laden.');}
    async save(s:RunState,plan:FunctionalPlan,reason:string){
        const revision=(s.revision??0)+1, serialized=JSON.stringify(plan,null,2), hash=sha256(serialized);
        const previous=s.functionalPlan;
        const delta={added:plan.cases.filter(c=>!previous?.cases.some(p=>p.id===c.id)).map(c=>c.id),removed:previous?.cases.filter(c=>!plan.cases.some(p=>p.id===c.id)).map(c=>c.id)??[],changed:plan.cases.filter(c=>previous?.cases.some(p=>p.id===c.id&&JSON.stringify(p)!==JSON.stringify(c))).map(c=>c.id),datasetsAdded:plan.datasets.filter(d=>!previous?.datasets.some(p=>p.id===d.id)).map(d=>d.id),datasetsRemoved:previous?.datasets.filter(d=>!plan.datasets.some(p=>p.id===d.id)).map(d=>d.id)??[],datasetsChanged:plan.datasets.filter(d=>previous?.datasets.some(p=>p.id===d.id&&JSON.stringify(p)!==JSON.stringify(d))).map(d=>d.id)};
        await this.store.file(s,`functional-revision-${revision}.json`,serialized);
        await this.store.file(s,`functional-revision-${revision}-diff.json`,JSON.stringify({reason,delta,gaps:this.validator.gaps(plan)},null,2));
        for(const [id,data] of Object.entries(new FixtureSet().generate(plan)))await this.store.file(s,`revision-${revision}-fixture-${id}.json`,data);
        s.functionalPlan=plan;s.functionalHash=hash;s.revision=revision;s.revisionDelta=delta;s.approvedFunctionalHash=undefined;s.approvedTestPlanHash=undefined;s.testPlanHash=undefined;s.plan=undefined;s.error=undefined;
        await this.store.event(s,'test_plan_ready',`Testplan-Entwurf ${revision}: ${reason}. Neue Freigabe erforderlich.`);
    }
    patch(plan:FunctionalPlan,raw:unknown,approved:RunState['approvedRequirements'],origin:'ai'|'manual'|'imported'):FunctionalPlan {
        const p=record(raw), next=structuredClone(plan);
        const read=(key:string):unknown[]=>{const v=p[key]??[];if(!Array.isArray(v)||v.length>160)throw Error('Ungültiger Patch: '+key);return v;};
        const update=<T extends {id:string}>(items:T[],upsert:unknown[],remove:unknown[],protectedItem:(x:T)=>boolean,transform:(x:Record<string,unknown>)=>T)=>{
            const removed=remove.map(identifier), byId=new Map(items.map(x=>[x.id,x]));
            for(const id of removed){const old=byId.get(id);if(!old||protectedItem(old))throw Error('Eintrag geschützt oder unbekannt: '+id);byId.delete(id);}
            for(const item of upsert){const obj=record(item),id=identifier(obj.id),old=byId.get(id);if(old&&protectedItem(old))throw Error('Eintrag geschützt: '+id);byId.set(id,transform(obj));}return [...byId.values()];
        };
        next.cases=update(next.cases,read('upsertCases'),read('removeCases'),c=>c.origin==='standard'||(origin==='ai'&&c.origin!=='ai'&&c.origin!=='regression'),c=>({...c,origin}) as unknown as FunctionalPlan['cases'][number]);
        next.datasets=update(next.datasets,read('upsertDatasets'),read('removeDatasets'),d=>origin==='ai'&&(d.rows!==undefined||d.origin==='manual'||d.origin==='imported'),d=>({...d,origin}) as unknown as FunctionalPlan['datasets'][number]);
        for(const entry of read('addRequirements')){const r=record(entry),id=identifier(r.id);if(!id.startsWith('Q_')||next.requirements.some(x=>x.id===id))throw Error('Zusatzanforderung braucht neue Q_ ID');next.requirements.push({id,description:String(r.description??'')});}
        return this.validator.validate(next,approved??[],plan.depth,false);
    }
    async approve(s:RunState,hash:unknown){this.assertCurrent(s,hash);const plan=s.functionalPlan!;this.validator.assertCoverage(plan);for(const r of [...(s.approvedRequirements??[]),...(s.legacyRegression?.requirements??[])])if(!plan.requirements.some(x=>x.id===r.id&&x.description===r.description))throw Error('Anforderung verändert: '+r.id);const serialized=await this.store.read(s,`functional-revision-${s.revision}.json`);if(sha256(serialized)!==hash)throw Error('Revision beschädigt.');for(const [id,data] of Object.entries(new FixtureSet().generate(plan)))if(await this.store.read(s,`revision-${s.revision}-fixture-${id}.json`)!==data)throw Error('Testdatenrevision verändert: '+id);await this.store.file(s,'approved-functional-plan.json',serialized);s.approvedFunctionalHash=s.functionalHash;}
    async readApproved(s:RunState):Promise<FunctionalPlan>{const raw=await this.store.read(s,'approved-functional-plan.json');if(!s.functionalPlan||sha256(raw)!==s.approvedFunctionalHash||raw!==JSON.stringify(s.functionalPlan,null,2))throw Error('Fachlicher Testplan verändert.');return s.functionalPlan;}
    async archiveImport(s:RunState,name:string,base64:string,hash:string){const id=randomUUID();await this.store.file(s,`test-import-${id}.json`,JSON.stringify({name,base64,sha256:hash},null,2));await this.store.file(s,`test-import-meta-${id}.json`,JSON.stringify({name,sha256:hash},null,2));}
}
