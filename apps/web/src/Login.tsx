import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Mode, Project, ProjectInput } from '../../../packages/domain/project.ts';
import type { Detail } from './api.ts';
export function Login({ submit, busy }: {
    submit: (u: string, p: string) => void;
    busy: boolean;
}) {
    const [u, setU] = useState('');
    const [p, setP] = useState('');
    return <section className="narrow"><div className="intro"><span className="eyebrow">Privates Anwendungsstudio</span><h1>Willkommen.</h1><p>Melde dich an, um deine Projekte zu öffnen.</p></div><form className="panel stack" onSubmit={e => {
            e.preventDefault();
            submit(u, p);
        }}><label>Benutzername<input autoComplete="username" value={u} onChange={e => setU(e.target.value)} required/></label><label>Passwort<input type="password" autoComplete="current-password" value={p} onChange={e => setP(e.target.value)} required/></label><button className="primary" disabled={busy}>{busy ? 'Anmeldung läuft …' : 'Anmelden'}</button></form></section>;
}
