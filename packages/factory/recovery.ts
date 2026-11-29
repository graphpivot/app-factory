import { RunStore } from './store.ts';
import type { RunState } from './contracts.ts';
export function interruptedState(s: RunState): boolean {
    return !['concept_ready', 'test_plan_ready', 'review', 'released', 'blocked', 'test_complete'].includes(s.status);
}
interface IntentQueue {
    hasIntent(run: string, kind: string): Promise<boolean>;
    enqueue(project: string, run: string, kind: string): Promise<void>;
}
export class RecoveryService {
    private readonly store: RunStore;
    constructor(store: RunStore) { this.store = store; }
    async reconcile(project: string, active: boolean, queue?: IntentQueue): Promise<void> {
        if (active)
            return;
        for (const state of await this.store.list(project)) {
            if (state.status === 'queued' && state.jobKind && queue && !await queue.hasIntent(state.id, state.jobKind)) {
                if (state.incomingCommit)
                    await this.store.read(state, 'incoming.html');
                await queue.enqueue(project, state.id, state.jobKind);
                return;
            }
            if (interruptedState(state))
                await this.store.event(state, 'blocked', 'Unterbrochener Auftrag erkannt; Nachweise erhalten. Bitte neuen Auftrag starten.');
        }
    }
}
