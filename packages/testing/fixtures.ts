import { DataValidator } from './data-validator.ts';
import type { Dataset, Field } from '../factory/contracts.ts';
export class FixtureGenerator {
    generate(spec: Dataset, available: Record<string, Record<string, unknown>[]> = {}): string {
        let seed = spec.seed >>> 0;
        const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
        const rows = spec.rows ?? Array.from({ length: spec.count }, (_, i) => Object.fromEntries(spec.fields.map(f => [f.name, this.value(f, i, next(), available, spec.count)])));
        new DataValidator().validate(spec, rows, available);
        return JSON.stringify(rows, null, 2);
    }
    private value(f: Field, i: number, r: number, available: Record<string, Record<string, unknown>[]>, count: number): unknown {
        if (f.reference) {
            const rows = available[f.reference.dataset];
            if (!rows?.length)
                throw Error("Referenzdataset fehlt oder ist leer.");
            const values = [...new Set(rows.map(row => row[f.reference!.field]))];
            if (f.unique && i >= values.length)
                throw Error('Zu wenig eindeutige Referenzwerte.');
            return values[f.unique ? i : Math.floor(r * values.length)];
        }
        if (f.values?.length) {
            const values = [...new Set(f.values)];
            if (f.unique && i >= values.length)
                throw Error('Zu wenig eindeutige Enum-Werte.');
            return values[f.unique ? i : Math.floor(r * values.length)];
        }
        const min = f.min ?? Math.min(0, f.max ?? 0), max = f.max ?? Math.max(100, min);
        switch (f.type) {
            case 'boolean': return f.unique ? i === 0 : r < .5;
            case 'integer': return f.unique ? min + i : Math.floor(min + r * (max - min + 1));
            case 'number': return f.unique ? min + (max - min) * (i / Math.max(1, count - 1)) : min + r * (max - min);
            case 'date': return new Date(Date.UTC(2025, 0, 1 + (f.unique ? i : i % 365))).toISOString().slice(0, 10);
            default: return `${f.name}-${i + 1}`;
        }
    }
}
