import type { TestPlan } from '../factory/contracts.ts';
import { FixtureGenerator } from './fixtures.ts';
/** Generate in declared dependency order; cap the full serialized runner payload. */
export class FixtureSet {
    generate(plan: Pick<TestPlan, 'datasets'>): Record<string, string> {
        const datasets: Record<string, string> = Object.create(null), available: Record<string, Record<string, unknown>[]> = Object.create(null);
        const generator = new FixtureGenerator();
        for (const spec of plan.datasets) {
            datasets[spec.id] = generator.generate(spec, available);
            available[spec.id] = JSON.parse(datasets[spec.id]);
        }
        if (Buffer.byteLength(JSON.stringify(datasets)) > 7 * 1024 * 1024)
            throw Error('Testdaten überschreiten Runner-Limit.');
        return datasets;
    }
}
