import type { JsonProvider } from '../factory/contracts.ts';
/** Deterministic per-job call/time limit. Provider billing is not estimated from token guesses. */
export class BoundedProvider implements JsonProvider {
    private readonly provider: JsonProvider;
    private readonly maxCalls: number;
    private readonly deadline: number;
    private calls = 0;
    constructor(provider: JsonProvider, maxCalls: number, maxMs: number) { this.provider = provider; this.maxCalls = maxCalls; this.deadline = Date.now() + maxMs; }
    async generate<T>(task: string, input: unknown): Promise<T> {
        if (this.calls >= this.maxCalls || Date.now() > this.deadline)
            throw Error('KI-Aufruf- oder Laufzeitlimit erreicht.');
        this.calls++;
        return this.provider.generate<T>(task, input);
    }
    get used() { return this.calls; }
}
