import type { TestPlan } from '../factory/contracts.ts';
import { caseRequirements, testPlan } from '../factory/validate.ts';
import { standardCaseIds, standardRequirements } from './functional-plan.ts';

/** Namescope new cases only. Historical IDs and standard checks remain stable. */
export class ExecutionPlanComposer {
    namespace(plan: TestPlan, prefix: string, historical?: TestPlan): TestPlan {
        const requirementIds = new Set([...standardRequirements, ...(historical?.requirements ?? [])].map(r=>r.id));
        const caseIds = new Set([...standardCaseIds, ...(historical?.cases ?? []).map(c=>c.id)]);
        const dataIds = new Set((historical?.datasets ?? []).map(d=>d.id));
        const req = (id:string) => requirementIds.has(id) ? id : prefix + id;
        const data = (id:string) => dataIds.has(id) ? id : prefix + id;
        return testPlan({
            requirements: plan.requirements.map(r=>({...r,id:req(r.id)})),
            datasets: plan.datasets.map(d=>({...d,id:data(d.id),fields:d.fields.map(f=>({...f,reference:f.reference?{...f.reference,dataset:data(f.reference.dataset)}:undefined}))})),
            cases: plan.cases.map(c=>({...c,id:caseIds.has(c.id)?c.id:prefix+c.id,requirements:caseRequirements(c).map(req),requirement:undefined,steps:c.steps.map(t=>({...t,dataset:t.dataset?data(t.dataset):undefined,value:t.action==='upload'?(t.value??t.dataset+'.json'):t.value}))}))
        });
    }
}
