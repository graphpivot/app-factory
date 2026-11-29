import type { TestPlan, TestCase } from '../factory/contracts.ts';
import { caseRequirements } from '../factory/validate.ts';
import { FunctionalPlanValidator, noTarget, standardRequirements, standardCaseIds, type FunctionalCase, type FunctionalPlan } from './functional-plan.ts';
import type { Binding } from './ui-contract.ts';

/** Historical executable tests become editable logical cases; old locators remain separate hints. */
export class RegressionCatalog {
    extend(current: FunctionalPlan, prior: TestPlan, approved: TestPlan['requirements']): FunctionalPlan {
        const historical = prior.cases.filter(c => !standardCaseIds.includes(c.id));
        const preservedRequirements = prior.requirements.filter(r => !standardRequirements.some(g => g.id === r.id));
        const ids = new Set(current.cases.map(c => c.id));
        if (historical.some(c => ids.has(c.id))) throw Error('Neue Testfall-ID kollidiert mit Regressionstest.');
        const dataIds = new Set(current.datasets.map(d => d.id));
        if (prior.datasets.some(d => dataIds.has(d.id))) throw Error('Neue Testdaten-ID kollidiert mit Regressionstest.');
        return new FunctionalPlanValidator().validate({
            ...current,
            requirements: [...current.requirements, ...preservedRequirements],
            datasets: [...prior.datasets, ...current.datasets],
            cases: [...historical.map(c => this.logical(c)), ...current.cases]
        }, approved, current.depth, false);
    }
    private logical(c: TestCase): FunctionalCase {
        return {
            id: c.id, title: c.title, requirements: caseRequirements(c), category: 'Regression – bestehende Funktionen',
            viewport: c.viewport ?? 'desktop', origin: c.origin ?? 'regression',
            steps: c.steps.map((step, index) => {
                const {selector, locator, ...rest} = step;
                const target = noTarget(step.action) ? undefined : this.target(c, index);
                return {...rest, target};
            })
        };
    }
    private target(c: TestCase, index: number): string {
        const step = c.steps[index];
        if(c.logicalTargets?.[index]) return c.logicalTargets[index]!;
        const label = step.locator?.kind === 'label' || step.locator?.kind === 'role' ? step.locator.name : undefined;
        // Never copy raw CSS IDs/selectors into the functional plan.
        const title = c.title.slice(0, 180).replace(/^[#.\[]/, 'Element ');
        return label ? `Bedienelement „${label.slice(0, 180)}“` : `${title} – ${step.action === 'call' ? 'Funktion' : 'Bedienelement'} in Schritt ${index + 1}`;
    }
    hints(prior: TestPlan | undefined, plan: FunctionalPlan): Binding[] {
        if (!prior) return [];
        return prior.cases.flatMap(c => c.steps.flatMap((step, index) => {
            const logical = plan.cases.find(p => p.id === c.id)?.steps[index];
            if (noTarget(step.action) || !logical || logical.action !== step.action || logical.target !== this.target(c, index)) return [];
            return [{caseId:c.id, index, ...(step.locator ? {locator:step.locator} : {selector:step.selector})}];
        }));
    }
}
