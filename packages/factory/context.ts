import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { WorkspaceService } from '../workspace/workspace.ts';
import { sha256 } from './build.ts';
import { RunStore } from './store.ts';
import type { RunState } from './contracts.ts';
export class ContextManager {
    private readonly workspace: WorkspaceService;
    private readonly store: RunStore;
    constructor(workspace: WorkspaceService, store: RunStore) { this.workspace = workspace; this.store = store; }
    async existing(s: RunState): Promise<string> {
        if (s.incomingCommit)
            return this.store.read(s, 'incoming.html');
        for (const path of ['dist/app.html', 'original/app.html']) {
            try {
                const bytes = await readFile(join(this.workspace.path(s.projectId), path));
                const html = bytes.toString('utf8');
                if (!Buffer.from(html, 'utf8').equals(bytes))
                    throw Error('HTML muss UTF-8-kodiert sein. Original bleibt unverändert.');
                return html;
            }
            catch (e) {
                if ((e as NodeJS.ErrnoException).code !== 'ENOENT')
                    throw e;
            }
        }
        return '';
    }
    async load(s: RunState) {
        const dir = this.workspace.path(s.projectId), existing = await this.existing(s);
        const globalRules = (await Promise.all(['AGENTS.md', 'rules/factory/AGENTS.md', 'rules/coding/AGENTS.md', 'rules/testing/AGENTS.md'].map(p => readFile(p, 'utf8')))).join('\n\n');
        const rules = (await Promise.all(['AGENTS.md', 'tests/AGENTS.md'].map(p => readFile(join(dir, p), 'utf8')))).join('\n\n');
        const knowledge = await this.workspace.knowledge(s.projectId);
        let releasedRequirements: unknown;
        try {
            releasedRequirements = JSON.parse(await readFile(join(dir, 'knowledge', 'APPROVED_REQUIREMENTS.json'), 'utf8'));
        }
        catch (e) {
            if ((e as NodeJS.ErrnoException).code !== 'ENOENT')
                throw e;
        }
        const observed = (await this.store.list(s.projectId)).find(r => r.id !== s.id && r.status === 'test_complete' && !r.incomingCommit && r.hash === sha256(existing));
        const observedKnowledge = observed ? JSON.parse(await this.store.read(observed, 'knowledge.json')) : undefined;
        return { request: s.request, approvedRequirements: s.approvedRequirements, mode: s.mode, knowledge, releasedRequirements, observedKnowledge, rules, globalRules, existing };
    }
}
