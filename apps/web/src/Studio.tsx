
    
  
import { useEffect, useMemo, useState } from 'react';
import type { Detail } from './api.ts';
import type { RunState } from '../../../packages/factory/contracts.ts';
import { FactoryApi } from './FactoryApi.ts';
import { TestPlanEditor } from './TestPlanEditor.tsx';
import { TestDetails, KnowledgeDetails, RemotePanel } from './FactoryDetails.tsx';
const terminal = new Set(['concept_ready', 'test_plan_ready', 'review', 'released', 'blocked', 'test_complete']);
const names: Record<string, string> = { queued: 'Auftrag in Warteschlange', concepting: 'Konzepte werden erstellt', concept_ready: 'Konzept auswählen', test_plan_ready: 'Testplan zur Freigabe', planning: 'Tests und Planung', implementing: 'Anwendung entsteht', testing: 'Browser-Tests laufen', documenting: 'Projektwissen wird aktualisiert', review: 'Bereit zur Abnahme', released: 'Version freigegeben', blocked: 'Bearbeitung gestoppt', test_complete: 'Testlauf abgeschlossen' };
export function Studio({ project, onBack, onSave, busy }: {
    project: Detail;
    onBack: () => void;
    onSave: (s: string) => void;
    busy: boolean;
}) {
    const api = useMemo(() => new FactoryApi(project.id), [project.id]);
    const [runs, setRuns] = useState<RunState[]>([]), [selected, setSelected] = useState(''), [text, setText] = useState(project.requirements), [cycles, setCycles] = useState(3), [error, setError] = useState(''), [working, setWorking] = useState(false), [preview, setPreview] = useState(''), [version, setVersion] = useState('1.0.0'), [notes, setNotes] = useState(''), [variant, setVariant] = useState<number>(), [requirements, setRequirements] = useState(''), [manualTestApproval, setManualTestApproval] = useState(true), [testDepth,setTestDepth]=useState('standard');
    const run = runs.find(r => r.id === selected) ?? runs[0];
    useEffect(() => { setRequirements(run?.request ?? ''); setVariant(undefined); }, [run?.id]);
    const active = runs.some(r => !terminal.has(r.status));
    useEffect(() => {
        const latest = runs.find(r => r.version)?.version;
        if (latest && run?.status === 'review') {
            const parts = latest.split('.').map(Number);
            setVersion(`${parts[0]}.${parts[1] + 1}.0`);
        }
    }, [run?.id, run?.status]);
    async function loadRuns() {
        const summaries = await api.runs();
        const target = summaries.find(r => r.id === selected) ?? summaries[0];
        if (!target)
            return summaries;
        const detail = await api.run(target.id);
        return summaries.map(r => r.id === detail.id ? detail : r);
    }
    async function refresh() { setRuns(await loadRuns()); }
    useEffect(() => {
        let mounted = true;
        const poll = () => loadRuns().then(r => {
            if (mounted)
                setRuns(r);
        }).catch(e => {
            if (mounted)
                setError(e.message);
        });
        void poll();
        const timer = setInterval(poll, 3000);
        return () => { mounted = false; clearInterval(timer); };
    }, [api, selected]);
    async function act(fn: () => Promise<unknown>) {
        setWorking(true);
        setError('');
        try {
            await fn();
            await refresh();
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Fehler');
        }
        finally {
            setWorking(false);
        }
    }
    function start(mode?: string) { void act(async () => { const r = await api.start(text, cycles, mode, testDepth); setSelected(r.id); setPreview(''); }); }
    function show(index?: number) {
        if (run)
            void act(async () => setPreview((await api.preview(run.id, index)).url));
    }
    return <section className="studio"><button className="link" onClick={onBack}>← Meine Projekte</button><div className="intro"><span className="eyebrow">Anwendungsstudio</span><h1>{project.name}</h1><p>{run ? names[run.status] ?? run.status : 'Beschreibe dein Ziel – die App Factory übernimmt den weiteren Prozess.'}</p></div>{error && <p className="error banner" role="alert">{error}</p>}
    {(!run || terminal.has(run.status)) && <details className="panel" open={!run || run.status === 'released' || run.status === 'blocked'}><summary>{run ? 'Neuen Auftrag starten' : '1 · Anforderungen'}</summary><div className="stack"><label>Dein Ziel oder Änderungswunsch<textarea rows={5} value={text} onChange={e => setText(e.target.value)}/></label><label>Maximale Entwicklungszyklen<select value={cycles} onChange={e => setCycles(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6, 7, 8].map(n => <option key={n}>{n}</option>)}</select></label><label>Testtiefe<select value={testDepth} onChange={e=>setTestDepth(e.target.value)}><option value="basic">Kompakt</option><option value="standard">Ausgewogen</option><option value="deep">Umfassend</option></select></label><div className="actions"><button className="primary" disabled={active || working || !text.trim()} onClick={() => start()}>{project.mode === 'test' ? 'Testlauf starten' : 'Konzepte erstellen →'}</button>{(project.originalHash || runs.some(r => r.status === 'released')) && project.mode !== 'test' && <button disabled={active || working || !text.trim()} onClick={() => start('test')}>Nur testen</button>}<button disabled={active || busy || text === project.requirements} onClick={() => onSave(text)}>Anforderungen speichern</button></div></div></details>}
    {run && <><div className="panel stack"><div className="heading"><h2>{names[run.status] ?? run.status}</h2><small>{run.cycle ? 'Zyklus ' + run.cycle + ' / ' + run.maxCycles : ''}</small></div>{run.error && <p className="error">{run.error}</p>}{run.status === 'concept_ready' && <><p>Vergleiche die Ansätze und gib erst danach die Implementierung frei.</p><div className="choices">{run.concepts?.map((c, i) => <div key={i} className={'panel variant ' + (variant === i ? 'chosen' : '')}><label><input type="radio" name="variant" checked={variant === i} onChange={() => { setVariant(i); setPreview(''); }}/>{c.title}</label><p>{c.description}</p><small>{c.tradeoffs}</small><button onClick={() => show(i)}>Prototyp ansehen</button></div>)}</div><label>Verbindliche Anforderungen (eine konkrete Anforderung pro Zeile)<textarea value={requirements} onChange={e => setRequirements(e.target.value)}/></label><p>Die Testplanung muss diese Liste unverändert abdecken. Bitte fachlich prüfen.</p><label><input type="checkbox" checked={manualTestApproval} onChange={e => setManualTestApproval(e.target.checked)}/> Testplan vor Implementierung manuell prüfen (empfohlen, bei kritischen Funktionen erforderlich)</label><button className="primary" disabled={working || active || variant === undefined || !requirements.trim()} onClick={() => { if (variant !== undefined) void act(() => api.approve(run.id, variant, requirements, manualTestApproval)); }}>Ausgewähltes Konzept freigeben →</button></>}{['review', 'released', 'test_complete', 'blocked'].includes(run.status) && run.hash && <div className="actions"><button onClick={() => show()}>Anwendung ausprobieren</button><a href={api.file(run.id, 'app.html')} download>HTML herunterladen ↓</a></div>}{preview && <iframe title="Isolierte Anwendungsvorschau (Speicherung kann eingeschränkt sein)" sandbox="allow-scripts allow-downloads" src={preview}/>}<details><summary>Verlauf und technische Details</summary><p><small>Projekt-ID für Repository-Freigaben: {project.id}</small></p>{run.events.map((e, i) => <p key={i}><small>{new Date(e.at).toLocaleTimeString()}</small> · {e.message}</p>)}</details></div>
    {run.status === 'test_plan_ready' && <TestPlanEditor key={run.id+':'+run.revision} run={run} api={api} busy={working||active} act={act}/>}{run.status === 'review' && <div className="panel stack"><h2>Version freigeben</h2><p>Mit der Freigabe bestätigst du die fachliche Abnahme. Nur der geprüfte Build wird lokal versioniert.</p><label>Versionsnummer<input value={version} onChange={e => setVersion(e.target.value)}/></label><label>Release Notes<textarea value={notes} onChange={e => setNotes(e.target.value)}/></label><button className="primary" disabled={working || active} onClick={() => {
                    if (confirm('Anwendung fachlich abnehmen und Version lokal freigeben?'))
                        void act(() => api.release(run.id, version, notes));
                }}>Version {version} freigeben</button></div>}
    {run.status === 'released' && <details className="panel"><summary>Historische Version wiederherstellen</summary><p>Neuere Funktionen können dabei entfallen. Die alte Version wird erneut getestet und erst nach Freigabe als neue Version gespeichert.</p><button disabled={working || active} onClick={() => {
                    if (confirm('Historische Version erneut prüfen?'))
                        void act(async () => { const r = await api.restore(run.id); setSelected(r.id); setPreview(''); });
                }}>Wiederherstellung vorbereiten</button></details>}<TestDetails run={run} api={api}/>{['review', 'released', 'test_complete'].includes(run.status) && <KnowledgeDetails key={run.id} run={run} api={api}/>}<RemotePanel key={run.id} run={run} api={api}/></>}
    {runs.length > 0 && <details className="panel"><summary>Aufträge und Versionen</summary>{runs.map(r => <button key={r.id} className="projectrow" onClick={() => { setSelected(r.id); setPreview(''); setVariant(undefined); }}><span>{r.version ? 'v' + r.version : names[r.status] ?? r.status}<small>{new Date(r.events[0].at).toLocaleString()}</small></span><span>→</span></button>)}</details>}{project.originalHash && <p><a href={'/api/projects/' + project.id + '/original'} download>Gesicherte Originaldatei herunterladen</a></p>}</section>;
}

