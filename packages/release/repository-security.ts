import { GitService } from '../workspace/git.ts';
import type { RemoteConfig } from './remote.ts';
export interface RepositoryApproval extends RemoteConfig {
    includeOriginal?: boolean;
}
export class RepositorySecurity {
    private readonly git: GitService;
    constructor(git = new GitService()) { this.git = git; }
    approval(project: string, target: RemoteConfig, raw = process.env.REMOTE_REPOSITORIES || '{}'): RepositoryApproval {
        const approved: unknown = JSON.parse(raw);
        if (!approved || typeof approved !== 'object' || !Object.hasOwn(approved, project))
            throw Error('Zielrepository nicht serverseitig für dieses Projekt freigegeben.');
        const entries = (approved as Record<string, unknown>)[project];
        if (!Array.isArray(entries))
            throw Error('Repository-Freigabeliste ungültig.');
        const match = entries.find((e: RepositoryApproval | null) => e && e.provider === target.provider && e.repo === target.repo && e.base === target.base);
        if (!match)
            throw Error('Zielrepository oder Zielbranch nicht freigegeben.');
        return { ...target, includeOriginal: match.includeOriginal === true };
    }
    assertPrivate(provider: RemoteConfig['provider'], metadata: unknown): void {
        const info = metadata as {
            private?: boolean;
            visibility?: string;
        } | null;
        if (!info || (provider === 'github' ? info.private !== true || info.visibility !== 'private' : info.visibility !== 'private'))
            throw Error('Nur private Zielrepositories sind zulässig.');
    }
    assertPath(path: string, includeOriginal: boolean): void {
        const allowed = /^(AGENTS\.md|project\.json|\.gitattributes|(?:knowledge|concepts|planning|src|tests|reports|dist|releases|original)\/[A-Za-z0-9_.\/-]+)$/;
        if (!allowed.test(path) || path.split('/').some(p => p === '..' || p === '.git' || /^\.env(?:\.|$)/i.test(p)) || /\.(pem|key|p12|pfx|kdbx)$/i.test(path))
            throw Error('Nicht freigegebener Pfad in Git-Historie: ' + path);
        if (path.startsWith('original/') && !path.endsWith('/.gitkeep') && !includeOriginal)
            throw Error('Originaldateien in Git-Historie: gesonderte Freigabe includeOriginal erforderlich.');
    }
    assertContent(content: string): void {
        const patterns = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\b(?:ghp_|gho_|ghu_|ghs_|github_pat_|glpat-|sk-proj-|sk-ant-)[A-Za-z0-9_-]{12,}/, /\bAKIA[A-Z0-9]{16}\b/, /(?:password|api[_-]?key|access[_-]?token|client[_-]?secret)\s*[=:]\s*["'][^"'\n]{12,}["']/i];
        if (patterns.some(p => p.test(content)) || content.includes('\u0000') || content.includes('\uFFFD'))
            throw Error('Mögliche Secrets oder nicht prüfbare Binärdaten in Git-Historie. Veröffentlichung gesperrt.');
    }
    async scanHistory(dir: string, commit: string, includeOriginal: boolean): Promise<void> {
        const commits = (await this.git.command(dir, ['rev-list', '--max-count=201', commit])).trim().split('\n');
        if (commits.length > 200)
            throw Error('Git-Historie über Prüflimit. Manuelle Bereinigung erforderlich.');
        const checked = new Set<string>();
        let total = 0;
        for (const revision of commits) {
            const entries = (await this.git.command(dir, ['ls-tree', '-r', '-z', revision])).split('\0').filter(Boolean);
            for (const entry of entries) {
                const m = /^(100644|100755) blob ([a-f0-9]+)\t(.+)$/.exec(entry);
                if (!m)
                    throw Error('Nicht unterstützter Git-Dateityp.');
                const [, , hash, path] = m;
                this.assertPath(path, includeOriginal);
                if (checked.has(hash))
                    continue;
                checked.add(hash);
                const size = Number((await this.git.command(dir, ['cat-file', '-s', hash])).trim());
                total += size;
                if (size > 1024 * 1024 || total > 30 * 1024 * 1024 || checked.size > 2000)
                    throw Error('Git-Historie über Prüflimit.');
                this.assertContent(await this.git.command(dir, ['cat-file', 'blob', hash]));
            }
        }
    }
}
