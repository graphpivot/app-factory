import { DataValidator } from '../testing/data-validator.ts';
import type { Dataset, Field } from './contracts.ts';
import type { Concept, TestPlan, Source, Knowledge, TestReport } from './contracts.ts';
export class InvalidAgentOutput extends Error {
    constructor(detail: string) {
        super('Ungültiger Agentenoutput: ' + detail);
    }
}
export class InvalidFixtureProfile extends InvalidAgentOutput {
    constructor(id: string) {
        super(`Testdatensatz ${id}: profile muss "valid" oder "invalid" sein. Für gültige Daten darf es fehlen.`);
    }
}
const fail = (s: string): never => { throw new InvalidAgentOutput(s); };
export function record(v: unknown): Record<string, unknown> {
    if (!v || typeof v !== 'object' || Array.isArray(v))
        return fail('Objekt erwartet');
    return v as Record<string, unknown>;
}
export function text(v: unknown, max = 100000, field?: string): string {
    if (typeof v !== 'string' || !v.trim() || v.length > max)
        return fail(field ? `${field} muss ein nichtleerer JSON-String mit höchstens ${max} Zeichen sein.` : 'Text');
    return v;
}
export function identifier(v: unknown): string {
    const s = text(v, 80);
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(s) || ['constructor', 'prototype'].includes(s))
        return fail('ID');
    return s;
}
function array(v: unknown, min: number, max: number): unknown[] {
    if (!Array.isArray(v) || v.length < min || v.length > max)
        return fail('Array');
    return v;
}
function unique(ids: string[]): void {
    if (new Set(ids).size !== ids.length)
        fail('Doppelte IDs');
}
export function concepts(v: unknown): Concept[] {
    const values = record(v).concepts;
    if (!Array.isArray(values) || values.length !== 3)
        return fail('concepts muss genau drei Vorschläge enthalten.');
    const validated = values.map((value, index) => {
        const concept = record(value);
        const label = `Vorschlag ${index + 1}`;
        return {
            title: text(concept.title, 100, `${label} / title`),
            description: text(concept.description, 4000, `${label} / description`),
            tradeoffs: text(concept.tradeoffs, 4000, `${label} / tradeoffs`),
            prototype: staticPrototype(text(concept.prototype, 150000, `${label} / prototype`), `${label} / prototype`),
        };
    });
    if (new Set(validated.map(concept => concept.prototype.trim())).size !== validated.length)
        return fail('Die drei HTML/CSS-Entwürfe müssen sich unterscheiden.');
    return validated;
}
function staticPrototype(html: string, field: string): string {
    if (!/^\s*<(?:!doctype\s+html\s*>|[a-z][a-z0-9-]*[\s/>])/i.test(html))
        return fail(`${field} muss HTML enthalten. Gib den HTML-Text ohne Markdown-Codeblock aus.`);
    // Exempt only the exact, inert metadata forms below. Preserve the served HTML.
    const content = html.replace(/<meta\s+charset\s*=\s*(?:"utf-8"|'utf-8'|utf-8)\s*\/?>|<meta\s+name\s*=\s*(?:"viewport"|'viewport'|viewport)\s+content\s*=\s*(?:"width=device-width,\s*initial-scale=1(?:\.0+)?"|'width=device-width,\s*initial-scale=1(?:\.0+)?')\s*\/?>/gi, '');
    // Conservative rejection; the preview CSP independently prohibits scripts.
    const forbiddenTag = /<\s*\/?\s*(script|iframe|object|embed|svg|math|base|meta|link)\b/i.exec(content);
    if (forbiddenTag)
        return fail(`${field} enthält das unzulässige Element <${forbiddenTag[1].toLowerCase()}>.`);
    if (/\bon[a-z]+\s*=|javascript\s*:|@import|url\s*\(/i.test(content))
        return fail(`${field} darf keine Eventhandler, JavaScript-URLs, CSS-Imports oder CSS-URL-Ressourcen enthalten.`);
    return html;
}
export function validateDatasets(value: unknown): Dataset[] {
    const datasets = array(value, 0, 100).map<Dataset>(x => {
        const d = record(x);
        const id = identifier(d.id);
        const profile = d.profile === undefined ? 'valid' : d.profile;
        if (profile !== 'valid' && profile !== 'invalid')
            throw new InvalidFixtureProfile(id);
        const count = Number(d.count), seed = Number(d.seed);
        if (!Number.isSafeInteger(count) || count < 0 || count > 10000 || !Number.isSafeInteger(seed))
            fail('Dataset count/seed');
        const fields = array(d.fields, 1, 40).map(f => {
            const z = record(f);
            const name = identifier(z.name);
            if (['__proto__', 'constructor', 'prototype'].includes(name))
                fail('Feldname');
            const type = text(z.type, 20);
            if (!['string', 'integer', 'number', 'boolean', 'date'].includes(type))
                fail('Feldtyp');
            const min = z.min === undefined ? undefined : Number(z.min), max = z.max === undefined ? undefined : Number(z.max);
            if ((min !== undefined && (!Number.isFinite(min) || Math.abs(min) > 1e9)) || (max !== undefined && (!Number.isFinite(max) || Math.abs(max) > 1e9)) || (min !== undefined && max !== undefined && min > max))
                fail('Wertebereich');
            if (!['integer', 'number'].includes(type) && (min !== undefined || max !== undefined))
                fail('Wertebereich nur für Zahlenfelder');
            if (type === 'integer' && ((min !== undefined && !Number.isInteger(min)) || (max !== undefined && !Number.isInteger(max))))
                fail('Integer-Grenzen');
            const field: Field = { name, type: type as Field['type'], min, max, unique: z.unique === true };
            if (z.values !== undefined)
                field.values = array(z.values, 1, 100).map(y => {
                    if (!new DataValidator().matches(field, y) || (typeof y === 'string' && y.length > 300))
                        return fail('Enum-Wert entspricht nicht dem Feldtyp');
                    return y as string | number | boolean;
                });
            if (z.reference !== undefined) {
                const ref = record(z.reference);
                field.reference = { dataset: identifier(ref.dataset), field: identifier(ref.field) };
            }
            return field;
        });
        unique(fields.map(f => f.name));
        const rows = d.rows === undefined ? undefined : array(d.rows, 0, 1000).map(record);
        const expectedErrors = d.expectedErrors === undefined ? undefined : array(d.expectedErrors, 1, 100).map(e => text(e, 100));
        if (rows && rows.length !== count)
            fail('Fixture count stimmt nicht mit rows überein');
        return { id, seed, count, fields, rows, profile, expectedErrors, ...(d.origin==='manual'||d.origin==='imported'||d.origin==='ai'?{origin:d.origin as 'ai'|'manual'|'imported'}:{}) };
    });
    unique(datasets.map(d => d.id));
    for (const [i, d] of datasets.entries())
        for (const f of d.fields)
            if (f.reference) {
                const ref = datasets.slice(0, i).find(x => x.id === f.reference!.dataset);
                if (!ref || !ref.fields.some(x => x.name === f.reference!.field && x.type === f.type))
                    fail('Referenzfeld muss in einem vorherigen Dataset mit gleichem Typ definiert sein');
            }
    return datasets;
}
export function caseRequirements(c: {requirement?: string; requirements?: string[]}): string[] { return c.requirements ?? (c.requirement ? [c.requirement] : []); }
export function testPlan(v: unknown): TestPlan {
    const o = record(v);
    const requirements = array(o.requirements, 1, 250).map(x => { const r = record(x); return { id: identifier(r.id), description: text(r.description, 4000) }; });
    unique(requirements.map(x => x.id));
    const datasets = validateDatasets(o.datasets);
    const cases = array(o.cases, 1, 160).map(x => {
        const c = record(x);
        const refs = c.requirements === undefined ? [identifier(c.requirement)] : array(c.requirements, 1, 50).map(identifier);
        unique(refs);
        if (!refs.length || refs.some(id => !requirements.some(r => r.id === id)))
            fail('Anforderung fehlt');
        const steps = array(c.steps, 1, 25).map(y => validateStep(y, datasets));
        if (!steps.some(s => ['text', 'value', 'visible', 'download', 'overflow', 'call', 'healthy'].includes(s.action)))
            fail('Test ohne Assertion');
        const origin = ['ai','manual','imported','standard','regression'].includes(String(c.origin)) ? c.origin as import('../testing/functional-plan.ts').FunctionalCase['origin'] : undefined;
        const logicalTargets = c.logicalTargets===undefined ? undefined : array(c.logicalTargets,steps.length,steps.length).map(t=>t===null?null:text(t,300));
        return { id: identifier(c.id), ...(origin?{origin}:{}), ...(logicalTargets?{logicalTargets}:{}), ...(c.requirements === undefined ? {requirement: refs[0]} : {requirements: refs}), title: text(c.title, 200), viewport: c.viewport === 'mobile' ? 'mobile' : 'desktop', steps };
    });
    unique(cases.map(c => c.id));
    for (const d of datasets.filter(d => d.profile === 'invalid'))
        if (!cases.some(c => c.steps.some((step, i) => step.action === 'upload' && step.dataset === d.id && c.steps.slice(i + 1).some(s => ['text', 'value', 'download', 'call'].includes(s.action)))))
            fail('Ungültiges Dataset benötigt einen Test mit anschließendem Sollwert: ' + d.id);
    if (requirements.some(r => !cases.some(c => caseRequirements(c).includes(r.id) && c.steps.some(s => ['text', 'value', 'download', 'call', ...(/(?:^|_)(G|Q)_/.test(r.id) ? ['healthy','overflow','visible'] : [])].includes(s.action)))))
        fail('Anforderung ohne Test');
    return { requirements, datasets, cases } as TestPlan;
}
export function validateStep(y: unknown, datasets: Pick<import('./contracts.ts').Dataset,'id'>[]): import('./contracts.ts').Step {
    const s = record(y);
    const action = text(s.action, 20);
    if (!['click', 'fill', 'select', 'upload', 'text', 'value', 'visible', 'reload', 'download', 'overflow', 'call', 'healthy'].includes(action))
        fail('Aktion');
    const locator = s.locator === undefined ? undefined : validateLocator(s.locator);
    const selector = ['reload', 'overflow', 'healthy'].includes(action) || locator ? undefined : text(s.selector, 500);
    if (locator && ['reload','overflow','healthy','call'].includes(action)) fail('Locator nicht zulässig');
    const val = s.value === undefined ? undefined : (typeof s.value === 'string' && s.value.length <= 10000 ? s.value : fail('Eingabe'));
    const expected = s.expected === undefined ? undefined : (typeof s.expected === 'string' && s.expected.length <= 100000 ? s.expected : fail('Sollwert'));
    const dataset = s.dataset === undefined ? undefined : identifier(s.dataset);
    if (action === 'upload' && (!dataset || !datasets.some(d => d.id === dataset)))
        fail('Fixture fehlt');
    if (['text', 'value', 'download', 'call'].includes(action) && expected === undefined)
        fail('Sollwert fehlt');
    if (['fill', 'select'].includes(action) && val === undefined)
        fail('Eingabe fehlt');
    if (action==='call' && expected!==undefined) { try { JSON.parse(expected); } catch { fail('Funktionssollwert muss JSON sein'); } }
    if (action === 'call' && (!selector || !/^([A-Za-z_$][\w$]*\.)*[A-Za-z_$][\w$]*$/.test(selector) || !Array.isArray(s.args) || s.args.length > 10))
        fail('Funktionsaufruf');
    return { action: action as import('./contracts.ts').Step['action'], selector, ...(locator ? {locator} : {}), value: val, expected, dataset, args: action === 'call' ? s.args as unknown[] : undefined };
}
export function validateLocator(v: unknown): NonNullable<import('./contracts.ts').Step['locator']> {
    const o = record(v), name = text(o.name, 300);
    if (o.kind === 'role') { const role = text(o.role, 50); if (!/^[a-z]+$/.test(role)) fail('Rolle'); return {kind:'role', name, role}; }
    if (o.kind === 'label' || o.kind === 'testid') return {kind:o.kind, name};
    return fail('Locator');
}
export function source(v: unknown): Source { const o = record(v); const modules = array(o.modules, 0, 30).map(x => { const m = record(x); return { name: identifier(m.name), code: text(m.code, 200000) }; }); unique(modules.map(x => x.name)); return { html: text(o.html, 1500000), css: typeof o.css === 'string' && o.css.length < 200000 ? o.css : fail('CSS'), modules, imported: o.imported === true }; }
export function knowledge(v: unknown): Knowledge { const o = record(v); return Object.fromEntries(['APPLICATION_BEHAVIOR', 'FUNCTIONAL_SPEC', 'DATA_MODEL', 'BUSINESS_RULES', 'ARCHITECTURE', 'DESIGN', 'KNOWN_ISSUES'].map(k => [k, text(o[k], 30000)])) as unknown as Knowledge; }
export function passed(report: TestReport, plan: TestPlan, hash: string): boolean { return report.artifactHash === hash && Object.keys(report.browsers).length === 2 && ['chrome', 'firefox'].every(b => typeof report.browsers[b] === 'string' && report.browsers[b].length > 0 && plan.cases.every(c => report.results.filter(r => r.browser === b && r.id === c.id && r.status === 'passed').length === 1)) && report.results.length === plan.cases.length * 2; }
