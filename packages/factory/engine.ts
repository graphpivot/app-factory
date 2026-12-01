
    
  
            s.legacyRegression=baseline;
            if(baseline&&s.mode!=='test') s.baseline=await this.check(s,original,baseline,'baseline');
        }
        if(s.mode!=='test'&&!s.approvedRequirements)throw Error('Fachliche Anforderungsfreigabe fehlt.');
        const newPlan=await planner.create({...ctx,selected},s.approvedRequirements??[],depth,Boolean(s.manualTestApproval));
        const plan=s.legacyRegression?new RegressionCatalog().extend(newPlan,s.legacyRegression,s.approvedRequirements??[]):newPlan;
        await new PlanRevisions(this.store).save(s,plan,'Erste fachliche Teststrategie');
    }
    private async restore(s: RunState): Promise<void> {
        if (!s.restoreFrom || !/^v[0-9]+\.[0-9]+\.[0-9]+$/.test(s.restoreFrom))
            throw Error('Historische Version ungültig.');
        const dir = join(this.workspace.path(s.projectId), 'releases', s.restoreFrom);
        const html = await readFile(join(dir, 'app.html'), 'utf8');
        const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
        if (sha256(html) !== manifest.artifactHash)
            throw Error('Historischer Build beschädigt.');
        try {
            await new GitService().command(this.workspace.path(s.projectId), ['diff', '--quiet', 'refs/tags/' + s.restoreFrom, '--', 'releases/' + s.restoreFrom]);
        }
        catch {
            throw Error('Historischer Release-Ordner weicht vom Git-Tag ab.');
        }
        s.plan = JSON.parse(await readFile(join(dir, 'TEST_PLAN.json'), 'utf8')) as TestPlan;
        s.hash = sha256(html);
        s.cycle = 1;
        const historicState = JSON.parse(await readFile(join(dir, 'evidence', 'state.json'), 'utf8')) as RunState;
        if (manifest.evidenceHashes) {
            for (const [name, hash] of Object.entries(manifest.evidenceHashes)) {
                if (name === 'approvedRequirements' || name === 'approvedConcept')
                    continue;
                if (!/^[A-Za-z0-9_.-]+$/.test(name))
                    throw Error('Historisches Manifest ungültig.');
                const file = name === 'app.html' ? join(dir, name) : join(dir, 'evidence', name);
                if (sha256(await readFile(file)) !== hash)
                    throw Error('Historische Evidenz beschädigt: ' + name);
            }
            if (sha256(await readFile(join(dir, 'TEST_PLAN.json'))) !== manifest.evidenceHashes[`cycle-${historicState.cycle}-plan.json`])
                throw Error('Historische Tests weichen ab.');
        }
        s.testPlanHash = sha256(JSON.stringify(s.plan, null, 2));
        s.approvedTestPlanHash = s.testPlanHash;
        s.approvedRequirements = historicState.approvedRequirements;
        if(historicState.functionalPlan) {
            s.functionalPlan=historicState.functionalPlan;s.functionalHash=historicState.functionalHash;s.approvedFunctionalHash=historicState.approvedFunctionalHash;s.revision=historicState.revision;s.executionNamespace=historicState.executionNamespace;s.legacyRegression=historicState.legacyRegression;
            const functional=await readFile(join(dir,'evidence','approved-functional-plan.json'),'utf8');
            await this.store.file(s,'approved-functional-plan.json',functional);
            await this.store.file(s,`functional-revision-${s.revision}.json`,functional);
            await this.store.file(s,'cycle-1-bindings.json',await readFile(join(dir,'evidence',`cycle-${historicState.cycle}-bindings.json`),'utf8'));
        }
        s.concepts = historicState.concepts;
        s.selected = historicState.selected;
        await this.store.file(s, 'approved-test-plan.json', JSON.stringify(s.plan, null, 2));
        for (const [id, data] of Object.entries(new FixtureSet().generate(s.plan)))
            await this.store.file(s, 'approved-fixture-' + id + '.json', data);
        const generated = source(JSON.parse(await readFile(join(dir, 'evidence', `cycle-${historicState.cycle}-source.json`), 'utf8')));
        if (new SingleHtmlBuilder().build(generated) !== html)
            throw Error('Historischer Quellcode stimmt nicht überein.');
        await this.store.file(s, 'cycle-1-source.json', JSON.stringify(generated, null, 2));
        await this.store.file(s, 'app.html', html);
        await this.store.file(s, 'cycle-1.html', html);
        await this.store.event(s, 'testing', 'Historische Version wird erneut gegen ihre ursprünglichen Tests geprüft.');
        s.report = await this.check(s, html, s.plan, 'cycle-1');
        await this.store.save(s);
        await this.document(s, html);
        await this.checkpoint(s);
        if (passed(s.report, s.plan, s.hash)) {
            s.evidenceSeal = await new EvidenceValidator(this.store).seal(s);
            await this.store.event(s, 'review', 'Rollback geprüft. Neuere Funktionen können bewusst entfallen; neue Freigabe erforderlich.');
        }
        else
            await this.store.event(s, 'blocked', 'Historische Version besteht ihre ursprünglichen Tests nicht.');
    }
    private async previousSource(s: RunState): Promise<Source | undefined> {
        try {
            return source(JSON.parse(await readFile(join(this.workspace.path(s.projectId), 'src', 'source.json'), 'utf8')));
        }
        catch (e) {
            if ((e as NodeJS.ErrnoException).code === 'ENOENT')
                return undefined;
            throw e;
        }
    }
    private async previousPlan(s: RunState): Promise<TestPlan | undefined> {
        const currentHash = sha256(await this.existing(s));
        const tested = (await this.store.list(s.projectId)).find(r => r.id !== s.id && r.status === 'test_complete' && !r.incomingCommit && r.hash === currentHash && r.base===s.base && r.plan);
        const data = JSON.parse(await readFile(join(this.workspace.path(s.projectId), 'tests', 'TEST_CASES.json'), 'utf8'));
        const released = Array.isArray(data) && !data.length ? undefined : data as TestPlan;
        if (!tested?.plan) return released;
        if (!released) return tested.plan;
        // A confirmed current test-only catalog may revise cases, but not remove released requirements.
        if(tested.functionalPlan && tested.approvedFunctionalHash && released.requirements.every(r=>tested.plan!.requirements.some(x=>x.id===r.id&&x.description===r.description))) return tested.plan;
        const merge=<T extends {id:string}>(a:T[],b:T[]):T[]=>{const result=new Map(a.map(x=>[x.id,x]));for(const item of b){const known=result.get(item.id);if(known&&JSON.stringify(known)!==JSON.stringify(item))throw Error('Widersprüchlicher historischer Testkatalog: '+item.id);result.set(item.id,item);}return [...result.values()];};
        return {requirements:merge(released.requirements,tested.plan.requirements),datasets:merge(released.datasets,tested.plan.datasets),cases:merge(released.cases,tested.plan.cases)};
    }
    private async checkpoint(s: RunState): Promise<void> {
        const dir = this.store.directory(s.projectId, s.id), git = new GitService();
        try {
            await git.head(dir);
        }
        catch {
            await git.initialize(dir);
            return;
        }
        await git.checkpoint(dir, `Development cycle ${s.cycle ?? 0}`);
    }
    private async document(s: RunState, html: string): Promise<void> { await this.store.event(s, 'documenting', 'Funktionsweise und Spezifikation aktualisieren.'); const doc = knowledge(await this.ai.generate('Documentation Agent: JSON mit APPLICATION_BEHAVIOR, FUNCTIONAL_SPEC, DATA_MODEL, BUSINESS_RULES, ARCHITECTURE, DESIGN, KNOWN_ISSUES (Markdown-Strings). Beschreibe ausschließlich tatsächliche Funktionen anhand des Codes; kennzeichne ungetestete Aussagen. Testergebnisse sind die vorliegenden Nachweise, erfinde keine.', { request: s.request, html, functionalPlan:s.functionalPlan, plan: s.plan, report: s.report && { ...s.report, results: s.report.results.map(({ screenshot, ...r }) => r) }, baseline: s.baseline?.results.map(({ screenshot, ...r }) => r) })); await this.store.file(s, 'knowledge.json', JSON.stringify(doc, null, 2)); }
}

