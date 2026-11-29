import { useState } from 'react';
type Check = {
    name: string;
    state: string;
    detail: string;
};
export function SystemDiagnostics() {
    const [checks, setChecks] = useState<Check[]>([]), [error, setError] = useState(''), [busy, setBusy] = useState(false);
    async function refresh() {
        setBusy(true);
        setError('');
        try {
            const r = await fetch('/api/system');
            if (!r.ok)
                throw Error('Systemdiagnose fehlgeschlagen.');
            setChecks(await r.json());
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Fehler');
        }
        finally {
            setBusy(false);
        }
    }
    return <details className="panel"><summary>Systemdiagnose</summary><p>Konfiguration ist kein Nachweis einer erfolgreichen Live-Integration.</p><button disabled={busy} onClick={() => void refresh()}>Dienste prüfen</button>{error && <p role="alert">{error}</p>}{checks.map(c => <p key={c.name}><strong>{c.name}</strong> · {c.state === 'ok' ? 'Erreichbar' : c.state === 'configured' ? 'Konfiguriert' : c.state === 'error' ? 'Fehler' : c.state === 'missing' ? 'Fehlt' : 'Nicht geprüft'}<br /><small>{c.detail}</small></p>)}</details>;
}
