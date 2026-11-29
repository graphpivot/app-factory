import { randomUUID } from 'node:crypto';
import { assertId, DomainError, validateInput, validateRequirements } from '../domain/project.ts';
import type { Project } from '../domain/project.ts';
import type { ProjectRepository } from '../database/repository.ts';
import { WorkspaceService } from '../workspace/workspace.ts';
/** Coordinates project metadata and the versioned workspace. No HTTP concerns. */
export class ProjectService {
    private readonly repository: ProjectRepository;
    private readonly workspace: WorkspaceService;
    constructor(repository: ProjectRepository, workspace: WorkspaceService) {
        this.repository = repository;
        this.workspace = workspace;
    }
    list(owner: string): Promise<Project[]> {
        return this.repository.list(owner);
    }
    async get(owner: string, id: string): Promise<Project> {
        assertId(id);
        const project = await this.repository.find(owner, id);
        if (!project)
            throw new DomainError('Projekt nicht gefunden.', 404);
        return project;
    }
    async create(owner: string, raw: unknown): Promise<Project> {
        const input = validateInput(raw);
        const id = randomUUID();
        const hash = await this.workspace.create(id, input);
        const now = new Date().toISOString();
        const project: Project = {
            id, ownerId: owner, name: input.name, mode: input.mode,
            status: input.mode === 'create' ? 'draft' : 'imported',
            requirements: input.requirements, originalHash: hash,
            createdAt: now, updatedAt: now,
        };
        // Keep the workspace if the DB outcome is uncertain; never silently delete data.
        await this.repository.insert(project);
        return project;
    }
    async update(owner: string, id: string, raw: unknown, guard?: () => Promise<void>): Promise<Project> {
        const text = validateRequirements(raw);
        await this.get(owner, id);
        return this.repository.withProjectLock(id, async () => {
            await guard?.();
            await this.workspace.updateRequirements(id, text);
            await this.repository.updateRequirements(owner, id, text);
            return this.get(owner, id);
        });
    }
    async original(owner: string, id: string): Promise<Buffer> {
        const project = await this.get(owner, id);
        return this.workspace.original(id, project.originalHash);
    }
    async details(owner: string, id: string) {
        await this.get(owner, id);
        return this.repository.withProjectLock(id, async () => {
            const project = await this.get(owner, id);
            const knowledge = await this.workspace.knowledge(id);
            // The file is authoritative for the editable text; DB is a metadata cache.
            const requirements = knowledge.REQUIREMENTS.replace(/\n$/, '');
            return { ...project, requirements, head: await this.workspace.head(id), knowledge };
        });
    }
}
