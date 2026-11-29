import type { Pool } from 'pg';
import { access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
interface Check {
    name: string;
    state: 'ok' | 'configured' | 'missing' | 'unknown' | 'error';
    detail: string;
}
export class SystemDiagnostics {
    private readonly pool: Pool;
    private readonly root: string;
    constructor(pool: Pool, root: string) { this.pool = pool; this.root = root; }
    private async probe(name: string, fn: () => Promise<unknown>): Promise<Check> {
        try {
            await fn();
            return { name, state: 'ok', detail: 'Prüfung erfolgreich' };
        }
        catch {
            return { name, state: 'error', detail: 'Prüfung fehlgeschlagen' };
        }
    }
    async inspect(): Promise<Check[]> {
        const results: Check[] = await Promise.all([
            this.probe('PostgreSQL', () => this.pool.query('SELECT id FROM projects LIMIT 1')),
            this.probe('Projekt-Volume', () => access(this.root, constants.R_OK | constants.W_OK)),
            this.probe('Git', () => promisify(execFile)('git', ['--version'], { timeout: 3000 })),
        ]);
        try {
            const worker = (await this.pool.query<{
                fresh: boolean;
                capabilities: {
                    aiConfigured: boolean;
                    runnerConfigured: boolean;
                };
            }>("SELECT heartbeat>now()-interval '45 seconds' AS fresh,capabilities FROM worker_status WHERE id=1")).rows[0];
            results.push({ name: 'Worker', state: worker?.fresh ? 'ok' : 'error', detail: worker?.fresh ? 'Aktueller Heartbeat' : 'Kein aktueller Heartbeat' });
            for (const [name, configured] of [['KI-Provider', worker?.capabilities.aiConfigured], ['Browser-Runner', worker?.capabilities.runnerConfigured]] as const)
                results.push({ name, state: configured ? 'configured' : worker?.fresh ? 'missing' : 'unknown', detail: configured ? 'Konfiguration vorhanden – Live-Test erforderlich' : 'Nicht bestätigt' });
        }
        catch {
            results.push({ name: 'Worker', state: 'error', detail: 'Status nicht lesbar' });
        }
        results.push({ name: 'Preview', state: process.env.PREVIEW_ORIGIN ? 'configured' : 'missing', detail: 'HTTPS und Browser-Verhalten in Staging prüfen' }, { name: 'Backups / Restore', state: 'unknown', detail: 'Praktische Wiederherstellungsprobe erforderlich' });
        return results;
    }
}
