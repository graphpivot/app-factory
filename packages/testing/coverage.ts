import type { FunctionalPlan } from './functional-plan.ts';

export function uncoveredRequirements(plan: FunctionalPlan): FunctionalPlan['requirements'] {
    return plan.requirements.filter(requirement => {
        const quality = /(?:^|_)(G|Q)_/.test(requirement.id);
        const actions = quality
            ? ['text', 'value', 'download', 'call', 'visible', 'healthy', 'overflow']
            : ['text', 'value', 'download', 'call'];
        return !plan.cases.some(testCase => testCase.requirements.includes(requirement.id)
            && testCase.steps.some(step => actions.includes(step.action)));
    });
}
