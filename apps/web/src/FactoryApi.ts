import type { RunState, Knowledge } from '../../../packages/factory/contracts.ts';
export class FactoryApi {
    private readonly root: string;
    constructor(id: string) { this.root = '/api/projects/' + id + '/factory'; }
    private async call<T>(path = '', body?: unknown): Promise<T> {
        const res = await fetch(this.root + path, { method: body === undefined ? 'GET' : 'POST', headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin' });
        const value = await res.json();
        if (!res.ok)
            throw Error(value.error ?? 'Aktion fehlgeschlagen.');
        return value as T;
    }
    run(id: string) { return this.call<RunState>('/' + id); }
    runs() { return this.call<RunState[]>(); }
    start(request: string, cycles: number, mode?: string, testDepth='standard') { return this.call<RunState>('', { request, cycles, mode, testDepth }); }
    approve(id: string, selected: number, requirements: string, manualTestApproval: boolean) { return this.call('/' + id + '/approve', { selected, requirements, manualTestApproval }); }
    refineConcept(id: string, selected: number, instruction: string, requirementsDraft?: string) {
        return this.call<RunState>('/' + id + '/refine-concept', { selected, instruction, requirementsDraft });
    }
    approveTests(id: string, hash: string) { return this.call('/' + id + '/approve-tests', { hash }); }
    reviseTests(id:string,hash:string,change:object){return this.call<RunState>('/'+id+'/revise-tests',{hash,...change});}
    release(id: string, version: string, notes: string) { return this.call('/' + id + '/release', { version, notes }); }
    preview(id: string, variant?: number) {
        return this.call<{
            url: string;
        }>('/' + id + '/preview' + (variant === undefined ? '' : '?variant=' + variant));
    }
    restore(id: string) { return this.call<RunState>('/' + id + '/restore', {}); }
    knowledge(id: string) { return this.call<Knowledge>('/' + id + '/knowledge'); }
    remote(id: string, body: unknown) {
        return this.call<{
            url?: string;
            commit?: string;
            message?: string;
            runId?: string;
        }>('/' + id + '/remote', body);
    }
    screenshot(id: string, browser: string, caseId: string) { return this.root + '/' + id + '/screenshots/' + encodeURIComponent(browser) + '/' + encodeURIComponent(caseId); }
    file(id: string, file: string) { return this.root + '/' + id + '/files/' + file; }
}
