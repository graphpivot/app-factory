import { useState } from 'react';
import type { RunState, Knowledge } from '../../../packages/factory/contracts.ts';
import { FactoryApi } from './FactoryApi.ts';
export function TestDetails({ run, api }: {
    run: RunState;
    api: FactoryApi;
}) {
    const plan = run.plan, report = run.report;
    if (!plan && !report && !run.functionalPlan)
        return null;
    const prefix = run.mode === 'test' ? 'baseline' : run.cycle ? `cycle-${run.cycle}` : 'approved';
    return <details className="panel"><summary>Testcenter · Testfälle, Daten und Nachweise</summary>{report && <><p>{report.results.filter(r => r.status === 'passed').length} von {report.results.length} Browserprüfungen bestanden.</p><p>{Object.entries(report.browsers).map(([b, v]) => b + ' ' + v).join(' · ')}</p><a href={api.file(run.id, prefix + '-report.json')} download>Testbericht herunterladen</a><div className="testlist">{report.results.map((r, i) => <details key={i}><summary>{r.status === 'passed' ? '✓' : '✕'} {r.browser} · {r.id}</summary><p>{r.failureKind ? r.failureKind + ': ' : ''}{r.error ?? 'Bestanden'}</p>{r.status === 'failed' && <a href={api.screenshot(run.id, r.browser, r.id)} target="_blank" rel="noreferrer">Fehler-Screenshot (falls vorhanden)</a>}</details>)}</div></>}{run.functionalPlan && <><h3>Fachliche Testplanung</h3><p>{run.functionalPlan.cases.length} fachliche Fälle · technische Umsetzung {plan?'vorhanden':'ausstehend'}</p><a href={api.file(run.id,`functional-revision-${run.revision}.json`)} download>Fachliche Testfälle herunterladen</a></>}{plan && <><h3>Technische Tests (erst nach Zuordnung)</h3>{plan.cases.map(c => <details key={c.id}><summary>{c.id} · {c.title}</summary><pre>{JSON.stringify(c.steps, null, 2)}</pre></details>)}<h3>Testdaten</h3>{plan.datasets.map(d => <p key={d.id}><a href={api.file(run.id, prefix + '-fixture-' + d.id + '.json')} download>{d.id}.json</a> · Seed {d.seed}</p>)}<a href={api.file(run.id, prefix === 'approved' ? 'approved-test-plan.json' : prefix + '-plan.json')} download>Testplan herunterladen</a></>}{run.baseline && <p><a href={api.file(run.id, 'baseline-report.json')} download>Originalzustand / Baseline</a></p>}</details>;
}
export function KnowledgeDetails({ run, api }: {
    run: RunState;
    api: FactoryApi;
}) {
    const [doc, setDoc] = useState<Knowledge>();
    const [error, setError] = useState('');
    return <details className="panel" onToggle={e => {
            if (e.currentTarget.open && !doc)
                void api.knowledge(run.id).then(setDoc).catch(e => setError(e.message));
        }}><summary>Projektwissen · Funktionsweise und Spezifikation</summary>{error && !doc && <p>{error}</p>}{doc && Object.entries(doc).map(([k, v]) => <details key={k}><summary>{k}</summary><pre>{v}</pre></details>)}{doc && <a href={api.file(run.id, 'knowledge.json')} download>Wissensbasis herunterladen</a>}</details>;
}
export function RemotePanel({ run, api }: {
    run: RunState;
    api: FactoryApi;
}) {
    const [provider, setProvider] = useState('github'), [repo, setRepo] = useState(''), [base, setBase] = useState('main'), [result, setResult] = useState(''), [incoming, setIncoming] = useState(''), [url, setUrl] = useState(''), [busy, setBusy] = useState(false);
    async function act(action: string) {
        if (!confirm(`Repository ${repo}: ${action} wirklich ausführen?`))
            return;
        setBusy(true);
        setResult('');
        setUrl('');
        try {
            const confirmHistory = action === 'pull' ? false : confirm('Gesamte Git-Historie einschließlich Quellcode, Dokumentation und Testnachweisen an dieses private Repository übertragen? Vertrauliche Daten zuvor ausschließen.');
            if (action !== 'pull' && !confirmHistory)
                return;
            const r = await api.remote(run.id, { provider, repo, base, action, confirmHistory });
            setResult(r.message ?? `Commit ${r.commit ?? ''} übertragen.`);
            setUrl(r.url ?? '');
            setIncoming(r.runId ?? '');
        }
        catch (e) {
            setResult(e instanceof Error ? e.message : 'Fehler');
        }
        finally {
            setBusy(false);
        }
    }
    return <details className="panel"><summary>Repository · GitHub / GitLab</summary><div className="stack"><label>Plattform<select value={provider} onChange={e => setProvider(e.target.value)}><option value="github">GitHub</option><option value="gitlab">GitLab</option></select></label><label>Repository (Organisation/Name)<input value={repo} onChange={e => setRepo(e.target.value)} placeholder="organisation/projekt"/></label><label>Zielbranch<input value={base} onChange={e => setBase(e.target.value)}/></label><p>Tokens und die projektbezogene Ziel-Freigabeliste werden in Dokploy konfiguriert. Nur private Repositories. Requests werden nicht automatisch gemergt. Bei Push werden Projektcode, Originaldatei und Nachweise übertragen. Verwende nur private Ziel-Repositories ohne vertrauliche Produktivdaten. Externe Änderungen werden separat gesichert.</p><div className="actions"><button disabled={busy || !repo} onClick={() => void act('pull')}>Remote abrufen und testen</button>{run.status === 'released' && <><button disabled={busy || !repo} onClick={() => void act('bootstrap')}>Leeres Repository mit Basiscommit initialisieren</button><button disabled={busy || !repo} onClick={() => void act('push')}>Branch pushen</button><button className="primary" disabled={busy || !repo} onClick={() => void act('request')}>{provider === 'github' ? 'Pull Request' : 'Merge Request'} erstellen</button></>}</div>{result && <p role="status">{result}</p>}{url && <a href={url} target="_blank" rel="noreferrer">Request öffnen ↗</a>}{result.includes('separat gesichert') && <a href={api.file(incoming || run.id, 'incoming.html')} download>Abgerufene HTML-Datei</a>}{incoming && <a href={api.file(incoming, 'incoming-inventory.json')} download>Geänderte Dateien (Remote)</a>}{incoming && <a href={api.file(incoming, 'incoming-diff.patch')} download>Quellcode-Diff (falls verfügbar)</a>}</div></details>;
}
