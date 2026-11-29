import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { validateInput } from '../packages/domain/project.ts';
import type { Project } from '../packages/domain/project.ts';
import { SessionService, AdminCredentials, LoginLimiter } from '../packages/security/session.ts';
import { WorkspaceService } from '../packages/workspace/workspace.ts';
import { ProjectService } from '../packages/projects/service.ts';
import type { ProjectRepository } from '../packages/database/repository.ts';
class MemoryRepository implements ProjectRepository {
    private rows = new Map<string, Project>();
    async list(owner: string) { return [...this.rows.values()].filter(p => p.ownerId === owner); }
    async find(owner: string, id: string) { const p = this.rows.get(id); return p?.ownerId === owner ? p : null; }
    async insert(p: Project) { this.rows.set(p.id, p); }
    async updateRequirements(owner: string, id: string, text: string) {
        const p = await this.find(owner, id);
        if (p)
            p.requirements = text;
    }
    async withProjectLock<T>(_id: string, work: () => Promise<T>): Promise<T> { return work(); }
}
const input = { name: 'Testprojekt', mode: 'create', requirements: 'Ein Dashboard' } as const;
test('Validierung: Name, Modus und Importpflicht', () => {
    assert.equal(validateInput(input).name, 'Testprojekt');
    assert.throws(() => validateInput({ ...input, name: '' }));
    assert.throws(() => validateInput({ ...input, mode: 'invalid' }));
    assert.throws(() => validateInput({ ...input, mode: 'test' }));
    assert.throws(() => validateInput({ ...input, mode: 'modify', html: '!!!' }));
    assert.throws(() => validateInput({ ...input, mode: 'modify', html: Buffer.alloc(2097153).toString('base64') }));
});
test('Session: Signatur, Manipulation, Ablauf', () => {
    const service = new SessionService('x'.repeat(32));
    const token = service.issue('admin', 0);
    assert.equal(service.verify(token, 1), 'admin');
    assert.equal(service.verify(token + 'a', 1), null);
    assert.equal(service.verify(token, 8 * 3600000), null);
    assert.equal(service.verify(undefined), null);
});
test('Admin-Anmeldung prüft Passwort und Benutzer', () => {
    const auth = new AdminCredentials('admin', 'long-test-password');
    assert.equal(auth.verify('admin', 'long-test-password'), true);
    assert.equal(auth.verify('admin', 'wrong'), false);
    assert.equal(auth.verify('other', 'long-test-password'), false);
});
test('Anmeldeversuche werden begrenzt', () => {
    const limiter = new LoginLimiter();
    for (let i = 0; i < 5; i++)
        assert.equal(limiter.allow('client', 0), true);
    assert.equal(limiter.allow('client', 0), false);
    assert.equal(limiter.allow('client', 60000), true);
});
test('Workspace blockiert Traversal', () => { assert.throws(() => new WorkspaceService('/tmp').path('../secret')); });
test('Projekt anlegen, Git-Commit und Wissen aktualisieren', async () => {
    const root = await mkdtemp(join(tmpdir(), 'factory-'));
    try {
        const service = new ProjectService(new MemoryRepository(), new WorkspaceService(root));
        const p = await service.create('owner', input);
        const before = await service.details('owner', p.id);
        assert.match(before.head, /^[a-f0-9]{40}$/);
        assert.equal(before.knowledge.REQUIREMENTS.trim(), input.requirements);
        assert.equal((await service.list('owner')).length, 1);
        await service.update('owner', p.id, 'Neue Anforderungen');
        const after = await service.details('owner', p.id);
        assert.notEqual(after.head, before.head);
        assert.equal(after.knowledge.REQUIREMENTS.trim(), 'Neue Anforderungen');
        assert.equal(after.requirements, 'Neue Anforderungen');
        await assert.rejects(service.get('other', p.id));
        await assert.rejects(service.update('other', p.id, 'Nicht erlaubt'));
    }
    finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('Import bewahrt exakte Bytes; Download prüft Hash und Eigentümer', async () => {
    const root = await mkdtemp(join(tmpdir(), 'factory-'));
    try {
        const workspace = new WorkspaceService(root);
        const service = new ProjectService(new MemoryRepository(), workspace);
        const bytes = Buffer.from([60, 104, 116, 109, 108, 62, 233, 13, 10]);
        const p = await service.create('owner', { ...input, mode: 'modify', html: bytes.toString('base64') });
        assert.equal(p.status, 'imported');
        assert.deepEqual(await service.original('owner', p.id), bytes);
        assert.deepEqual(await readFile(join(workspace.path(p.id), 'original', 'app.html')), bytes);
        await assert.rejects(service.original('other', p.id));
        await service.update('owner', p.id, 'Änderung planen');
        assert.deepEqual(await service.original('owner', p.id), bytes);
    }
    finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('Unbekannte Projekt-ID liefert Fehler', async () => { const s = new ProjectService(new MemoryRepository(), new WorkspaceService('/tmp')); await assert.rejects(s.get('owner', randomUUID())); });
