import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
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
    const child = spawn(process.execPath, [ 'apps/preview/main.ts'], {
        env: { ...process.env, APP_ORIGIN: 'https://factory.example.com', PREVIEW_SECRET: 'preview-test-secret-32-characters-long', DATA_DIR: data, PREVIEW_PORT: String(port) },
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
