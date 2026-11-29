import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ApiClient } from './api.ts';
import type { Detail } from './api.ts';
import type { Mode, Project, ProjectInput } from '../../../packages/domain/project.ts';
import { Shell, Login, Home, NewProject, Studio } from './components.tsx';
import './style.css';
const api = new ApiClient();
function App() {
    const [user, setUser] = useState('');
    const [loaded, setLoaded] = useState(false);
    const [projects, setProjects] = useState<Project[]>([]);
    const [mode, setMode] = useState<Mode>();
    const [detail, setDetail] = useState<Detail>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    async function action(fn: () => Promise<void>) {
        setBusy(true);
        setError('');
        setNotice('');
        try {
            await fn();
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Unbekannter Fehler.');
        }
        finally {
            setBusy(false);
        }
    }
    async function home() {
        const list = await api.projects();
        setProjects(list);
        setMode(undefined);
        setDetail(undefined);
    }
    useEffect(() => {
        api.session().then(async (s) => {
            setUser(s.username);
            await home();
        }).catch(() => {
        }).finally(() => setLoaded(true));
    }, []);
    function login(u: string, p: string) {
        void action(async () => {
            const s = await api.login(u, p);
            setUser(s.username);
            await home();
        });
    }
    function create(input: ProjectInput) {
        void action(async () => {
            const p = await api.create(input);
            setDetail(await api.details(p.id));
            setMode(undefined);
        });
    }
    function save(text: string) {
        if (!detail)
            return;
        void action(async () => {
            await api.save(detail.id, text);
            setDetail(await api.details(detail.id));
            setNotice('Anforderungen gespeichert und lokal committed.');
        });
    }
    return <Shell user={user} onHome={() => {
            if (user && !busy)
                void action(home);
        }} onLogout={() => {
            if (!busy)
                void action(async () => {
                    await api.logout();
                    setUser('');
                    setDetail(undefined);
                    setMode(undefined);
                    setProjects([]);
                });
        }}>{error && <div className="error banner" role="alert">{error}</div>}{notice && <div className="notice banner" role="status">{notice}</div>}{!loaded ? <p role="status">Studio wird geladen …</p> : !user ? <Login submit={login} busy={busy}/> : detail ? <Studio key={detail.id} project={detail} onBack={() => void action(home)} onSave={save} busy={busy}/> : mode ? <NewProject mode={mode} onSubmit={create} onBack={() => setMode(undefined)} busy={busy}/> : <Home projects={projects} onNew={m => {
                if (!busy)
                    setMode(m);
            }} onOpen={id => {
                if (!busy)
                    void action(async () => setDetail(await api.details(id)));
            }}/>}</Shell>;
}
createRoot(document.getElementById('root')!).render(<App />);
