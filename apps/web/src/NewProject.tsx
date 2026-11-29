import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Mode, Project, ProjectInput } from '../../../packages/domain/project.ts';
import type { Detail } from './api.ts';
export function NewProject({ mode, onSubmit, onBack, busy }: {
    mode: Mode;
    onSubmit: (i: ProjectInput) => void;
    onBack: () => void;
    busy: boolean;
}) {
    const [name, setName] = useState('');
    const [text, setText] = useState('');
    const [file, setFile] = useState<File>();
    const [error, setError] = useState('');
    async function submit(e: FormEvent) {
        e.preventDefault();
        try {
            setError('');
            if (mode !== 'create' && !file)
                throw new Error('Bitte HTML-Datei auswählen.');
            if (file && file.size > 2097152)
                throw new Error('Maximal 2 MiB.');
            let html: string | undefined;
            if (file) {
                const bytes = new Uint8Array(await file.arrayBuffer());
                let binary = '';
                for (let i = 0; i < bytes.length; i += 16384)
                    binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
                html = btoa(binary);
            }
            onSubmit({ name, mode, requirements: text, html });
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Datei konnte nicht gelesen werden.');
        }
    }
    return <section className="narrow"><button className="link" onClick={onBack}>← Meine Projekte</button><div className="intro"><span className="eyebrow">Schritt 1 · Projekt</span><h1>{mode === 'create' ? 'Was möchtest du erstellen?' : 'Anwendung importieren'}</h1><p>{mode === 'create' ? 'Beschreibe deine Idee.' : 'Die Originaldatei wird unverändert gespeichert und nicht ausgeführt.'}</p></div><form className="panel stack" onSubmit={submit}><label>Projektname<input value={name} onChange={e => setName(e.target.value)} maxLength={100} required/></label>{mode !== 'create' && <label>HTML-Datei (max. 2 MiB)<input type="file" accept=".html,.htm,text/html" required onChange={e => setFile(e.target.files?.[0])}/></label>}<label>{mode === 'create' ? 'Deine Idee und Anforderungen' : 'Änderungs- oder Testwünsche'}<textarea rows={7} maxLength={30000} value={text} onChange={e => setText(e.target.value)} placeholder="Was soll die Anwendung können?"/></label>{error && <p role="alert" className="error">{error}</p>}<button className="primary" disabled={busy}>{busy ? 'Projekt wird gespeichert …' : 'Projekt anlegen →'}</button></form></section>;
}
