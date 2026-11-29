import { mkdir, readFile, writeFile, rename, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { assertId } from '../domain/project.ts';
import type { RunState } from './contracts.ts';
export class RunStore {
    private readonly root: string;
    constructor(root: string) { this.root = root; }
    directory(project: string, run: string): string { assertId(project); assertId(run); return join(this.root, 'factory', project, run); }
    async save(state: RunState): Promise<void> { const dir = this.directory(state.projectId, state.id); await mkdir(dir, { recursive: true, mode: 0o700 }); const tmp = join(dir, randomUUID() + '.tmp'); await writeFile(tmp, JSON.stringify(state, null, 2)); await rename(tmp, join(dir, 'state.json')); }
    async load(project: string, run: string): Promise<RunState> { return JSON.parse(await readFile(join(this.directory(project, run), 'state.json'), 'utf8')); }
    async list(project: string): Promise<RunState[]> {
        assertId(project);
        const dir = join(this.root, 'factory', project);
        await mkdir(dir, { recursive: true });
        const entries = await readdir(dir, { withFileTypes: true });
        const states: RunState[] = [];
        for (const e of entries.filter(x => x.isDirectory())) {
            try {
                states.push(await this.load(project, e.name));
            }
            catch (err) {
                if ((err as NodeJS.ErrnoException).code !== 'ENOENT')
                    throw err;
            }
        }
        return states.sort((a, b) => b.events[0].at.localeCompare(a.events[0].at));
    }
    async file(s: RunState, name: string, data: string): Promise<void> {
        if (!/^[a-zA-Z0-9_.-]+$/.test(name) || name.startsWith('.'))
            throw new Error('Dateiname');
        const dir = this.directory(s.projectId, s.id);
        const tmp = join(dir, randomUUID() + '.tmp');
        await writeFile(tmp, data, { mode: 0o600 });
        await rename(tmp, join(dir, name));
    }
    async read(s: RunState, name: string): Promise<string> {
        if (!/^[a-zA-Z0-9_.-]+$/.test(name) || name.startsWith('.'))
            throw new Error('Dateiname');
        return readFile(join(this.directory(s.projectId, s.id), name), 'utf8');
    }
    async event(s: RunState, status: string, message: string): Promise<void> { s.status = status; s.events.push({ at: new Date().toISOString(), message }); await this.save(s); }
}
