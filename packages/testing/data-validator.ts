import type { Dataset, Field } from '../factory/contracts.ts';
export class DataValidator {
    matches(field: Field, value: unknown): boolean {
        switch (field.type) {
            case 'integer':
                if (!Number.isSafeInteger(value))
                    return false;
                break;
            case 'number':
                if (typeof value !== 'number' || !Number.isFinite(value))
                    return false;
                break;
            case 'boolean': return typeof value === 'boolean';
            case 'string': return typeof value === 'string';
            case 'date': {
                if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
                    return false;
                const date = new Date(value);
                return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
            }
        }
        return typeof value === 'number' && (field.min === undefined || value >= field.min) && (field.max === undefined || value <= field.max);
    }
    errors(spec: Dataset, rows: Record<string, unknown>[], available: Record<string, Record<string, unknown>[]>): string[] {
        const errors: string[] = [];
        if (rows.length !== spec.count)
            throw Error('Anzahl der Fixture-Zeilen stimmt nicht.');
        for (const row of rows)
            for (const key of Object.keys(row))
                if (!spec.fields.some(f => f.name === key))
                    errors.push(key + ':extra');
        for (const field of spec.fields) {
            const seen = new Set<unknown>();
            const reference = field.reference;
            if (reference && (!Object.hasOwn(available, reference.dataset) || available[reference.dataset].some(row => !Object.hasOwn(row, reference.field))))
                throw Error('Referenzdataset oder Referenzfeld fehlt.');
            const targets = reference && new Set(available[reference.dataset].map(row => row[reference.field]));
            for (const row of rows) {
                const value = row[field.name];
                if (!this.matches(field, value) || (field.values && !field.values.includes(value as never)))
                    errors.push(`${field.name}:type`);
                if (field.unique && seen.has(value))
                    errors.push(`${field.name}:unique`);
                if (targets && !targets.has(value))
                    errors.push(`${field.name}:reference`);
                seen.add(value);
            }
        }
        return [...new Set(errors)].sort();
    }
    validate(spec: Dataset, rows: Record<string, unknown>[], available: Record<string, Record<string, unknown>[]>): void {
        const actual = this.errors(spec, rows, available);
        const expected = spec.profile === 'invalid' ? [...new Set(spec.expectedErrors ?? [])].sort() : [];
        if (spec.profile === 'invalid' && (!spec.rows || !expected.length))
            throw Error('Ungültige Fixtures benötigen explizite Zeilen und Fehlercodes.');
        if (JSON.stringify(actual) !== JSON.stringify(expected))
            throw Error(`Fixture ${spec.id}: erwartete Fehler ${expected.join(',')}, tatsächlich ${actual.join(',')}`);
    }
}
