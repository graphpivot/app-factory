import type { TestPlan } from './contracts.ts';
import { InvalidAgentOutput, record } from './validate.ts';
export class RequirementApproval {
    fromProposal(value: unknown): string {
        const { requirements } = record(value);
        if (!Array.isArray(requirements) || requirements.length < 1 || requirements.length > 50
            || requirements.some(line => typeof line !== 'string' || !line.trim() || line.length > 4000 || /[\r\n]/.test(line)))
            throw new InvalidAgentOutput('requirements muss 1–50 einzelne, nichtleere Anforderungstexte ohne Zeilenumbrüche enthalten.');
        return requirements.map(line => line.trim()).join('\n');
    }
    fromText(value: string): TestPlan['requirements'] {
        const lines = value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        if (!lines.length || lines.length > 50 || lines.some(s => s.length > 4000))
            throw Error('1–50 konkrete Anforderungen erforderlich (eine je Zeile).');
        return lines.map((description, i) => ({ id: `R${i + 1}`, description }));
    }
}
