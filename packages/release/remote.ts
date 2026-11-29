import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { RepositorySecurity } from './repository-security.ts';
import { randomUUID } from 'node:crypto';
const exec = promisify(execFile);
export interface RemoteConfig {
    provider: 'github' | 'gitlab';
    repo: string;
    base: string;
}
export function remoteConfig(v: unknown): RemoteConfig {
    const x = v as Partial<RemoteConfig>;
    if (!x || !['github', 'gitlab'].includes(x.provider ?? '') || typeof x.repo !== 'string' || !/^([A-Za-z0-9_-][A-Za-z0-9_.-]*\/)+[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(x.repo) || x.repo.includes('..') || x.repo.length > 200 || typeof x.base !== 'string' || !(/^[A-Za-z0-9][A-Za-z0-9_/-]{0,100}$/.test(x.base)) || x.base.includes('..') || x.base.endsWith('/') || x.base.includes('//'))
        throw new Error('Repository/Branch ungültig.');
    return x as RemoteConfig;
}
export class RemoteRepository {
    private readonly config: RemoteConfig;
    private readonly token: string;
    private readonly url: string;
    private readonly security = new RepositorySecurity();
    private readonly includeOriginal: boolean;
    constructor(config: RemoteConfig, project: string) {
        this.includeOriginal = this.security.approval(project, config).includeOriginal === true;
        this.config = remoteConfig(config);
        this.token = (config.provider === 'github' ? process.env.GITHUB_TOKEN : process.env.GITLAB_TOKEN) ?? '';
        if (!this.token)
            throw new Error('Repository-Token serverseitig konfigurieren.');
        this.url = `https://${config.provider}.com/${config.repo}.git`;
    }
    private async git(dir: string, args: string[], auth = false, trim = true): Promise<string> {
        const env: NodeJS.ProcessEnv = { PATH: process.env.PATH ?? '/usr/bin:/bin', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_AUTHOR_NAME: 'App Factory', GIT_AUTHOR_EMAIL: 'factory@localhost', GIT_COMMITTER_NAME: 'App Factory', GIT_COMMITTER_EMAIL: 'factory@localhost' };
        if (auth) {
            const user = this.config.provider === 'github' ? 'x-access-token' : 'oauth2';
            env.GIT_CONFIG_COUNT = '1';
            env.GIT_CONFIG_KEY_0 = 'http.extraHeader';
            env.GIT_CONFIG_VALUE_0 = 'Authorization: Basic ' + Buffer.from(user + ':' + this.token).toString('base64');
        }
        try {
            const output = (await exec('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'protocol.file.allow=never', '-c', 'http.followRedirects=false', ...args], { cwd: dir, env, timeout: 90000, maxBuffer: 5 * 1024 * 1024 })).stdout;
            return trim ? output.trim() : output;
        }
        catch {
            throw new Error('Git-Operation fehlgeschlagen. Repository, Berechtigungen und Branch prüfen.');
        }
    }
    private async assertPrivate(): Promise<void> {
        const endpoint = this.config.provider === 'github' ? `https://api.github.com/repos/${this.config.repo}` : `https://gitlab.com/api/v4/projects/${encodeURIComponent(this.config.repo)}`;
        const res = await fetch(endpoint, { headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(30000), redirect: 'error' });
        if (!res.ok)
            throw Error('Repository-Sichtbarkeit konnte nicht geprüft werden.');
        this.security.assertPrivate(this.config.provider, await res.json());
    }
    async fetch(dir: string): Promise<string> { await this.assertPrivate(); const ref = 'refs/factory/incoming/' + randomUUID(); await this.git(dir, ['fetch', '--no-tags', '--no-recurse-submodules', this.url, `refs/heads/${this.config.base}:${ref}`], true); return this.git(dir, ['rev-parse', ref]); }
    async inventory(dir: string, commit: string, local: string): Promise<{
        files: string;
        changes: string;
    }> {
        if (![commit, local].every(x => /^[0-9a-f]{40,64}$/.test(x)))
            throw Error('Commit ungültig');
        return { files: await this.git(dir, ['ls-tree', '-r', '--name-only', commit]), changes: await this.git(dir, ['diff', '--name-status', local, commit]) };
    }
    async diff(dir: string, commit: string, local: string): Promise<string> {
        if (![commit, local].every(x => /^[0-9a-f]{40,64}$/.test(x)))
            throw Error('Commit ungültig');
        return this.git(dir, ['diff', '--no-ext-diff', '--no-textconv', '--binary', local, commit], false, false);
    }
    async inspect(dir: string, commit: string): Promise<string> {
        if (!/^[0-9a-f]{40,64}$/.test(commit))
            throw new Error('Commit ungültig');
        return this.git(dir, ['show', commit + ':dist/app.html'], false, false);
    }
    async publish(dir: string, version: string, notes: string, request: boolean) {
        if (!/^\d+\.\d+\.\d+$/.test(version))
            throw new Error('Version ungültig');
        let commit = await this.git(dir, ['rev-parse', 'refs/tags/v' + version + '^{commit}']);
        const base = await this.fetch(dir);
        // Never silently overwrite an unrelated external repository. The release branch must contain the remote base.
        try {
            await this.git(dir, ['merge-base', '--is-ancestor', base, commit]);
        }
        catch {
            // A normal/squash merge can change ancestry; only accept a remote tree that exactly matches a previous local release.
            const tree = await this.git(dir, ['rev-parse', base + '^{tree}']);
            const tags = (await this.git(dir, ['tag', '--list', 'v*'])).split('\n').filter(Boolean);
            let match = false;
            for (const tag of tags) {
                if (await this.git(dir, ['rev-parse', 'refs/tags/' + tag + '^{tree}']) === tree) {
                    match = true;
                    break;
                }
            }
            if (!match)
                throw new Error('Remote enthält einen abweichenden Stand. Kein automatischer Push; Änderungen separat prüfen.');
            const approvedTree = await this.git(dir, ['rev-parse', commit + '^{tree}']);
            commit = await this.git(dir, ['commit-tree', approvedTree, '-p', base, '-p', commit, '-m', 'App Factory v' + version]);
        }
        const branch = 'factory/v' + version;
        const existing = (await this.git(dir, ['ls-remote', '--heads', this.url, 'refs/heads/' + branch], true)).split(/\s+/)[0];
        if (existing) {
            const ref = 'refs/factory/outgoing/' + randomUUID();
            await this.git(dir, ['fetch', '--no-tags', '--no-recurse-submodules', this.url, 'refs/heads/' + branch + ':' + ref], true);
            if (await this.git(dir, ['rev-parse', ref + '^{tree}']) !== await this.git(dir, ['rev-parse', commit + '^{tree}']))
                throw Error('Remote-Releasebranch enthält andere Änderungen. Kein Überschreiben.');
            await this.git(dir, ['merge-base', '--is-ancestor', base, ref]);
            commit = await this.git(dir, ['rev-parse', ref]);
        }
        await this.security.scanHistory(dir, commit, this.includeOriginal);
        await this.assertPrivate();
        await this.git(dir, ['push', this.url, `${commit}:refs/heads/${branch}`], true);
        if (!request)
            return { branch, commit };
        return { branch, commit, url: await this.request(branch, version, notes) };
    }
    async bootstrap(dir: string, version: string): Promise<void> {
        if (!/^\d+\.\d+\.\d+$/.test(version))
            throw new Error('Version ungültig');
        const refs = await this.git(dir, ['ls-remote', '--heads', this.url], true);
        if (refs)
            throw new Error('Initialisierung nur für leere Repositories.');
        const tag = await this.git(dir, ['rev-parse', 'refs/tags/v' + version + '^{commit}']);
        const roots = (await this.git(dir, ['rev-list', '--max-parents=0', tag])).split('\n');
        if (roots.length !== 1)
            throw Error('Projektbasis mehrdeutig.');
        await this.security.scanHistory(dir, roots[0], this.includeOriginal);
        await this.assertPrivate();
        await this.git(dir, ['push', this.url, `${roots[0]}:refs/heads/${this.config.base}`], true);
    }
    private async request(branch: string, version: string, notes: string): Promise<string> {
        const github = this.config.provider === 'github';
        const url = github ? `https://api.github.com/repos/${this.config.repo}/pulls` : `https://gitlab.com/api/v4/projects/${encodeURIComponent(this.config.repo)}/merge_requests`;
        const lookup = github ? url + '?state=open&head=' + encodeURIComponent(this.config.repo.split('/')[0] + ':' + branch) + '&base=' + encodeURIComponent(this.config.base) : url + '?state=opened&source_branch=' + encodeURIComponent(branch) + '&target_branch=' + encodeURIComponent(this.config.base);
        const check = await fetch(lookup, { headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(30000), redirect: 'error' });
        if (!check.ok)
            throw Error('Request-Status konnte nicht geprüft werden.');
        const existing = await check.json() as {
            html_url?: string;
            web_url?: string;
        }[];
        if (Array.isArray(existing) && existing.length) {
            const link = existing[0].html_url ?? existing[0].web_url;
            if (link && new URL(link).hostname === this.config.provider + '.com')
                return link;
        }
        const body = github ? { title: 'App Factory v' + version, head: branch, base: this.config.base, body: notes } : { title: 'App Factory v' + version, source_branch: branch, target_branch: this.config.base, description: notes };
        const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000), redirect: 'error' });
        if (!r.ok)
            throw new Error('Branch übertragen; PR/MR API HTTP ' + r.status + '. Vor erneutem Versuch Remote prüfen.');
        const data = await r.json() as {
            html_url?: string;
            web_url?: string;
        };
        const link = data.html_url ?? data.web_url;
        if (!link || new URL(link).hostname !== this.config.provider + '.com')
            throw new Error('Ungültige Request-URL');
        return link;
    }
}
