import type { BrowserRunner, TestPlan, TestReport } from '../factory/contracts.ts';
export class RemoteBrowserRunner implements BrowserRunner {
    async test(html: string, plan: TestPlan, datasets: Record<string, string>): Promise<TestReport> {
        const url = process.env.RUNNER_URL, token = process.env.RUNNER_TOKEN;
        if (!url || !token || new URL(url).protocol !== 'https:')
            throw new Error('Separaten HTTPS-Runner konfigurieren (RUNNER_URL/RUNNER_TOKEN). Kein unsicherer Fallback.');
        const res = await fetch(url.replace(/\/$/, '') + '/jobs', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ html, plan, datasets }), signal: AbortSignal.timeout(600000), redirect: 'error' });
        if (!res.ok)
            throw new Error('Runner HTTP ' + res.status);
        const body = await res.json() as TestReport;
        if (!Array.isArray(body.results) || !body.browsers || typeof body.artifactHash !== 'string')
            throw new Error('Runner-Bericht ungültig.');
        return body;
    }
}
