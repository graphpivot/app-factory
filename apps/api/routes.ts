import { createHash } from 'node:crypto';
import type { Pool } from 'pg';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { SessionService, AdminCredentials, LoginLimiter, cookieValue } from '../../packages/security/session.ts';
import { DomainError } from '../../packages/domain/project.ts';
import { ProjectService } from '../../packages/projects/service.ts';
import type { JobQueue } from '../../packages/factory/queue.ts';
import { Config } from './config.ts';
export class ApiRoutes {
    private readonly config: Config;
    private readonly projects: ProjectService;
    private readonly sessions: SessionService;
    private readonly credentials: AdminCredentials;
    private readonly queue?: JobQueue;
    private readonly limiter = new LoginLimiter();
    private readonly accountLimiter = new LoginLimiter(25);
    private readonly pool?: Pool;
    constructor(config: Config, projects: ProjectService, queue?: JobQueue, pool?: Pool) {
        this.pool = pool;
        this.config = config;
        this.projects = projects;
        this.queue = queue;
        this.sessions = new SessionService(config.secret);
        this.credentials = new AdminCredentials(config.username, config.password);
    }
    private cookie(value: string, age: number): string {
        return `factory_session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${this.config.secure ? '; Secure' : ''}`;
    }
    user(req: FastifyRequest): string {
        const user = this.sessions.verify(cookieValue(req.headers.cookie, 'factory_session'));
        if (user !== 'admin')
            throw new DomainError('Bitte anmelden.', 401);
        return user;
    }
    register(app: FastifyInstance): void {
        app.addHook('onRequest', async (req, reply) => {
            if (req.url.startsWith('/api/')) {
                reply.header('Cache-Control', 'no-store');
                const token = cookieValue(req.headers.cookie, 'factory_session');
                if (this.pool && token && this.sessions.verify(token) && req.url !== '/api/login' && req.url !== '/api/logout') {
                    const hash = createHash('sha256').update(token).digest('hex');
                    if ((await this.pool.query('SELECT 1 FROM revoked_sessions WHERE token_hash=$1 AND expires_at>now()', [hash])).rowCount)
                        throw new DomainError('Sitzung widerrufen.', 401);
                }
                if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin !== this.config.origin)
                    throw new DomainError('Nicht erlaubter Ursprung.', 403);
            }
        });
        app.post<{
            Body: {
                username?: unknown;
                password?: unknown;
            };
        }>('/api/login', async (req, reply) => {
            if (!this.limiter.allow(req.ip) || !this.accountLimiter.allow('admin'))
                throw new DomainError('Zu viele Anmeldeversuche. Bitte später erneut versuchen.', 429);
            if (!this.credentials.verify(req.body?.username, req.body?.password))
                throw new DomainError('Anmeldedaten ungültig.', 401);
            return reply.header('Set-Cookie', this.cookie(this.sessions.issue('admin'), 28800)).send({ username: this.config.username });
        });
        app.post('/api/logout', async (req, reply) => {
            const token = cookieValue(req.headers.cookie, 'factory_session');
            if (this.pool && token && this.sessions.verify(token)) {
                await this.pool.query('DELETE FROM revoked_sessions WHERE expires_at<=now()');
                await this.pool.query("INSERT INTO revoked_sessions(token_hash,expires_at) VALUES($1,now()+interval '8 hours') ON CONFLICT DO NOTHING", [createHash('sha256').update(token).digest('hex')]);
            }
            return reply.header('Set-Cookie', this.cookie('', 0)).send({ ok: true });
        });
        app.get('/api/session', async (req) => {
            this.user(req);
            return { username: this.config.username };
        });
        app.get('/api/projects', async (req) => this.projects.list(this.user(req)));
        app.post('/api/projects', async (req, reply) => reply.code(201).send(await this.projects.create(this.user(req), req.body)));
        app.get<{
            Params: {
                id: string;
            };
        }>('/api/projects/:id', async (req) => this.projects.details(this.user(req), req.params.id));
        app.put<{
            Params: {
                id: string;
            };
            Body: {
                requirements?: unknown;
            };
        }>('/api/projects/:id/requirements', async (req) => this.projects.update(this.user(req), req.params.id, req.body?.requirements, async () => {
            if (await this.queue?.active(req.params.id))
                throw new DomainError('Entwicklung läuft.', 409);
        }));
        app.get<{
            Params: {
                id: string;
            };
        }>('/api/projects/:id/original', async (req, reply) => reply.header('Content-Disposition', 'attachment; filename="original.html"').header('Content-Type', 'application/octet-stream').send(await this.projects.original(this.user(req), req.params.id)));
    }
}
