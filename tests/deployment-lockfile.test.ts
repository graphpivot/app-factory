import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm, mkdir, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const script = resolve('scripts/ensure-lockfile.sh');

async function withFakeNpm(fn: (dir: string, env: NodeJS.ProcessEnv) => Promise<void>): Promise<void> {
    const dir = await mkdtemp(join(tmpdir(), 'factory-lock-'));
    try {
        const bin = join(dir, 'bin');
        await mkdir(bin);
        const npm = join(bin, 'npm');
        await writeFile(npm, '#!/bin/sh\nprintf "%s\\n" "$*" >> npm-calls\n[ "${FAIL_NPM:-0}" = 0 ] || exit 7\nprintf "{}\\n" > package-lock.json\n');
        await chmod(npm, 0o700);
        await fn(dir, { ...process.env, PATH: `${bin}:${process.env.PATH}`, REQUIRE_LOCKFILE: '0', FAIL_NPM: '0' });
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
}

test('Initialer Build ohne Lockfile löst Abhängigkeiten einmal auf', async () => {
    await withFakeNpm(async (cwd, env) => {
        execFileSync('sh', [script], { cwd, env, stdio: 'pipe' });
        assert.equal(await readFile(join(cwd, 'package-lock.json'), 'utf8'), '{}\n');
        assert.equal((await readFile(join(cwd, 'npm-calls'), 'utf8')).trim(), 'install --package-lock-only --ignore-scripts --no-audit --no-fund');
    });
});

test('Vorhandenes Lockfile wird nicht neu aufgelöst oder überschrieben', async () => {
    await withFakeNpm(async (cwd, env) => {
        await writeFile(join(cwd, 'package-lock.json'), 'bestehender Inhalt');
        execFileSync('sh', [script], { cwd, env: { ...env, REQUIRE_LOCKFILE: '1' }, stdio: 'pipe' });
        assert.equal(await readFile(join(cwd, 'package-lock.json'), 'utf8'), 'bestehender Inhalt');
        await assert.rejects(readFile(join(cwd, 'npm-calls')), { code: 'ENOENT' });
    });
});

test('Strikter Build ohne Lockfile bricht vor npm ab', async () => {
    await withFakeNpm(async (cwd, env) => {
        assert.equal(spawnSync('sh', [script], { cwd, env: { ...env, REQUIRE_LOCKFILE: '1' } }).status, 1);
        await assert.rejects(readFile(join(cwd, 'npm-calls')), { code: 'ENOENT' });
    });
});

test('Fehler bei Lockfile-Auflösung wird weitergegeben', async () => {
    await withFakeNpm(async (cwd, env) => {
        assert.equal(spawnSync('sh', [script], { cwd, env: { ...env, FAIL_NPM: '1' } }).status, 7);
        await assert.rejects(readFile(join(cwd, 'package-lock.json')), { code: 'ENOENT' });
    });
});

test('Ungültige Einstellung für Lockfile-Modus bricht ab', async () => {
    await withFakeNpm(async (cwd, env) => {
        assert.equal(spawnSync('sh', [script], { cwd, env: { ...env, REQUIRE_LOCKFILE: 'yes' } }).status, 1);
        await assert.rejects(readFile(join(cwd, 'npm-calls')), { code: 'ENOENT' });
    });
});
