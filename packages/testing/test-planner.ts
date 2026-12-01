import type { JsonProvider, TestPlan } from '../factory/contracts.ts';
import { readFile } from 'node:fs/promises';
import { InvalidFixtureProfile, record } from '../factory/validate.ts';
import { FunctionalPlanValidator, InvalidFunctionalTarget, standardRequirements, type FunctionalPlan, type TestDepth } from './functional-plan.ts';

const format = `JSON {requirements:[{id,description}],datasets:[{id,seed,count,fields:[{name,type,min?,max?,values?,unique?,reference?:{dataset,field}}],rows?,profile?,expectedErrors?}],cases:[{id,requirements:[IDs],title,category,viewport,steps:[{action,target?,value?,dataset?,expected?,args?}]}],exclusions:[{category,reason}]}. Schritte click,fill,select,upload,text,value,visible,reload,download,overflow,call,healthy. target benennt das Bedienelement oder den fachlichen Wert in natürlicher Sprache, z. B. "Schaltfläche KPI-Details" oder "KPI-Wert in der Zeile Deutschland". Keine technischen Werte wie "#kpi-details", ".kpi-card" oder "[data-testid=kpi-value]". Die Felder selector und locator kommen in keinem Schritt vor. Kein target für reload,overflow,healthy. text/value/download: exakter Sollwert als String; call: fachlicher Funktionsname als target, args JSON-Array, expected JSON-String. upload dataset und optional Dateiname .json/.csv/.xlsx. Fachliche Sollwerte unabhängig berechnen. Dataset-Feldtypen string/integer/number/boolean/date; explizite rows für konkrete Fälle; datasets[].profile ist ausschließlich "valid" (oder weglassen) für gültige Daten bzw. "invalid" für absichtlich ungültige Daten. Keine Namen von Qualitätsprofilen wie Testkategorien in diesem Feld. Bei "invalid" sind explizite rows, erwartete Fehlercodes als expectedErrors (z. B. "menge:type") und ein Test mit anschließendem fachlichem Sollwert erforderlich. Mehrere Fälle je Anforderung, mehrere Anforderungen je Fall. Zusätzliche Qualitätsanforderungen mit Q_ ID. G_START/G_LAYOUT werden automatisch ergänzt. Allgemeine Navigation, Formulare, Fehlerbehandlung, Datenerhalt, Browser, Offline, Barrierefreiheit, Performance, Sicherheit auf Anwendbarkeit prüfen; nicht prüfbare oder unpassende Kriterien begründen. Keine erfundenen Funktionen.`;
export class TestReviewRejected extends Error {
    readonly findings: string;
    constructor(findings: string) {
        super('Testplan nicht freigegeben: ' + findings);
        this.findings = findings;
    }
}
export class TestPlanner {
    private readonly ai: JsonProvider;
    constructor(ai: JsonProvider) { this.ai = ai; }
    async create(ctx: unknown, approved: TestPlan['requirements'] = [], depth: TestDepth = 'standard', draft = false): Promise<FunctionalPlan> {
        const profiles=JSON.parse(await readFile(new URL('../../rules/testing/profiles.json',import.meta.url),'utf8'));
        const requirementInstructions = approved.length
            ? ' Verwende approvedRequirements als verbindliche Grundlage. Referenziere die vorhandenen IDs in cases[].requirements. Schreibe diese Anforderungen nicht erneut in requirements. Führe dort nur zusätzliche Qualitätsanforderungen auf.'
            : ' Wenn approvedRequirements leer ist, leite fachliche Anforderungen aus dem bereitgestellten Kontext ab und führe sie in requirements auf.';
        const task = 'Unabhängiger Test Agent: Plane fachliche Tests vor dem Bau. ' + format + requirementInstructions
            + ' Verwende die bereitgestellten Qualitätsprofile; gib für nicht abgedeckte Bereiche eine Begründung in exclusions an. Testtiefe beeinflusst Umfang, nie Pflichtprüfungen.';
        const input = { context: ctx, approvedRequirements: approved, depth, profiles };
        const generated = await this.ai.generate(task, input);
        let plan: FunctionalPlan;
        try {
            plan = this.validateGenerated(generated, approved, depth, draft);
        } catch (error) {
            if (!(error instanceof InvalidFixtureProfile || error instanceof InvalidFunctionalTarget))
                throw error;
            const correction = task + ' Korrigiere im Entwurf draftToCorrect alle ungültigen Fixture-Profile und fachlichen Zielangaben. '
                + 'Liefere erneut den vollständigen JSON-Testplan. Erhalte Testabdeckung, Bedeutung der Testdaten und fachliche Sollwerte. Validierungsfehler: ' + error.message;
            plan = this.validateGenerated(await this.ai.generate(correction, { ...input, draftToCorrect: generated }), approved, depth, draft);
        }
        if(!draft) await this.review(ctx,plan);
        return plan;
    }
    private validateGenerated(raw: unknown, approved: TestPlan['requirements'], depth: TestDepth, draft: boolean): FunctionalPlan {
        const generated = record(raw);
        // The model may echo an approved ID. Use the approved value before validating the generated plan.
        const fixed = new Map([...approved, ...standardRequirements].map(requirement => [requirement.id, requirement]));
        const requirements = Array.isArray(generated.requirements)
            ? generated.requirements.map(entry => {
                const requirement = record(entry);
                return typeof requirement.id === 'string' ? fixed.get(requirement.id) ?? requirement : requirement;
            })
            : generated.requirements;
        return new FunctionalPlanValidator().validate({ ...generated, requirements }, approved, depth, !draft);
    }
    async review(ctx:unknown, plan:FunctionalPlan) {
        const review = record(await this.ai.generate(
            'Unabhängiger Test Review Agent: Prüfe fachliche Aussagekraft, positive/negative Szenarien, Datenbeziehungen, allgemeine Qualität, Sollwerte und begründete Ausschlüsse. '
            + 'JSON {approved:boolean,findings:string}. Bei Ablehnung beginne mit den offenen Punkten. Schreibe pro Punkt eine eigene Zeile mit Testfall- oder Anforderungs-ID, konkretem Problem und erforderlicher Korrektur.',
            { context: ctx, plan },
        ));
        if (review.approved !== true) {
            const findings = typeof review.findings === 'string' ? review.findings.trim() : '';
            throw new TestReviewRejected(findings || 'Der KI-Review hat keine konkrete Begründung geliefert.');
        }
    }
    async revise(ctx:unknown, plan:FunctionalPlan, instruction:string):Promise<unknown> {
        return this.ai.generate('Unabhängiger Test Agent: Überarbeite nur verlangte Testfälle und Daten. '+format+' Antworte als Patch {upsertCases:[],removeCases:[IDs],upsertDatasets:[],removeDatasets:[IDs],addRequirements:[]}. Keine stillen Änderungen anderer Fälle, keine Änderung manueller/importierter Fälle oder expliziter Datenzeilen; Regressionen nur auf ausdrücklichen fachlichen Wunsch ändern; keine Änderung globaler Pflichtfälle. Löschungen nur wenn beauftragt; Prüflücken dürfen als Entwurf sichtbar bleiben.',{context:ctx,plan,instruction});
    }
    async coverGaps(ctx: unknown, plan: FunctionalPlan, gaps: TestPlan['requirements']): Promise<unknown> {
        return this.ai.generate('Unabhängiger Test Agent: Ergänze gezielt neue fachliche Tests für gaps. '
            + format + ' Antwortformat für diese Ergänzung: {"upsertCases":[neue Testfälle],"upsertDatasets":[neue Datenprofile oder leer]}. '
            + 'Referenziere pro neuem Fall mindestens eine ID aus gaps. Formuliere konkrete fachliche Sollwerte, etwa Text oder Wert. '
            + 'Standards zur Sichtbarkeit ersetzen keine fachliche Sollprüfung. Verwende neue IDs und vorhandene Datenprofile, soweit passend. '
            + 'Erhalte vorhandene Tests, Daten und Anforderungstexte. Keine Änderungen oder Löschungen und keine erfundenen Geschäftsregeln.',
            { context: ctx, plan, gaps });
    }
}
