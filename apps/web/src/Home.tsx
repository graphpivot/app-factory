import { SystemDiagnostics } from './SystemDiagnostics.tsx';
import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Mode, Project, ProjectInput } from '../../../packages/domain/project.ts';
import type { Detail } from './api.ts';
const modes: {
    mode: Mode;
    icon: string;
    title: string;
    description: string;
}[] = [{ mode: 'create', icon: '✳', title: 'Erstellen', description: 'Eine neue Anwendung aus einer Idee entwickeln.' }, { mode: 'modify', icon: '⌘', title: 'Weiterentwickeln', description: 'Eine bestehende HTML-Anwendung als Projekt übernehmen.' }, { mode: 'test', icon: '✓', title: 'Testen', description: 'Eine Anwendung unabhängig prüfen und dokumentieren.' }];
export function Home({ projects, onNew, onOpen }: {
    projects: Project[];
    onNew: (m: Mode) => void;
    onOpen: (id: string) => void;
}) {
    return <><div className="intro center"><span className="eyebrow">Dein Anwendungsstudio</span><h1>Was möchtest du heute machen?</h1><p>Erstelle etwas Neues oder arbeite an einer vorhandenen Anwendung.</p></div><div className="choices">{modes.map(m => <button className="panel choice" key={m.mode} onClick={() => onNew(m.mode)}><span className="symbol">{m.icon}</span><h2>{m.title}</h2><p>{m.description}</p><span className="action">Projekt anlegen →</span></button>)}</div><section className="recent"><h2>Meine Projekte</h2>{projects.length === 0 ? <p className="empty">Noch keine Projekte. Wähle einen Einstieg, um zu beginnen.</p> : <div className="panel projectlist">{projects.map(p => <button className="projectrow" key={p.id} onClick={() => onOpen(p.id)}><div><strong>{p.name}</strong><small>{p.status === 'imported' ? 'Original gesichert' : 'Entwurf'} · {p.mode === 'test' ? 'Testprojekt' : 'Entwicklungsprojekt'}</small></div><span>→</span></button>)}</div>}</section><SystemDiagnostics /></>;
}
