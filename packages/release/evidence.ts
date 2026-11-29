import { RunStore } from '../factory/store.ts';
import { sha256, SingleHtmlBuilder } from '../factory/build.ts';
import { source, passed } from '../factory/validate.ts';
import type { RunState, TestReport } from '../factory/contracts.ts';
import { UiContractManager, type Binding } from '../testing/ui-contract.ts';
import { ExecutionPlanComposer } from '../testing/execution-plan.ts';
import { PlanRevisions } from '../testing/plan-revisions.ts';
import { FixtureSet } from '../testing/fixture-set.ts';
export class EvidenceValidator {
    private readonly store: RunStore;
    constructor(store: RunStore) { this.store = store; }
    async manifest(s: RunState): Promise<Record<string, string>> {
        if (!s.plan || !s.report || !s.hash || !s.cycle)
            throw Error('Nachweise fehlen.');
        const prefix = `cycle-${s.cycle}`;
        const files = ['app.html', prefix + '-source.json', prefix + '-plan.json', prefix + '-report.json', 'knowledge.json', 'approved-test-plan.json'];
        const data: Record<string, string> = {};
        for (const file of files)
            data[file] = await this.store.read(s, file);
        if (new SingleHtmlBuilder().build(source(JSON.parse(data[files[1]]))) !== data['app.html'] || sha256(data['app.html']) !== s.hash)
            throw Error('Rebuild weicht vom geprüften HTML ab.');
        if (JSON.stringify(JSON.parse(data[files[2]])) !== JSON.stringify(s.plan) || data['approved-test-plan.json'] !== data[files[2]] || sha256(data['approved-test-plan.json']) !== s.approvedTestPlanHash)
            throw Error('Testplan weicht ab.');
        if(s.functionalPlan) {
            const functional=await new PlanRevisions(this.store).readApproved(s);
            const bindingFile=prefix+'-bindings.json';
            data['approved-functional-plan.json']=await this.store.read(s,'approved-functional-plan.json');
            data[bindingFile]=await this.store.read(s,bindingFile);
            const composer=new ExecutionPlanComposer();
            const expected=composer.namespace(new UiContractManager().compile(functional,JSON.parse(data[bindingFile]) as Binding[]),s.executionNamespace!,s.legacyRegression);
            if(JSON.stringify(expected)!==JSON.stringify(s.plan))throw Error('Technische Testimplementierung weicht vom fachlichen Plan ab.');
        }
        const report = JSON.parse(data[files[3]]) as TestReport;
        if (!passed(report, s.plan, s.hash) || JSON.stringify({ ...report, results: report.results.map(({ screenshot, ...r }) => r) }) !== JSON.stringify(s.report))
            throw Error('Testnachweis weicht ab.');
        for (const [id, expected] of Object.entries(new FixtureSet().generate(s.plan))) {
            const name = prefix + '-fixture-' + id + '.json', approved = 'approved-fixture-' + id + '.json';
            data[name] = await this.store.read(s, name);
            data[approved] = await this.store.read(s, approved);
            if (data[name] !== expected || data[approved] !== expected)
                throw Error('Fixture weicht ab: ' + id);
        }
        const hashes = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, sha256(v)]));
        hashes.approvedRequirements = sha256(JSON.stringify(s.approvedRequirements ?? null));
        hashes.approvedConcept = sha256(JSON.stringify(s.concepts?.[s.selected ?? 0] ?? null));
        return hashes;
    }
    async seal(s: RunState): Promise<string> { return sha256(JSON.stringify(await this.manifest(s))); }
    async verify(s: RunState): Promise<Record<string, string>> {
        const hashes = await this.manifest(s);
        if (!s.evidenceSeal || sha256(JSON.stringify(hashes)) !== s.evidenceSeal)
            throw Error('Qualitätsnachweise wurden nach der Prüfung verändert.');
        return hashes;
    }
}
