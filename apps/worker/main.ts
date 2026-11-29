import pg from 'pg';
import { setTimeout as sleep } from 'node:timers/promises';
import { RecoveryService } from '../../packages/factory/recovery.ts';
import { PostgresProjectRepository } from '../../packages/database/postgres.ts';
import { JobQueue } from '../../packages/factory/queue.ts';
import { RunStore } from '../../packages/factory/store.ts';
import { FactoryEngine } from '../../packages/factory/engine.ts';
import { WorkspaceService } from '../../packages/workspace/workspace.ts';
import { OpenAiProvider } from '../../packages/providers/openai.ts';
import { RemoteBrowserRunner } from '../../packages/testing/runner-client.ts';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const store = new RunStore(process.env.DATA_DIR ?? '/data'), queue = new JobQueue(pool);
const engine = new FactoryEngine(store, new WorkspaceService(process.env.DATA_DIR ?? '/data'), new OpenAiProvider(), new RemoteBrowserRunner());
const guard = await pool.connect();
guard.on('error', () => { console.error('Worker-Lock verloren'); process.exit(1); });
if (!(await guard.query<{
    locked: boolean;
}>('SELECT pg_try_advisory_lock(846214) AS locked')).rows[0].locked) {
    guard.release();
    await pool.end();
    throw Error('Ein Worker ist bereits aktiv.');
}
const recovery = new RecoveryService(store), repo = new PostgresProjectRepository(pool);
// The previous process is no longer holding the singleton lock. Never steal merely on heartbeat age.
await pool.query("UPDATE factory_jobs SET status='failed' WHERE status='running'");
const capabilities = { aiConfigured: Boolean(process.env.AI_API_KEY && process.env.AI_MODEL), runnerConfigured: Boolean(process.env.RUNNER_URL && process.env.RUNNER_TOKEN) };
async function workerHeartbeat() {
    await guard.query('INSERT INTO worker_status(id,heartbeat,capabilities) VALUES(1,now(),$1::jsonb) ON CONFLICT(id) DO UPDATE SET heartbeat=excluded.heartbeat,capabilities=excluded.capabilities', [JSON.stringify(capabilities)]);
}
await workerHeartbeat();
const healthTimer = setInterval(() => { void workerHeartbeat().catch(() => { console.error('Worker-Status nicht speicherbar'); process.exit(1); }); }, 15000);
let lastRecovery = 0;
let stopping = false;
process.on('SIGTERM', () => { stopping = true; });
process.on('SIGINT', () => { stopping = true; });
while (!stopping) {
    try {
        await guard.query('SELECT 1');
        if (Date.now() - lastRecovery > 30000) {
            const projects = (await pool.query<{
                id: string;
            }>('SELECT id FROM projects')).rows;
            for (const project of projects)
                await repo.withProjectLock(project.id, async () => recovery.reconcile(project.id, await queue.active(project.id), queue));
            lastRecovery = Date.now();
        }
        const job = await queue.claim();
        if (!job) {
            await sleep(1000);
            continue;
        }
        const timer = setInterval(() => { void queue.heartbeat(job.id).catch(() => console.error('Heartbeat fehlgeschlagen')); }, 15000);
        try {
            await (async () => {
                const s = await store.load(job.project_id, job.run_id);
                try {
                    if (s.status !== 'queued' || (s.jobKind && s.jobKind !== job.kind))
                        throw Error('Job-Intent und gespeicherter Zustand stimmen nicht überein.');
                    await engine.execute(s, job.kind);
                }
                catch (e) {
                    s.error = e instanceof Error ? e.message.slice(0, 300) : 'Auftrag fehlgeschlagen';
                    await store.event(s, 'blocked', 'Auftrag fehlgeschlagen. Details prüfen.');
                    throw e;
                }
            })();
            await queue.finish(job.id, 'done');
        }
        catch {
            await queue.finish(job.id, 'failed');
        }
        finally {
            clearInterval(timer);
        }
    }
    catch {
        console.error('Queue-Verbindung fehlgeschlagen');
        await sleep(3000);
    }
}
clearInterval(healthTimer);
await guard.query('DELETE FROM worker_status WHERE id=1');
await guard.query('SELECT pg_advisory_unlock(846214)');
guard.release();
await pool.end();
