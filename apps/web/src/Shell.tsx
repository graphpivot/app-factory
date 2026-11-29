import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Mode, Project, ProjectInput } from '../../../packages/domain/project.ts';
import type { Detail } from './api.ts';
export function Shell({ children, user, onHome, onLogout }: {
    children: ReactNode;
    user: string;
    onHome: () => void;
    onLogout: () => void;
}) {
    return <><header><button className="brand" onClick={onHome}><span className="mark">✳</span> app factory</button><div className="nav">{user && <><button className="link" onClick={onHome}>Meine Projekte</button><button className="link" onClick={onLogout}>Abmelden</button></>}</div></header><main>{children}</main><footer>App Factory · 0.3.0 · Entwicklungsstudio</footer></>;
}
