import type { Pool } from 'pg';
import type { Project } from '../domain/project.ts';
import type { ProjectRepository } from './repository.ts';
const fields = 'id, owner_id AS "ownerId", name, mode, status, requirements, original_hash AS "originalHash", created_at AS "createdAt", updated_at AS "updatedAt"';
export class PostgresProjectRepository implements ProjectRepository {
    private readonly pool: Pool;
    constructor(pool: Pool) {
        this.pool = pool;
    }
    async list(owner: string): Promise<Project[]> {
        return (await this.pool.query<Project>(`SELECT ${fields} FROM projects WHERE owner_id=$1 ORDER BY updated_at DESC`, [owner])).rows;
    }
    async find(owner: string, id: string): Promise<Project | null> {
        return (await this.pool.query<Project>(`SELECT ${fields} FROM projects WHERE owner_id=$1 AND id=$2`, [owner, id])).rows[0] ?? null;
    }
    async insert(p: Project): Promise<void> {
        await this.pool.query('INSERT INTO projects (id,owner_id,name,mode,status,requirements,original_hash,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [p.id, p.ownerId, p.name, p.mode, p.status, p.requirements, p.originalHash, p.createdAt, p.updatedAt]);
    }
    async updateRequirements(owner: string, id: string, text: string): Promise<void> {
        await this.pool.query('UPDATE projects SET requirements=$3,updated_at=now() WHERE owner_id=$1 AND id=$2', [owner, id, text]);
    }
    async withProjectLock<T>(id: string, work: () => Promise<T>): Promise<T> {
        const client = await this.pool.connect();
        try {
            await client.query('SELECT pg_advisory_lock(hashtextextended($1,0))', [id]);
            return await work();
        }
        finally {
            try {
                await client.query('SELECT pg_advisory_unlock(hashtextextended($1,0))', [id]);
            }
            finally {
                client.release();
            }
        }
    }
}
