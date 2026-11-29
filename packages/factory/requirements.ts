import type { TestPlan } from './contracts.ts';
export class RequirementApproval {
    fromText(value: string): TestPlan['requirements'] {
        const lines = value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        if (!lines.length || lines.length > 50 || lines.some(s => s.length > 4000))
            throw Error('1–50 konkrete Anforderungen erforderlich (eine je Zeile).');
        return lines.map((description, i) => ({ id: `R${i + 1}`, description }));
    }
}
