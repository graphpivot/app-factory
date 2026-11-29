import { mkdir, writeFile, readFile, rm, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { assertId, DomainError } from '../domain/project.ts';
import type { ProjectInput } from '../domain/project.ts';
import { GitService } from './git.ts';
const folders = ['knowledge', 'concepts', 'planning', 'src/modules', 'tests/fixtures', 'tests/generators', 'reports', 'dist', 'original'];
const knowledgeNames = ['REQUIREMENTS', 'APPLICATION_BEHAVIOR', 'FUNCTIONAL_SPEC', 'DATA_MODEL', 'ARCHITECTURE', 'BUSINESS_RULES', 'DESIGN', 'DECISIONS', 'KNOWN_ISSUES'];
/** Owns the on-disk layout; imported bytes are never executed. */
export class WorkspaceService {
    private readonly root: string;
    private readonly git: GitService;
    constructor(root: string, git = new GitService()) {
        this.root = root;
        this.git = git;
    }
    path(id: string): string {
        assertId(id);
        return join(this.root, 'projects', id);
    }
    async create(id: string, input: ProjectInput): Promise<string | null> {
        const dir = this.path(id);
        await mkdir(join(this.root, 'projects'), { recursive: true, mode: 0o700 });
        await mkdir(dir, { mode: 0o700 });
        try {
            await this.createFolders(dir);
            await this.writeKnowledge(dir, input.requirements);
            await this.writeProjectFiles(dir, id, input);
            const hash = await this.saveOriginal(dir, input.html);
            await this.git.initialize(dir);
            return hash;
        }
        catch (error) {
            await rm(dir, { recursive: true, force: true });
            throw error;
        }
    }
    private async createFolders(dir: string): Promise<void> {
        for (const folder of folders) {
            await mkdir(join(dir, folder), { recursive: true });
            await writeFile(join(dir, folder, '.gitkeep'), '');
        }
    }
    private async writeKnowledge(dir: string, requirements: string): Promise<void> {
        await writeFile(join(dir, 'knowledge', 'REQUIREMENTS.md'), requirements + '\n');
        for (const name of knowledgeNames.filter(name => name !== 'REQUIREMENTS')) {
            await writeFile(join(dir, 'knowledge', name + '.md'), `# ${name}\n\nNoch nicht analysiert oder implementiert.\n`);
        }
    }
    private async writeProjectFiles(dir: string, id: string, input: ProjectInput): Promise<void> {
        await writeFile(join(dir, 'AGENTS.md'), '# Projektregeln\n\nNur freigegebene Anforderungen umsetzen. Original schützen. Tests unabhängig definieren und tatsächlich ausführen. Siehe knowledge/ und tests/. Keine Secrets speichern.\n');
        await writeFile(join(dir, 'tests', 'AGENTS.md'), '# Tests\n\nTestfälle aus Anforderungen ableiten. Sollwerte unabhängig berechnen. Nicht ausgeführte Tests nicht als bestanden markieren.\n');
        await writeFile(join(dir, 'tests', 'TEST_CASES.json'), '[]\n');
        await writeFile(join(dir, '.gitattributes'), 'original/app.html -text\n');
        await writeFile(join(dir, 'project.json'), JSON.stringify({ id, name: input.name, mode: input.mode }, null, 2));
    }
    private async saveOriginal(dir: string, encoded?: string): Promise<string | null> {
        if (encoded === undefined)
            return null;
        const bytes = Buffer.from(encoded, 'base64');
        const hash = this.hash(bytes);
        await writeFile(join(dir, 'original', 'app.html'), bytes, { flag: 'wx', mode: 0o400 });
        await writeFile(join(dir, 'original', 'manifest.json'), JSON.stringify({ sha256: hash, encoding: 'original-bytes' }, null, 2));
        return hash;
    }
    private hash(bytes: Buffer): string {
        return createHash('sha256').update(bytes).digest('hex');
    }
    async original(id: string, expected: string | null): Promise<Buffer> {
        if (!expected)
            throw new DomainError('Keine Originaldatei vorhanden.', 404);
        const bytes = await readFile(join(this.path(id), 'original', 'app.html'));
        if (this.hash(bytes) !== expected)
            throw new DomainError('Originaldatei stimmt nicht mit Prüfsumme überein.', 409);
        return bytes;
    }
    async head(id: string): Promise<string> {
        return this.git.head(this.path(id));
    }
    async updateRequirements(id: string, text: string): Promise<string> {
        const dir = this.path(id);
        const path = join(dir, 'knowledge', 'REQUIREMENTS.md');
        const tmp = path + '.' + randomUUID();
        const old = await readFile(path, 'utf8');
        await import('node:fs/promises').then(fs => fs.appendFile(join(dir, 'knowledge', 'REQUIREMENTS_HISTORY.md'), '\n## Vorheriger Stand (' + new Date().toISOString() + ')\n' + old + '\n'));
        await writeFile(tmp, text + '\n');
        await rename(tmp, path);
        return this.git.checkpoint(dir, 'Update requirements');
    }
    async knowledge(id: string): Promise<Record<string, string>> {
        const result: Record<string, string> = {};
        for (const name of knowledgeNames) {
            result[name] = await readFile(join(this.path(id), 'knowledge', name + '.md'), 'utf8');
        }
        return result;
    }
}
