import pg from 'pg';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(846213)');
    await client.query(`CREATE TABLE IF NOT EXISTS projects (
 id uuid PRIMARY KEY, owner_id text NOT NULL, name text NOT NULL,
 mode text NOT NULL CHECK (mode IN ('create','modify','test')),
 status text NOT NULL CHECK (status IN ('draft','imported')),
 requirements text NOT NULL, original_hash text,
 created_at timestamptz NOT NULL, updated_at timestamptz NOT NULL
 ); CREATE INDEX IF NOT EXISTS projects_owner_idx ON projects(owner_id,updated_at DESC);`);
    await client.query(`CREATE TABLE IF NOT EXISTS factory_jobs (
      id bigserial PRIMARY KEY, project_id uuid NOT NULL REFERENCES projects(id), run_id uuid NOT NULL,
      kind text NOT NULL, status text NOT NULL DEFAULT 'queued', heartbeat timestamptz DEFAULT now());
      CREATE UNIQUE INDEX IF NOT EXISTS factory_active_job ON factory_jobs(project_id) WHERE status IN ('queued','running');`);
    await client.query('CREATE UNIQUE INDEX IF NOT EXISTS factory_unique_intent ON factory_jobs(run_id,kind)');
    await client.query('CREATE TABLE IF NOT EXISTS revoked_sessions (token_hash text PRIMARY KEY, expires_at timestamptz NOT NULL)');
    await client.query('CREATE TABLE IF NOT EXISTS worker_status (id integer PRIMARY KEY, heartbeat timestamptz NOT NULL, capabilities jsonb NOT NULL)');
    await client.query('COMMIT');
    console.log('Schema ready');
}
catch (e) {
    await client.query('ROLLBACK');
    throw e;
}
finally {
    client.release();
    await pool.end();
}
