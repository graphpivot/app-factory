export type Mode = 'create' | 'modify' | 'test';
export type ProjectStatus = 'draft' | 'imported';
export interface Project {
    id: string;
    ownerId: string;
    name: string;
    mode: Mode;
    status: ProjectStatus;
    requirements: string;
    originalHash: string | null;
    createdAt: string;
    updatedAt: string;
}
export interface ProjectInput {
    name: string;
    mode: Mode;
    requirements: string;
    html?: string;
}
export class DomainError extends Error {
    readonly status: number;
    constructor(message: string, status = 400) {
        super(message);
        this.status = status;
    }
}
export function validateInput(value: unknown): ProjectInput {
    if (!value || typeof value !== 'object')
        throw new DomainError('Ungültige Projektdaten.');
    const v = value as Record<string, unknown>;
    if (typeof v.name !== 'string' || !v.name.trim() || v.name.trim().length > 100 || /[\x00-\x1f]/.test(v.name))
        throw new DomainError('Projektname: 1–100 Zeichen.');
    if (v.mode !== 'create' && v.mode !== 'modify' && v.mode !== 'test')
        throw new DomainError('Ungültiger Einstieg.');
    const requirements = validateRequirements(v.requirements);
    if (v.mode !== 'create' && (typeof v.html !== 'string' || !v.html.trim()))
        throw new DomainError('Bitte eine HTML-Datei auswählen.');
    if (v.mode === 'create' && v.html !== undefined)
        throw new DomainError('Import bitte über Weiterentwickeln oder Testen.');
    if (typeof v.html === 'string') {
        if (v.html.length > 2796204)
            throw new DomainError('HTML-Datei maximal 2 MiB.', 413);
        const bytes = Buffer.from(v.html, 'base64');
        if (!bytes.length || bytes.toString('base64') !== v.html)
            throw new DomainError('Ungültige Dateikodierung.');
        if (bytes.length > 2097152)
            throw new DomainError('HTML-Datei maximal 2 MiB.', 413);
    }
    return { name: v.name.trim(), mode: v.mode, requirements, html: typeof v.html === 'string' ? v.html : undefined };
}
export function validateRequirements(value: unknown): string {
    if (typeof value !== 'string' || value.length > 30000)
        throw new DomainError('Anforderungen dürfen maximal 30.000 Zeichen enthalten.');
    return value;
}
export function assertId(value: string): void {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))
        throw new DomainError('Projekt nicht gefunden.', 404);
}
