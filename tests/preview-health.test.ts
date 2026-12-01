
    
  
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createHmac, randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

async function freePort(): Promise<number> {
    const server = createServer();
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    return address.port;
}

test('Preview readiness detects missing volume and keeps unsigned content inaccessible', async () => {
    const data = await mkdtemp(join(tmpdir(), 'preview-health-'));
    const port = await freePort();
    const secret = 'preview-test-secret-32-characters-long';
    const child = spawn(process.execPath, [ 'apps/preview/main.ts'], {
        env: { ...process.env, APP_ORIGIN: 'https://factory.example.com', PREVIEW_SECRET: secret, DATA_DIR: data, PREVIEW_PORT: String(port) },
        stdio: 'ignore',
    });
    const base = `http://127.0.0.1:${port}`;
    const exited = new Promise<void>(resolve => child.once('exit', () => resolve()));
    try {
        let response: Response | undefined;
        for (let attempt = 0; attempt < 50; attempt++) {
            try { response = await fetch(`${base}/health/ready`); break; } catch { await sleep(100); }
        }
        assert.equal(response?.status, 200);
        assert.deepEqual(await response?.json(), { ok: true });
        assert.equal((await fetch(`${base}/view/invalid.invalid`)).status, 404);
        const p = randomUUID(), r = randomUUID(), f = 'concept-2.html';
        const directory = join(data, 'factory', p, r);
        const html = '<!doctype html><meta charset="utf-8"><style>h1{color:navy}</style><h1>Entwurf C</h1>';
        await mkdir(directory, { recursive: true });
        await writeFile(join(directory, f), html);
        const payload = Buffer.from(JSON.stringify({ p, r, f, exp: Date.now() + 60_000 })).toString('base64url');
        const signature = createHmac('sha256', secret).update(payload).digest('base64url');
        response = await fetch(`${base}/view/${payload}.${signature}`);
        assert.equal(response.status, 200);
        assert.match(response.headers.get('content-type') ?? '', /^text\/html/);
        assert.match(response.headers.get('content-security-policy') ?? '', /script-src 'none'.*style-src 'unsafe-inline'/);
        assert.equal(await response.text(), html);
        await rm(data, { recursive: true, force: true });
        response = await fetch(`${base}/health/ready`);
        assert.equal(response.status, 503);
        assert.deepEqual(await response.json(), { ok: false });
    } finally {
        child.kill('SIGTERM');
        await Promise.race([exited, sleep(2000)]);
        await rm(data, { recursive: true, force: true });
    }
});

