import type { Pool } from 'pg';
export interface Job {
    id: string;
    project_id: string;
    run_id: string;
    kind: string;
}
export class JobQueue {
    private readonly pool: Pool;
    constructor(pool: Pool) { this.pool = pool; }
    async enqueue(project: string, run: string, kind: string): Promise<void> { await this.pool.query('INSERT INTO factory_jobs(project_id,run_id,kind) VALUES($1,$2,$3) ON CONFLICT(run_id,kind) DO NOTHING', [project, run, kind]); }
    async hasIntent(run: string, kind: string): Promise<boolean> { return (await this.pool.query('SELECT 1 FROM factory_jobs WHERE run_id=$1 AND kind=$2', [run, kind])).rowCount !== 0; }
    async claim(): Promise<Job | undefined> { return (await this.pool.query<Job>(`UPDATE factory_jobs SET status='running',heartbeat=now() WHERE id=(SELECT id FROM factory_jobs WHERE status='queued' ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING id,project_id,run_id,kind`)).rows[0]; }
    async heartbeat(id: string) { await this.pool.query('UPDATE factory_jobs SET heartbeat=now() WHERE id=$1 AND status=\'running\'', [id]); }
    async finish(id: string, status: 'done' | 'failed') { await this.pool.query("UPDATE factory_jobs SET status=$2 WHERE id=$1 AND status='running'", [id, status]); }
    async active(project: string): Promise<boolean> { return (await this.pool.query('SELECT 1 FROM factory_jobs WHERE project_id=$1 AND status IN (\'queued\',\'running\')', [project])).rowCount !== 0; }
}
