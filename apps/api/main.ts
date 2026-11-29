import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import pg from 'pg';
import { access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { resolve } from 'node:path';
import { FactoryRoutes } from './factory-routes.ts';
import { RunStore } from '../../packages/factory/store.ts';
import { JobQueue } from '../../packages/factory/queue.ts';
import { Config } from './config.ts';
import { ApiRoutes } from './routes.ts';
import { ProjectService } from '../../packages/projects/service.ts';
import { WorkspaceService } from '../../packages/workspace/workspace.ts';
import { PostgresProjectRepository } from '../../packages/database/postgres.ts';
import { assertSeparatePreview } from '../../packages/security/preview-origin.ts';
import { SystemDiagnostics } from '../../packages/system/diagnostics.ts';
import { DomainError } from '../../packages/domain/project.ts';
const config = new Config();
const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10, connectionTimeoutMillis: 5000 });
const app = Fastify({ logger: { redact: ['req.headers.cookie', 'req.headers.authorization'] }, bodyLimit: 12 * 1024 * 1024, trustProxy: process.env.TRUSTED_PROXY_CIDRS?.split(',').map(s => s.trim()).filter(Boolean) || false });
const previewSource = process.env.PREVIEW_ORIGIN ? new URL(process.env.PREVIEW_ORIGIN).origin : "'none'";
if (previewSource !== "'none'" && (previewSource === config.origin || !previewSource.startsWith('https://') || !process.env.PREVIEW_SECRET || process.env.PREVIEW_SECRET.length < 32))
    throw Error('Preview benötigt separate HTTPS-Site und PREVIEW_SECRET (mindestens 32 Zeichen).');
if (process.env.PREVIEW_ORIGIN)
    assertSeparatePreview(config.origin, process.env.PREVIEW_ORIGIN);
app.addHook('onRequest', async (_req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff').header('Referrer-Policy', 'no-referrer').header('X-Frame-Options', 'DENY').header('Content-Security-Policy', `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-src ${previewSource}; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`);
});
app.setErrorHandler((error, req, reply) => {
    const candidate = error as {
        statusCode?: number;
        name?: string;
    };
    const status = error instanceof DomainError ? error.status : typeof candidate.statusCode === 'number' && candidate.statusCode >= 400 && candidate.statusCode < 500 ? candidate.statusCode : 500;
    if (status === 500)
        req.log.error({ errorType: candidate.name }, 'Request failed');
    reply.code(status).send({ error: status === 500 ? 'Interner Fehler. Projektstand prüfen.' : error instanceof DomainError ? error.message : 'Ungültige Anfrage.' });
});
app.get('/health/live', async () => ({ ok: true }));
app.get('/health/ready', async (_req, reply) => {
    try {
        await pool.query('SELECT id FROM projects LIMIT 1');
        await pool.query('SELECT id FROM factory_jobs LIMIT 1');
        await access(config.dataDir, constants.R_OK | constants.W_OK);
        return { ok: true };
    }
    catch {
        return reply.code(503).send({ ok: false });
    }
});
const repository = new PostgresProjectRepository(pool), workspace = new WorkspaceService(config.dataDir), projects = new ProjectService(repository, workspace);
const queue = new JobQueue(pool);
const apiRoutes = new ApiRoutes(config, projects, queue, pool);
apiRoutes.register(app);
app.get('/api/system', async (req) => { apiRoutes.user(req); return new SystemDiagnostics(pool, config.dataDir).inspect(); });
new FactoryRoutes(projects, workspace, repository, new RunStore(config.dataDir), queue, req => apiRoutes.user(req)).register(app);
await app.register(fastifyStatic, { root: resolve('dist/web') });
app.addHook('onClose', async () => {
    await pool.end();
});
for (const signal of ['SIGINT', 'SIGTERM'] as const)
    process.once(signal, () => {
        void app.close().catch(() => {
            process.exitCode = 1;
        });
    });
await app.listen({ host: '0.0.0.0', port: config.port });
