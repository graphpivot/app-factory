export interface Concept {
    title: string;
    description: string;
    tradeoffs: string;
    prototype: string;
}
export interface Field {
    name: string;
    type: 'string' | 'integer' | 'number' | 'boolean' | 'date';
    min?: number;
    max?: number;
    values?: (string | number | boolean)[];
    unique?: boolean;
    reference?: {
        dataset: string;
        field: string;
    };
}
export interface Dataset {
    id: string;
    seed: number;
    count: number;
    fields: Field[];
    rows?: Record<string, unknown>[];
    profile?: 'valid' | 'invalid';
    expectedErrors?: string[];
    origin?: 'manual' | 'imported' | 'ai';
}
export interface Step {
    action: 'click' | 'fill' | 'select' | 'upload' | 'text' | 'value' | 'visible' | 'reload' | 'download' | 'overflow' | 'call' | 'healthy';
    selector?: string;
    locator?: { kind: 'role' | 'label' | 'testid'; name: string; role?: string };
    value?: string;
    dataset?: string;
    expected?: string;
    args?: unknown[];
}
export interface TestCase {
    id: string;
    requirement?: string; // legacy executable plans
    requirements?: string[];
    title: string;
    origin?: import('../testing/functional-plan.ts').FunctionalCase['origin'];
    logicalTargets?: (string | null)[];
    viewport?: 'desktop' | 'mobile';
    steps: Step[];
}
export interface TestPlan {
    requirements: {
        id: string;
        description: string;
    }[];
    datasets: Dataset[];
    cases: TestCase[];
}
export interface Module {
    name: string;
    code: string;
}
export interface Source {
    html: string;
    css: string;
    modules: Module[];
    imported?: boolean;
}
export interface TestResult {
    id: string;
    browser: string;
    status: 'passed' | 'failed';
    error?: string;
    failureKind?: 'binding' | 'assertion' | 'environment';
    screenshot?: string;
}
export interface TestReport {
    results: TestResult[];
    browsers: Record<string, string>;
    artifactHash: string;
}
export interface Knowledge {
    APPLICATION_BEHAVIOR: string;
    FUNCTIONAL_SPEC: string;
    DATA_MODEL: string;
    BUSINESS_RULES: string;
    ARCHITECTURE: string;
    DESIGN: string;
    KNOWN_ISSUES: string;
}
export interface RunState {
    id: string;
    projectId: string;
    status: string;
    base: string;
    request: string;
    mode: 'create' | 'modify' | 'test';
    maxCycles: number;
    concepts?: Concept[];
    proposedRequirements?: string;
    conceptRevision?: {
        sourceRunId: string;
        variant: number;
        instruction: string;
        requirementsDraft?: string;
    };
    approvedRequirements?: TestPlan['requirements'];
    evidenceSeal?: string;
    jobKind?: string;
    testDepth?: 'basic' | 'standard' | 'deep';
    functionalPlan?: import('../testing/functional-plan.ts').FunctionalPlan;
    functionalHash?: string;
    approvedFunctionalHash?: string;
    testReviewFeedback?: string;
    revision?: number;
    revisionDelta?: Record<string,string[]>;
    executionNamespace?: string;
    revisionRequest?: string;
    legacyRegression?: TestPlan;
    manualTestApproval?: boolean;
    testPlanHash?: string;
    approvedTestPlanHash?: string;
    selected?: number;
    plan?: TestPlan;
    baseline?: TestReport;
    report?: TestReport;
    cycle?: number;
    hash?: string;
    version?: string;
    releaseCommit?: string;
    error?: string;
    restoreFrom?: string;
    incomingCommit?: string;
    events: {
        at: string;
        message: string;
    }[];
}
export interface JsonProvider {
    generate<T>(task: string, input: unknown): Promise<T>;
}
export interface BrowserRunner {
    test(html: string, plan: TestPlan, datasets: Record<string, string>): Promise<TestReport>;
}
