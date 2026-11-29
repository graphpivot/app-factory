// A recent database heartbeat is a readiness signal, not a live KI/browser test.
import pg from 'pg';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 2500, query_timeout: 2500 });
try {
    const result = await pool.query("SELECT heartbeat > now() - interval '45 seconds' AS fresh FROM worker_status WHERE id=1");
    if (result.rows[0]?.fresh !== true) process.exitCode = 1;
} catch {
    process.exitCode = 1;
} finally {
    await pool.end();
}
