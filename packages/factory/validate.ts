
    
  
import { DataValidator } from '../testing/data-validator.ts';
import type { Field } from './contracts.ts';
import type { Concept, TestPlan, Source, Knowledge, TestReport } from './contracts.ts';
export class InvalidAgentOutput extends Error {
    constructor(detail: string) {
        super('Ungültiger Agentenoutput: ' + detail);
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
export function validateDatasets(value: unknown): import('./contracts.ts').Dataset[] {
    const datasets = array(value, 0, 100).map(x => {
        const d = record(x);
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

