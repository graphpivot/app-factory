import type { JsonProvider, Module, Source } from './contracts.ts';
import { identifier, record, text } from './validate.ts';
interface ModuleTask {
    name: string;
    goal: string;
    contract: string;
    dependencies: string[];
    reuse?: boolean;
}
interface Architecture {
    html: string;
    css: string;
    tasks: ModuleTask[];
}
export class ModulePlanner {
    private readonly ai: JsonProvider;
    constructor(ai: JsonProvider) { this.ai = ai; }
    async plan(context: unknown): Promise<Architecture> {
        const raw = record(await this.ai.generate('Architecture and Design Agent: JSON {html,css,tasks:[{name,goal,contract,dependencies:[names],reuse?:boolean}]}. Vollständige HTML-Shell mit <!--FACTORY_CSS--> und <!--FACTORY_JS-->, CSS separat. Übernimm Layout und visuelle Gestaltung aus dem freigegebenen selected.prototype. Plane Funktionen nach den freigegebenen Anforderungen und ersetze statische Platzhalter durch die dafür vorgesehenen UI-Elemente. Berücksichtige fachliche UI-Verträge; stabile data-testid wo semantische Rollen/Labels nicht eindeutig sind. 1–8 unabhängige JS-Module mit eindeutigen Namen, konkreten Schnittstellen, expliziten Abhängigkeiten in topologischer Reihenfolge. Kein externes Netzwerk, klassische JS-Skripte; APIs über einheitliche globale Namespace-Objekte, keine ES-Imports. Kein Quellcode in tasks. Bei Reparaturen reuse:true nur für unveränderte, nachweislich nicht betroffene Module mit gleicher Schnittstelle.', context));
        if (!Array.isArray(raw.tasks) || raw.tasks.length < 1 || raw.tasks.length > 8)
            throw new Error('Modulplan benötigt 1–8 Module.');
        const tasks: ModuleTask[] = [], seen = new Set<string>();
        for (const item of raw.tasks) {
            const v = record(item), name = identifier(v.name);
            if (seen.has(name) || !Array.isArray(v.dependencies))
                throw new Error('Modulplan inkonsistent.');
            const dependencies = v.dependencies.map(identifier);
            if (dependencies.some(d => !seen.has(d)))
                throw new Error('Abhängigkeiten nicht topologisch sortiert.');
            tasks.push({ name, goal: text(v.goal, 4000), contract: text(v.contract, 4000), dependencies, reuse: v.reuse === true });
            seen.add(name);
        }
        return { html: text(raw.html, 150000), css: typeof raw.css === 'string' && raw.css.length <= 150000 ? raw.css : (() => { throw Error('CSS ungültig'); })(), tasks };
    }
    async implement(architecture: Architecture, context: unknown, previous?: Source, repair?: unknown, priorArchitecture?: Architecture): Promise<Source> {
        const completed = new Map<string, Module>();
        const pending = [...architecture.tasks];
        while (pending.length) {
            const batch = pending.filter(t => t.dependencies.every(d => completed.has(d))).slice(0, 3);
            if (!batch.length)
                throw Error('Zyklische Modulabhängigkeit.');
            // Each task receives only its own contract and the dependencies' contracts/source.
            const modules = await Promise.all(batch.map(async (task) => {
                const oldTask = priorArchitecture?.tasks.find(t => t.name === task.name);
                const oldModule = previous?.modules.find(m => m.name === task.name);
                if (task.reuse && oldTask && oldModule && previous && priorArchitecture && previous.html === architecture.html && previous.css === architecture.css && oldTask.goal === task.goal && oldTask.contract === task.contract && JSON.stringify(oldTask.dependencies) === JSON.stringify(task.dependencies) && task.dependencies.every(d => completed.get(d)?.code === previous.modules.find(m => m.name === d)?.code))
                    return oldModule;
                const raw = record(await this.ai.generate('Module Coding Agent: Implementiere ausschließlich das beauftragte Modul. JSON {code:"JavaScript"}. Kleine Klassen und Methoden, keine unvereinbarten globalen Symbole, kein ES-Import, keine Netzabhängigkeit. Schnittstellen und Tests respektieren.', { context, task, html: architecture.html, contracts: architecture.tasks.map(({ name, contract }) => ({ name, contract })), dependencies: task.dependencies.map(d => completed.get(d)), previous: previous?.modules.find(m => m.name === task.name), repair }));
                return { name: task.name, code: text(raw.code, 200000) };
            }));
            for (const m of modules) {
                completed.set(m.name, m);
                pending.splice(pending.findIndex(t => t.name === m.name), 1);
            }
        }
        return { html: architecture.html, css: architecture.css, modules: architecture.tasks.map(t => completed.get(t.name)!) };
    }
}

