import type { Project, ProjectInput } from '../../../packages/domain/project.ts';
export type Detail = Project & {
    head: string;
    knowledge: Record<string, string>;
};
export class ApiClient {
    private async request<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
        const res = await fetch('/api' + path, { method, headers: data === undefined ? undefined : { 'Content-Type': 'application/json' }, body: data === undefined ? undefined : JSON.stringify(data), credentials: 'same-origin' });
        const body = await res.json();
        if (!res.ok)
            throw new Error(body.error ?? 'Anfrage fehlgeschlagen.');
        return body as T;
    }
    session() {
        return this.request<{
            username: string;
        }>('/session');
    }
    login(username: string, password: string) {
        return this.request<{
            username: string;
        }>('/login', 'POST', { username, password });
    }
    logout() {
        return this.request('/logout', 'POST');
    }
    projects() {
        return this.request<Project[]>('/projects');
    }
    create(input: ProjectInput) {
        return this.request<Project>('/projects', 'POST', input);
    }
    details(id: string) {
        return this.request<Detail>('/projects/' + id);
    }
    save(id: string, requirements: string) {
        return this.request<Project>('/projects/' + id + '/requirements', 'PUT', { requirements });
    }
}
