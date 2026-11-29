import type { Project } from '../domain/project.ts';
export interface ProjectRepository {
    list(owner: string): Promise<Project[]>;
    find(owner: string, id: string): Promise<Project | null>;
    insert(project: Project): Promise<void>;
    updateRequirements(owner: string, id: string, text: string): Promise<void>;
    withProjectLock<T>(id: string, work: () => Promise<T>): Promise<T>;
}
