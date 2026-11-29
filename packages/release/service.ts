import { mkdir, writeFile, readFile, readdir, copyFile, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { RunStore } from '../factory/store.ts';
import { WorkspaceService } from '../workspace/workspace.ts';
import { GitService } from '../workspace/git.ts';
import { EvidenceValidator } from './evidence.ts';
import { sha256 } from '../factory/build.ts';
import { knowledge, passed, source, caseRequirements } from '../factory/validate.ts';
import type { RunState, Knowledge, Source } from '../factory/contracts.ts';
export class ReleaseService {
    private readonly store: RunStore;
    private readonly workspace: WorkspaceService;
    private readonly git = new GitService();
    constructor(store: RunStore, workspace: WorkspaceService) { this.store = store; this.workspace = workspace; }
    async release(s: RunState, version: string, notes: string): Promise<string> {
        this.assertQuality(s);
        const evidence = await new EvidenceValidator(this.store).verify(s);
        if (!/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(version))
            throw new Error('Versionsnummer x.y.z erforderlich.');
        const dir = this.workspace.path(s.projectId), tag = 'v' + version;
        const head = await this.git.head(dir);
        if (head !== s.base) {
            // Recovery for an interruption after fast-forward but before tag/state completion.
            const manifest = await this.optional(join(dir, 'releases', tag, 'manifest.json'));
            if (manifest && JSON.parse(manifest).run === s.id && sha256(await readFile(join(dir, 'dist', 'app.html'))) === s.hash) {
                const committed = (await this.git.command(dir, ['log', '-1', '--format=%H', '--', `releases/${tag}/manifest.json`])).trim();
                if (committed !== head || JSON.stringify(JSON.parse(manifest).evidenceHashes) !== JSON.stringify(evidence) || (await this.git.command(dir, ['status', '--porcelain'])).trim())
                    throw Error('Release-Wiederherstellung: Projektstand weicht vom ursprünglichen Freigabecommit ab.');
                const tagged = (await this.git.command(dir, ['tag', '--list', tag])).trim();
                if (tagged && (await this.git.command(dir, ['rev-parse', 'refs/tags/' + tag + '^{commit}'])).trim() !== head)
                    throw Error('Tag-Konflikt.');
                return this.finish(s, dir, tag, version, head, Boolean(tagged));
            }
            throw Error('Basiscommit geändert.');
        }
        await this.assertVersion(dir, version);
        if ((await this.git.command(dir, ['status', '--porcelain'])).trim())
            throw Error('Projekt enthält ungesicherte Änderungen.');
        const html = await this.store.read(s, 'app.html');
        if (sha256(html) !== s.hash)
            throw Error('Build-Prüfsumme stimmt nicht.');
        const doc = knowledge(JSON.parse(await this.store.read(s, 'knowledge.json')));
        const generated = source(JSON.parse(await this.store.read(s, `cycle-${s.cycle}-source.json`)));
        const temp = await mkdtemp(join(tmpdir(), 'factory-release-'));
        const tree = resolve(temp, 'checkout');
        try {
            await this.git.command(dir, ['worktree', 'add', '--detach', tree, s.base]);
            await this.writeRelease(tree, s, tag, version, notes, html, doc, generated, evidence);
            const commit = await this.git.checkpoint(tree, 'Release ' + tag);
            await this.git.command(dir, ['merge', '--ff-only', commit]);
            return await this.finish(s, dir, tag, version, commit, false);
        }
        finally {
            await this.git.command(dir, ['worktree', 'remove', '--force', tree]).catch(() => { });
            await rm(temp, { recursive: true, force: true });
        }
    }
    private assertQuality(s: RunState) {
        if (s.status !== 'review' || !s.hash || !s.plan || !s.report || !passed(s.report, s.plan, s.hash))
            throw Error('Keine gültige Qualitätsfreigabe.');
    }
    private async assertVersion(dir: string, version: string) {
        const tags = (await this.git.command(dir, ['tag', '--list', 'v*'])).trim().split('\n').filter(t => /^v\d+\.\d+\.\d+$/.test(t));
        const compare = (a: string, b: string) => {
            const x = a.split('.').map(Number), y = b.split('.').map(Number);
            for (let i = 0; i < 3; i++)
                if (x[i] !== y[i])
                    return x[i] - y[i];
            return 0;
        };
        if (tags.some(t => compare(version, t.slice(1)) <= 0))
            throw Error('Versionsnummer muss höher als alle freigegebenen Versionen sein.');
    }
    private async finish(s: RunState, dir: string, tag: string, version: string, commit: string, tagExists: boolean) {
        if (!tagExists)
            await this.git.command(dir, ['tag', '-a', tag, '-m', 'Approved ' + tag, commit]);
        s.version = version;
        s.releaseCommit = commit;
        await this.store.event(s, 'released', `Version ${tag} lokal freigegeben.`);
        return commit;
    }
    private async writeRelease(dir: string, s: RunState, tag: string, version: string, notes: string, html: string, doc: Knowledge, generated: Source, evidence: Record<string, string>) {
        const target = join(dir, 'releases', tag);
        await mkdir(target, { recursive: true });
        await this.writeSource(dir, tag, html, generated);
        await this.writeKnowledge(dir, s, doc, tag, notes);
        await this.writeTests(dir, s);
        await writeFile(join(target, 'app.html'), html);
        await writeFile(join(target, 'RELEASE_NOTES.md'), notes + '\n');
        await writeFile(join(target, 'manifest.json'), JSON.stringify({ version, run: s.id, base: s.base, artifactHash: s.hash, evidenceSeal: s.evidenceSeal, evidenceHashes: evidence, tests: s.report!.results.length, approvedAt: new Date().toISOString() }, null, 2));
        await writeFile(join(target, 'SPECIFICATION.md'), doc.FUNCTIONAL_SPEC);
        await writeFile(join(target, 'APPROVED_REQUIREMENTS.json'), JSON.stringify(s.approvedRequirements ?? null));
        await writeFile(join(target, 'CONCEPT.json'), JSON.stringify(s.concepts?.[s.selected ?? 0] ?? null, null, 2));
        await writeFile(join(target, 'TEST_PLAN.json'), JSON.stringify(s.plan, null, 2));
        if(s.functionalPlan) await writeFile(join(target,'FUNCTIONAL_TEST_PLAN.json'),JSON.stringify(s.functionalPlan,null,2));
        await this.copyEvidence(target, s);
    }
    private async writeSource(dir: string, tag: string, html: string, generated: Source) {
        const modules = join(dir, 'src', 'modules', tag);
        await mkdir(modules, { recursive: true });
        await writeFile(join(dir, 'src', 'source.json'), JSON.stringify(generated, null, 2));
        for (const m of generated.modules)
            await writeFile(join(modules, m.name + '.js'), m.code);
        await writeFile(join(dir, 'src', 'index.html'), generated.html);
        await writeFile(join(dir, 'src', 'style.css'), generated.css);
        await writeFile(join(dir, 'dist', 'app.html'), html);
    }
    private async writeKnowledge(dir: string, s: RunState, doc: Knowledge, tag: string, notes: string) {
        for (const [name, value] of Object.entries(doc))
            await writeFile(join(dir, 'knowledge', name + '.md'), value + '\n');
        await writeFile(join(dir, 'knowledge', 'CHANGELOG.md'), (await this.optional(join(dir, 'knowledge', 'CHANGELOG.md'))) + `\n## ${tag}\n${notes}\n`);
        await writeFile(join(dir, 'knowledge', 'APPROVED_REQUIREMENTS.json'), JSON.stringify(s.approvedRequirements ?? null));
        await writeFile(join(dir, 'knowledge', 'REQUIREMENTS_HISTORY.md'), (await this.optional(join(dir, 'knowledge', 'REQUIREMENTS_HISTORY.md'))) + `\n## Freigegebener Auftrag ${tag}\n${s.request}\n`);
        await writeFile(join(dir, 'knowledge', 'AGENT_CONTEXT.md'), '# Projektregeln\n\nNur freigegebene Anforderungen umsetzen; Original schützen. Tests nicht abschwächen. Aktuelle Funktionsweise: knowledge/APPLICATION_BEHAVIOR.md; Spezifikation: knowledge/FUNCTIONAL_SPEC.md; Datenmodell: knowledge/DATA_MODEL.md; Geschäftsregeln: knowledge/BUSINESS_RULES.md; Architektur: knowledge/ARCHITECTURE.md. Tests: tests/TEST_CASES.json. Build: src/source.json.\n');
    }
    private async writeTests(dir: string, s: RunState) {
        if(s.functionalPlan) await writeFile(join(dir,'tests','FUNCTIONAL_TEST_PLAN.json'),JSON.stringify(s.functionalPlan,null,2));
        await writeFile(join(dir, 'tests', 'TEST_CASES.json'), JSON.stringify(s.plan, null, 2));
        await writeFile(join(dir, 'tests', 'TEST_PLAN.md'), '# Teststrategie\n\nVerbindliche Browserprüfungen mit gespeicherten Testfällen und reproduzierbaren Fixtures. Siehe TEST_CASES.json und Release-Nachweise.');
        await writeFile(join(dir, 'tests', 'COVERAGE_MATRIX.json'), JSON.stringify(s.plan!.requirements.map(r => ({ requirement: r.id, tests: s.plan!.cases.filter(c => caseRequirements(c).includes(r.id)).map(c => c.id) })), null, 2));
    }
    private async copyEvidence(target: string, s: RunState) {
        const evidence = join(target, 'evidence');
        await mkdir(evidence, { recursive: true });
        for (const f of await readdir(this.store.directory(s.projectId, s.id)))
            if (/^(baseline-|cycle-|knowledge\.json|state\.json|approved-test-plan\.json|approved-functional-plan\.json|functional-revision-|revision-[0-9]+-fixture-|test-import-meta-|approved-fixture-|architecture\.json|concepts\.json)/.test(f))
                await copyFile(join(this.store.directory(s.projectId, s.id), f), join(evidence, f));
    }
    private async optional(path: string) {
        try {
            return await readFile(path, 'utf8');
        }
        catch (e) {
            if ((e as NodeJS.ErrnoException).code === 'ENOENT')
                return '';
            throw e;
        }
    }
}
