import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execute = promisify(execFile);
export class GitService {
    async initialize(directory: string): Promise<string> {
        await this.run(directory, ['init', '--initial-branch=main', '--template=']);
        await this.run(directory, ['add', '--', '.']);
        await this.run(directory, ['commit', '--no-gpg-sign', '-m', 'Initialize project workspace']);
        return (await this.run(directory, ['rev-parse', 'HEAD'])).trim();
    }
    async head(directory: string): Promise<string> {
        return (await this.run(directory, ['rev-parse', 'HEAD'])).trim();
    }
    async checkpoint(directory: string, message: string): Promise<string> {
        await this.run(directory, ['add', '--', '.']);
        await this.run(directory, ['commit', '--allow-empty', '--no-gpg-sign', '-m', message]);
        return this.head(directory);
    }
    async command(cwd: string, args: string[]): Promise<string> { return this.run(cwd, args); }
    private async run(cwd: string, args: string[]): Promise<string> {
        const env = { PATH: process.env.PATH ?? '/usr/bin:/bin', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0', GIT_AUTHOR_NAME: 'App Factory', GIT_AUTHOR_EMAIL: 'factory@localhost', GIT_COMMITTER_NAME: 'App Factory', GIT_COMMITTER_EMAIL: 'factory@localhost' };
        const { stdout } = await execute('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'protocol.file.allow=never', ...args], { cwd, env, timeout: 15000, maxBuffer: 1024 * 1024 });
        return stdout;
    }
}
