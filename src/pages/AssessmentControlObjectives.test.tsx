// @vitest-environment jsdom
//
// Assessment-look control objectives (step 2): sidenav + four subroutes.
// Targeted tests mocking fetch, mirroring the existing qualification/control
// objective page tests.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, type ReactNode } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import {
    AssessmentControlObjectivesAssessments,
    AssessmentObjectiveCataloguePage,
    AssessmentObjectiveProfilesPage,
    AssessmentObjectiveSetsPage,
} from './AssessmentControlObjectives';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const ui = vi.hoisted(() => ({ assessmentShell: true }));

vi.mock('../context/ProjectContext', () => ({
    useProject: () => ({
        projectUUID: 'p1',
        setProjectUUID: () => {},
        projectName: 'demo',
        setProjectName: () => {},
        fileUploadingPids: new Set<string>(),
        addFileUploadingPid: () => {},
        removeFileUploadingPid: () => {},
    }),
}));

vi.mock('../context/UiModeContext', () => ({
    useUiMode: () => ({
        mode: ui.assessmentShell ? 'guided' : 'classic',
        uiProfile: ui.assessmentShell ? 'assessment' : 'app',
        assessmentMode: ui.assessmentShell ? 'compliance' : 'runner',
        assessmentShell: ui.assessmentShell,
        complianceFlow: ui.assessmentShell,
        projectId: 'p1',
        setMode: () => {},
    }),
}));

type Risk = {
    pid: string;
    position: number;
    name: string;
    airo_text: string;
    impact: number | null;
    likelihood: number | null;
    rating: number;
    comment: string;
    version: number;
};
type Mapping = {
    pid: string;
    risk_pid: string;
    objective_id: string;
    quote: string;
    rationale: string;
    source: string;
};
type CatalogueItem = {
    id: string;
    macro_requirement: string;
    legal_basis: string;
    sub_requirement_label: string;
    text: string;
    assessment_mode: string;
    standards_grounding?: string;
    grounding_tier_flag?: string;
    custom?: boolean;
};
type SetRow = {
    objective_id: string;
    macro_requirement: string;
    text: string;
    legal_basis: string;
    sub_requirement_label: string;
    assessment_mode: string;
    target: string;
    standards_grounding: string;
    grounding_tier_flag: string;
    notes: string;
};
type SetVersion = {
    number: number;
    objectives: SetRow[];
    created_by: string;
    created_at: string;
};
type ObjSet = {
    pid: string;
    name: string;
    code_prefix: string;
    draft: SetRow[];
    published_version: number | null;
    versions: SetVersion[];
};
type BuiltinProfiles = {
    profiles: {
        key: string;
        name: string;
        description: string;
        objectives: string[];
    }[];
    current: string;
    current_name: string;
    selected: string[];
};
type Profile = {
    pid?: string | null;
    name?: string;
    profile_key?: string;
    objectives?: string[];
    key_objectives?: string[];
};

let risks: Risk[];
let mappings: Mapping[];
let catalogue: CatalogueItem[];
let profile: Profile | null;
let profilesInfo: BuiltinProfiles;
let prioritiesBase: {
    objective_id: string;
    score: number;
    top_rating: number;
    rank: number;
    key_default: boolean;
    risk_ids: string[];
    reasons: string[];
}[];
let sets: ObjSet[];
let cardHasRisks: boolean;
let cardRisks: Risk[];
let ratingError: { status: number; detail: string } | null;
let calls: { url: string; method: string; body: unknown }[];

function makeRisk(overrides: Partial<Risk> = {}): Risk {
    return {
        pid: 'r1',
        position: 1,
        name: 'Poisoned training data',
        airo_text: 'The data is tainted → the model is wrong',
        impact: 3,
        likelihood: 4,
        rating: 12,
        comment: '',
        version: 1,
        ...overrides,
    };
}

function makeRow(overrides: Partial<SetRow> = {}): SetRow {
    return {
        objective_id: 'BNK1',
        macro_requirement: 'REQ1 Human Agency and Oversight',
        text: 'Every model change is approved.',
        legal_basis: 'AI Act Art. 9',
        sub_requirement_label: 'Model change approval',
        assessment_mode: 'Control',
        target: '',
        standards_grounding: '',
        grounding_tier_flag: '',
        notes: '',
        ...overrides,
    };
}

function resetState() {
    risks = [
        makeRisk(),
        makeRisk({
            pid: 'r2',
            position: 2,
            name: 'Biased referrals',
            airo_text: '',
            impact: null,
            likelihood: null,
            rating: 0,
            version: 0,
        }),
    ];
    mappings = [
        { pid: 'm1', risk_pid: 'r1', objective_id: 'O1', quote: '', rationale: '', source: 'person' },
        { pid: 'm2', risk_pid: 'r2', objective_id: 'O2', quote: '', rationale: '', source: 'person' },
    ];
    catalogue = [
        {
            id: 'O1',
            macro_requirement: 'REQ1 Human Agency and Oversight',
            legal_basis: 'Art 14',
            sub_requirement_label: 'Human oversight',
            text: 'Human oversight objective',
            assessment_mode: 'Control',
        },
        {
            id: 'O2',
            macro_requirement: 'REQ5 Fairness',
            legal_basis: 'Art 10',
            sub_requirement_label: 'Fair training data',
            text: 'Fair training data objective',
            assessment_mode: 'Test',
        },
        {
            id: 'O3',
            macro_requirement: 'REQ1 Human Agency and Oversight',
            legal_basis: 'Art 15',
            sub_requirement_label: 'Accuracy checks',
            text: 'Accuracy checks objective',
            assessment_mode: 'Control',
        },
    ];
    profile = {
        pid: 'prof1',
        name: '',
        profile_key: 'fairness-oversight',
        objectives: ['O1', 'O2'],
        key_objectives: ['O1'],
    };
    profilesInfo = {
        profiles: [
            {
                key: 'fairness-oversight',
                name: 'Fairness and oversight',
                description: 'the fairness and oversight dimensions',
                objectives: ['O1', 'O2'],
            },
            {
                key: 'full-ai-act',
                name: 'Full AI Act',
                description: 'every objective',
                objectives: ['O1', 'O2', 'O3'],
            },
        ],
        current: 'fairness-oversight',
        current_name: 'Fairness and oversight',
        selected: ['O1', 'O2'],
    };
    prioritiesBase = [
        {
            objective_id: 'O1',
            score: 20,
            top_rating: 25,
            rank: 1,
            key_default: true,
            risk_ids: ['r1'],
            reasons: ['mitigates 1 risk rated 12 (High): score 12'],
        },
        {
            objective_id: 'O2',
            score: 8,
            top_rating: 9,
            rank: 2,
            key_default: false,
            risk_ids: ['r2'],
            reasons: ['mitigates 1 risk rated 8 (Medium): score 8'],
        },
        {
            objective_id: 'O3',
            score: 0,
            top_rating: 0,
            rank: 3,
            key_default: false,
            risk_ids: [],
            reasons: ['no linked risk yet'],
        },
    ];
    sets = [];
    cardHasRisks = true;
    cardRisks = [makeRisk()];
    ratingError = null;
    calls = [];
}
resetState();

function jsonResponse(payload: unknown, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => payload,
    };
}

function qualificationsPayload() {
    return [
        {
            pid: 'q1',
            questionnaire_id: 'qn1',
            answers: { systemName: 'Noa', systemVersion: '0.1.0' },
            system_card: {
                view: {
                    risks: cardHasRisks ? [{ id: 'risk-1' }] : [],
                    counts: { risks: cardHasRisks ? 1 : 0 },
                },
            },
            status: 'completed',
            system_version: {
                pid: 'sv1',
                project_id: 'p1',
                number: 1,
                revision: 1,
                name: 'Noa',
                version: '0.1.0',
                provider: 'LIST',
                description: '',
                created_at: '2026-12-17T10:00:00Z',
                created_by: 'alice',
            },
        },
    ];
}

function profilesPayload(): BuiltinProfiles {
    const currentKey = profile?.profile_key || 'fairness-oversight';
    const preset =
        profilesInfo.profiles.find((p) => p.key === currentKey) ?? profilesInfo.profiles[0];
    return {
        profiles: profilesInfo.profiles,
        current: currentKey,
        current_name: preset?.name ?? '',
        selected: profile?.objectives ?? preset?.objectives ?? [],
    };
}

function matrixPayload() {
    const manual = profile?.key_objectives ?? [];
    const keys =
        manual.length > 0
            ? manual
            : prioritiesBase.filter((p) => p.key_default).map((p) => p.objective_id);
    return {
        priorities: prioritiesBase.map((p) => ({
            ...p,
            key: keys.includes(p.objective_id),
        })),
        risks,
        mappings,
    };
}

let nextId = 3;
function nextPid(prefix: string) {
    nextId += 1;
    return `${prefix}${nextId}`;
}

function handleFetch(url: string, init?: RequestInit): Promise<unknown> {
    const method = init?.method ?? 'GET';
    const body =
        typeof init?.body === 'string' && init.body !== '' ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, body });

    if (method === 'POST' && url.includes('/control-objectives/risks/from-card')) {
        risks = cardRisks.map((r, i) => ({ ...r, pid: r.pid || `r-imp-${i + 1}`, position: i + 1 }));
        return Promise.resolve(jsonResponse({ created: risks, updated: [] }));
    }
    if (method === 'POST' && /\/control-objectives\/risks\/[^/]+\/mappings$/.test(url)) {
        const riskPid = url.split('/risks/')[1].split('/')[0];
        if (mappings.some((m) => m.risk_pid === riskPid && m.objective_id === body.objective_id)) {
            return Promise.resolve(jsonResponse({ detail: 'already linked' }, 409));
        }
        const created: Mapping = {
            pid: nextPid('m'),
            risk_pid: riskPid,
            objective_id: body.objective_id,
            quote: body.quote ?? '',
            rationale: body.rationale ?? '',
            source: 'person',
        };
        mappings = [...mappings, created];
        return Promise.resolve(jsonResponse(created));
    }
    if (method === 'DELETE' && url.includes('/control-objectives/mappings/')) {
        const mapPid = url.split('/mappings/')[1];
        mappings = mappings.filter((m) => m.pid !== mapPid);
        return Promise.resolve(jsonResponse(undefined, 204));
    }
    if (method === 'PATCH' && /\/control-objectives\/risks\/[^/]+\/rating$/.test(url)) {
        if (ratingError) {
            return Promise.resolve(jsonResponse({ detail: ratingError.detail }, ratingError.status));
        }
        const riskPid = url.split('/risks/')[1].split('/')[0];
        const risk = risks.find((r) => r.pid === riskPid);
        if (!risk) return Promise.resolve(jsonResponse({ detail: 'no such risk' }, 404));
        risk.impact = body.impact ?? null;
        risk.likelihood = body.likelihood ?? null;
        if (body.comment) risk.comment = body.comment;
        risk.rating =
            risk.impact != null && risk.likelihood != null ? risk.impact * risk.likelihood : 0;
        risk.version = (risk.version ?? 0) + 1;
        return Promise.resolve(jsonResponse({ ...risk }));
    }
    if (method === 'GET' && url.endsWith('/control-objectives/risks')) {
        return Promise.resolve(jsonResponse(risks));
    }
    if (method === 'GET' && url.endsWith('/control-objectives/mappings')) {
        return Promise.resolve(jsonResponse(mappings));
    }
    if (method === 'GET' && url.endsWith('/control-objectives/matrix')) {
        return Promise.resolve(jsonResponse(matrixPayload()));
    }
    if (method === 'GET' && url.endsWith('/control-objectives/profiles')) {
        return Promise.resolve(jsonResponse(profilesPayload()));
    }
    if (method === 'GET' && url.endsWith('/control-objectives/profile')) {
        return Promise.resolve(jsonResponse(profile));
    }
    if (method === 'PUT' && url.endsWith('/control-objectives/profile')) {
        const preset = body.profile_key
            ? profilesInfo.profiles.find((p) => p.key === body.profile_key)
            : undefined;
        profile = {
            ...(profile ?? {}),
            ...body,
            pid: profile?.pid ?? 'prof1',
            profile_key: body.profile_key ?? '',
            name: body.name ?? '',
            objectives: preset ? [...preset.objectives] : (body.objectives ?? []),
            key_objectives: body.key_objectives ?? [],
        };
        return Promise.resolve(jsonResponse(profile));
    }
    if (method === 'DELETE' && url.endsWith('/control-objectives/profile/keys')) {
        profile = { ...(profile ?? {}), key_objectives: [] };
        return Promise.resolve(jsonResponse(profile));
    }
    if (method === 'GET' && url.endsWith('/control-objectives/catalogue')) {
        return Promise.resolve(jsonResponse(catalogue));
    }
    if (method === 'POST' && url.endsWith('/control-objectives/catalogue')) {
        if (catalogue.some((c) => c.id.toLowerCase() === body.objective_id.toLowerCase())) {
            return Promise.resolve(jsonResponse({ detail: 'already exists' }, 409));
        }
        const created: CatalogueItem = {
            id: body.objective_id,
            macro_requirement: body.macro_requirement,
            legal_basis: body.legal_basis ?? '',
            sub_requirement_label: body.sub_requirement_label ?? '',
            text: body.text ?? '',
            assessment_mode: body.assessment_mode ?? '',
            standards_grounding: body.standards_grounding ?? '',
            grounding_tier_flag: body.grounding_tier_flag ?? '',
            custom: true,
        };
        catalogue = [...catalogue, created];
        return Promise.resolve(jsonResponse(created));
    }
    if (
        (method === 'PUT' || method === 'DELETE') &&
        url.includes('/control-objectives/catalogue/')
    ) {
        const id = decodeURIComponent(url.split('/catalogue/')[1]);
        const existing = catalogue.find((c) => c.id === id);
        if (!existing) return Promise.resolve(jsonResponse({ detail: 'not found' }, 404));
        if (method === 'DELETE') {
            catalogue = catalogue.filter((c) => c.id !== id);
            return Promise.resolve(jsonResponse(undefined, 204));
        }
        const updated: CatalogueItem = {
            ...existing,
            ...body,
            id: body.objective_id ?? existing.id,
            custom: true,
        };
        catalogue = catalogue.map((c) => (c.id === id ? updated : c));
        return Promise.resolve(jsonResponse(updated));
    }
    if (method === 'GET' && url.endsWith('/objective-sets')) {
        return Promise.resolve(jsonResponse(sets));
    }
    if (method === 'POST' && url.endsWith('/objective-sets')) {
        const created: ObjSet = {
            pid: nextPid('s'),
            name: body.name,
            code_prefix: body.code_prefix ?? '',
            draft: body.draft ?? [],
            published_version: null,
            versions: [],
        };
        sets = [...sets, created];
        return Promise.resolve(jsonResponse(created));
    }
    if (method === 'POST' && /\/objective-sets\/[^/]+\/publish$/.test(url)) {
        const setPid = url.split('/objective-sets/')[1].split('/')[0];
        const set = sets.find((s) => s.pid === setPid);
        if (!set) return Promise.resolve(jsonResponse({ detail: 'not found' }, 404));
        if (set.draft.length === 0) {
            return Promise.resolve(jsonResponse({ detail: 'draft is empty' }, 400));
        }
        const number = (set.published_version ?? 0) + 1;
        set.versions = [
            ...set.versions,
            {
                number,
                objectives: set.draft.map((r) => ({ ...r })),
                created_by: 'alice',
                created_at: '2026-12-17T15:00:00Z',
            },
        ];
        set.published_version = number;
        sets = [...sets];
        return Promise.resolve(jsonResponse({ ...set }));
    }
    if (method === 'GET' && /\/objective-sets\/[^/]+\/diff/.test(url)) {
        const setPid = url.split('/objective-sets/')[1].split('/')[0];
        const set = sets.find((s) => s.pid === setPid);
        return Promise.resolve(
            jsonResponse({
                from_version: set?.published_version ?? null,
                to_version: null,
                added: set?.published_version ? ['BNK2'] : [],
                removed: [],
                changed: [],
                unchanged: [],
            }),
        );
    }
    if (method === 'POST' && /\/objective-sets\/[^/]+\/apply$/.test(url)) {
        const setPid = url.split('/objective-sets/')[1].split('/')[0];
        const set = sets.find((s) => s.pid === setPid);
        const number = body?.number ?? set?.published_version;
        const version = set?.versions.find((v) => v.number === number);
        const rows = version?.objectives ?? [];
        for (const row of rows) {
            if (!catalogue.some((c) => c.id === row.objective_id)) {
                catalogue = [
                    ...catalogue,
                    {
                        id: row.objective_id,
                        macro_requirement: row.macro_requirement,
                        legal_basis: row.legal_basis,
                        sub_requirement_label: row.sub_requirement_label,
                        text: row.text,
                        assessment_mode: row.assessment_mode || 'Control',
                        custom: true,
                    },
                ];
            }
        }
        const appliedObjs = rows.map((r) => r.objective_id);
        if (profile) {
            profile = {
                ...profile,
                objectives: Array.from(new Set([...(profile.objectives ?? []), ...appliedObjs])),
            };
        }
        return Promise.resolve(
            jsonResponse({
                version: number ?? 1,
                objectives: appliedObjs,
                created: appliedObjs,
                updated: [],
            }),
        );
    }
    if (method === 'PUT' && /\/objective-sets\/[^/]+$/.test(url)) {
        const setPid = url.split('/objective-sets/')[1];
        const set = sets.find((s) => s.pid === setPid);
        if (!set) return Promise.resolve(jsonResponse({ detail: 'not found' }, 404));
        set.name = body.name ?? set.name;
        set.code_prefix = body.code_prefix ?? set.code_prefix;
        set.draft = body.draft ?? set.draft;
        sets = [...sets];
        return Promise.resolve(jsonResponse({ ...set }));
    }
    if (method === 'DELETE' && /\/objective-sets\/[^/]+$/.test(url)) {
        const setPid = url.split('/objective-sets/')[1];
        sets = sets.filter((s) => s.pid !== setPid);
        return Promise.resolve(jsonResponse(undefined, 204));
    }
    if (method === 'GET' && url.endsWith('/projects/p1/qualification')) {
        return Promise.resolve(jsonResponse(qualificationsPayload()));
    }
    if (method === 'POST' && url.includes('/risks/mappings/suggest')) {
        return Promise.resolve(
            jsonResponse({
                attempts: 1,
                created: [
                    { pid: 'm-ai', risk_pid: 'r1', objective_id: 'O2', quote: 'q', rationale: '', source: 'ai' },
                ],
                dropped: [],
            }),
        );
    }
    throw new Error(`unexpected fetch: ${method} ${url}`);
}

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    ui.assessmentShell = true;
    resetState();
    nextId = 3;
    if (!('ResizeObserver' in globalThis)) {
        vi.stubGlobal(
            'ResizeObserver',
            class {
                observe() {}
                unobserve() {}
                disconnect() {}
            },
        );
    }
    vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string, init?: RequestInit) => handleFetch(url, init)),
    );
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
    window.confirm = () => true;
    vi.unstubAllGlobals();
});

async function flush(rounds = 8) {
    for (let i = 0; i < rounds; i += 1) {
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
    }
}

type Kind = 'assessments' | 'catalogue' | 'sets' | 'profiles';

const ROUTES: Record<Kind, { path: string; pattern: string; element: ReactNode }> = {
    assessments: {
        path: '/projects/demo/control-objectives',
        pattern: '/projects/:project_name/control-objectives',
        element: <AssessmentControlObjectivesAssessments />,
    },
    catalogue: {
        path: '/projects/demo/control-objectives/catalogue',
        pattern: '/projects/:project_name/control-objectives/catalogue',
        element: <AssessmentObjectiveCataloguePage />,
    },
    sets: {
        path: '/projects/demo/control-objectives/sets',
        pattern: '/projects/:project_name/control-objectives/sets',
        element: <AssessmentObjectiveSetsPage />,
    },
    profiles: {
        path: '/projects/demo/control-objectives/profiles',
        pattern: '/projects/:project_name/control-objectives/profiles',
        element: <AssessmentObjectiveProfilesPage />,
    },
};

async function mount(kind: Kind) {
    const route = ROUTES[kind];
    await act(async () => {
        root.render(
            <MemoryRouter initialEntries={[route.path]}>
                <Routes>
                    <Route path={route.pattern} element={route.element} />
                </Routes>
            </MemoryRouter>,
        );
    });
    await flush();
}

async function remount(kind: Kind) {
    await act(async () => root.unmount());
    root = createRoot(container);
    await mount(kind);
}

function bodyText(): string {
    return document.body.textContent ?? '';
}

function button(label: string): HTMLButtonElement {
    const found = Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
        (b.textContent ?? '').trim().includes(label),
    );
    if (!found) throw new Error(`button not found: ${label}`);
    return found;
}

function buttonExact(label: string): HTMLButtonElement {
    const found = Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(
        (b) => (b.textContent ?? '').trim() === label,
    );
    if (!found) throw new Error(`button not found exactly: ${label}`);
    return found;
}

function aria(label: string): HTMLElement {
    const el = document.querySelector(`[aria-label="${label}"]`);
    if (!el) throw new Error(`aria element not found: ${label}`);
    return el as HTMLElement;
}

async function typeInto(el: HTMLElement, value: string) {
    const tag = el.tagName;
    const proto =
        tag === 'TEXTAREA'
            ? window.HTMLTextAreaElement.prototype
            : tag === 'SELECT'
              ? window.HTMLSelectElement.prototype
              : window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
    await act(async () => {
        el.dispatchEvent(new Event(tag === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    });
}

async function click(el: HTMLElement) {
    await act(async () => {
        el.click();
    });
    await flush(6);
}

describe('Assessment control objectives — frame and navigation', () => {
    it('renders the four sidenav links and marks the active route', async () => {
        await mount('assessments');
        const nav = document.querySelector('.assessment-co-nav');
        expect(nav).toBeTruthy();
        const links = Array.from(nav!.querySelectorAll('a'));
        expect(links.map((a) => (a.textContent ?? '').trim())).toEqual([
            'Assessments',
            'Objective catalogue',
            'Custom objective sets',
            'Objective profiles',
        ]);
        expect(links.map((a) => a.getAttribute('href'))).toEqual([
            '/projects/demo/control-objectives',
            '/projects/demo/control-objectives/catalogue',
            '/projects/demo/control-objectives/sets',
            '/projects/demo/control-objectives/profiles',
        ]);
        expect(bodyText()).toContain('Step 2 · Control objectives');
        expect(bodyText()).toContain('Control objectives');
        expect(nav!.querySelector('a.is-active')?.textContent).toBe('Assessments');
        expect(nav!.querySelector('a.is-active')?.getAttribute('aria-current')).toBe('page');
    });

    it('loads each subroute directly with its own active nav item', async () => {
        const cases: { kind: Kind; active: string; text: string }[] = [
            { kind: 'catalogue', active: 'Objective catalogue', text: 'Objective catalogue' },
            { kind: 'sets', active: 'Custom objective sets', text: 'Custom objective sets' },
            { kind: 'profiles', active: 'Objective profiles', text: 'Objective profiles' },
        ];
        for (const c of cases) {
            await remount(c.kind);
            const active = document.querySelector('.assessment-co-nav a.is-active');
            expect(active?.textContent).toBe(c.active);
            expect(active?.getAttribute('aria-current')).toBe('page');
            expect(bodyText()).toContain(c.text);
        }
    });

    it('renders the existing app-profile page unchanged without the new sidenav', async () => {
        ui.assessmentShell = false;
        await mount('assessments');
        expect(document.querySelector('.assessment-co-nav')).toBeNull();
        expect(document.querySelector('.assessment-section-nav')).toBeNull();
        expect(document.querySelector('.assessment-page')).toBeNull();
        expect(bodyText()).toContain('Control objectives');
        expect(bodyText()).toContain('Explore catalogue');
    });
});

describe('Assessment control objectives — Assessments workbench', () => {
    it('auto-imports risks from the saved AI card when the register is empty', async () => {
        risks = [];
        mappings = [];
        cardHasRisks = true;
        cardRisks = [
            makeRisk({
                pid: '',
                impact: 3,
                likelihood: 4,
                rating: 12,
                name: 'Card risk from Noa',
            }),
        ];
        await mount('assessments');
        expect(
            calls.some(
                (c) =>
                    c.method === 'POST' && c.url.endsWith('/control-objectives/risks/from-card'),
            ),
        ).toBe(true);
        expect(bodyText()).toContain('Card risk from Noa');
        expect(bodyText()).toContain('1 of 1 rated');
        expect(bodyText()).toContain('12 · High');
        expect(bodyText()).toContain('Risks loaded from the saved AI card.');
        expect(bodyText()).toContain('Noa · AI card v1 · release 0.1.0');
        expect(bodyText()).toContain('Fairness and oversight');
    });

    it('shows an honest empty state pointing to Qualification when there are no risks', async () => {
        risks = [];
        mappings = [];
        cardHasRisks = false;
        await mount('assessments');
        expect(
            calls.some(
                (c) =>
                    c.method === 'POST' && c.url.endsWith('/control-objectives/risks/from-card'),
            ),
        ).toBe(false);
        expect(bodyText()).toContain('No risks to assess yet');
        expect(bodyText()).toContain('Go to Step 1, Qualification');
    });

    it('shows risks, computes the level and saves changed ratings via PATCH', async () => {
        await mount('assessments');
        expect(bodyText()).toContain('Poisoned training data');
        expect(bodyText()).toContain('Biased referrals');
        expect(bodyText()).toContain('1 of 2 rated');
        expect(bodyText()).toContain('12 · High');
        expect(bodyText()).toContain('Risk details (from the AI card)');
        expect(bodyText()).toContain('The data is tainted → the model is wrong');

        const save = buttonExact('Save the ratings');
        expect(save.disabled).toBe(true);

        await typeInto(aria('Impact of Biased referrals'), '4');
        await typeInto(aria('Likelihood of Biased referrals'), '5');
        await typeInto(aria('Rationale for Biased referrals'), 'High reach and severe harm');
        expect(bodyText()).toContain('20 · Critical');
        expect(bodyText()).toContain('2 of 2 rated');
        expect(save.disabled).toBe(false);

        await click(save);
        const patch = calls.find(
            (c) =>
                c.method === 'PATCH' &&
                c.url.endsWith('/control-objectives/risks/r2/rating'),
        );
        expect(patch?.body).toEqual({
            impact: 4,
            likelihood: 5,
            comment: 'High reach and severe harm',
        });
        expect(bodyText()).toContain('Ratings saved.');
        const savedRisk = risks.find((r) => r.pid === 'r2');
        expect(savedRisk?.impact).toBe(4);
        expect(savedRisk?.likelihood).toBe(5);
        expect(savedRisk?.comment).toBe('High reach and severe harm');
    });

    it('shows an inline error when saving ratings fails', async () => {
        await mount('assessments');
        ratingError = { status: 400, detail: 'the rationale must be at most 1000 characters' };
        await typeInto(aria('Impact of Biased referrals'), '2');
        await click(buttonExact('Save the ratings'));
        expect(bodyText()).toContain('request failed: 400');
    });

    it('links and unlinks an objective via POST/DELETE mapping', async () => {
        await mount('assessments');
        await typeInto(aria('Link objective to Poisoned training data'), 'O2');
        await click(buttonExact('Link'));
        const post = calls.find(
            (c) =>
                c.method === 'POST' &&
                c.url.endsWith('/control-objectives/risks/r1/mappings'),
        );
        expect(post?.body).toEqual({ objective_id: 'O2' });
        expect(
            mappings.some((m) => m.risk_pid === 'r1' && m.objective_id === 'O2'),
        ).toBe(true);
        const linkedMapping = mappings.find(
            (m) => m.risk_pid === 'r1' && m.objective_id === 'O2',
        )!;
        expect(
            document.querySelector('[aria-label="Unlink O2 from Poisoned training data"]'),
        ).toBeTruthy();

        await click(aria('Unlink O2 from Poisoned training data'));
        expect(
            calls.some(
                (c) =>
                    c.method === 'DELETE' &&
                    c.url.endsWith(`/control-objectives/mappings/${linkedMapping.pid}`),
            ),
        ).toBe(true);
        expect(
            mappings.some((m) => m.risk_pid === 'r1' && m.objective_id === 'O2'),
        ).toBe(false);
    });

    it('clicking an objective shows details and toggling priority calls PUT profile', async () => {
        await mount('assessments');
        await click(aria('Open objective O1'));
        expect(bodyText()).toContain('Human oversight objective');
        expect(bodyText()).toContain('Human oversight');
        expect(bodyText()).toContain('Priority score');
        expect(bodyText()).toContain('20 (sum of the risk levels of its 1 risk)');
        expect(bodyText()).toContain('mitigates 1 risk rated 12 (High): score 12');

        await click(aria('Open objective O2'));
        expect(bodyText()).toContain('Fair training data objective');
        const priority = aria('Priority objective') as HTMLInputElement;
        expect(priority.checked).toBe(false);
        await click(priority);
        const put = calls.filter(
            (c) => c.method === 'PUT' && c.url.endsWith('/control-objectives/profile'),
        );
        const lastPut = put[put.length - 1];
        expect(lastPut?.body).toEqual({ objectives: ['O1', 'O2'], key_objectives: ['O1', 'O2'] });
        expect(bodyText()).toContain('Priority choices saved.');
        expect((aria('Priority objective') as HTMLInputElement).checked).toBe(true);
    });

    it('reloads risks from the AI card on request and keeps ratings/links', async () => {
        await mount('assessments');
        await click(buttonExact('Reload risks from the AI card'));
        expect(
            calls.some(
                (c) =>
                    c.method === 'POST' && c.url.endsWith('/control-objectives/risks/from-card'),
            ),
        ).toBe(true);
        expect(bodyText()).toContain('Risks reloaded from the AI card. Ratings and links are kept.');
    });

    it('runs Suggest with AI and Undo priority choices through the existing helpers', async () => {
        await mount('assessments');
        await click(buttonExact('Suggest with AI'));
        expect(
            calls.some(
                (c) =>
                    c.method === 'POST' && c.url.endsWith('/risks/mappings/suggest'),
            ),
        ).toBe(true);
        expect(bodyText()).toContain('Linked 1 in 1 attempt.');
        await click(buttonExact('Undo priority choices'));
        expect(
            calls.some(
                (c) =>
                    c.method === 'DELETE' &&
                    c.url.endsWith('/control-objectives/profile/keys'),
            ),
        ).toBe(true);
    });
});

describe('Assessment control objectives — Objective catalogue', () => {
    it('browses, searches and filters the catalogue by dimension', async () => {
        await mount('catalogue');
        expect(document.querySelector('.assessment-co-nav a.is-active')?.textContent).toBe(
            'Objective catalogue',
        );
        expect(bodyText()).toContain('Objective catalogue');
        expect(bodyText()).toContain('3');
        expect(bodyText()).toContain('2');
        expect(bodyText()).toContain('REQ1 Human Agency and Oversight');
        expect(bodyText()).toContain('REQ5 Fairness');
        expect(bodyText()).toContain('Human oversight objective');
        expect(bodyText()).toContain('Art 14');
        expect(bodyText()).toContain('Control');
        expect(document.querySelectorAll('.assessment-co-row').length).toBe(3);

        await typeInto(aria('Search objectives'), 'training');
        expect(bodyText()).toContain('Showing 1 of 3 objectives');
        expect(document.querySelectorAll('.assessment-co-row').length).toBe(1);
        expect(bodyText()).toContain('Fair training data objective');

        await typeInto(aria('Search objectives'), '');
        await typeInto(aria('Dimension'), 'REQ5 Fairness');
        expect(document.querySelectorAll('.assessment-co-row').length).toBe(1);
        expect(bodyText()).toContain('Fair training data objective');
    });

    it('adds, edits and deletes a project-custom objective', async () => {
        await mount('catalogue');
        await click(buttonExact('Add objective'));
        expect((aria('Objective ID') as HTMLInputElement).value).toBe('O4');
        await typeInto(aria('Objective ID'), 'O4');
        await typeInto(aria('Macro requirement'), 'REQ9 Project policies');
        await typeInto(aria('Sub-requirement label'), 'Custom check');
        await typeInto(aria('Objective text'), 'A project-specific control objective.');
        await typeInto(aria('Legal basis'), 'Internal policy 7');
        await typeInto(aria('Assessment mode'), 'Test');
        await click(buttonExact('Save objective'));

        const post = calls.find(
            (c) =>
                c.method === 'POST' && c.url.endsWith('/control-objectives/catalogue'),
        );
        expect(post?.body).toMatchObject({
            objective_id: 'O4',
            macro_requirement: 'REQ9 Project policies',
            sub_requirement_label: 'Custom check',
            text: 'A project-specific control objective.',
            legal_basis: 'Internal policy 7',
            assessment_mode: 'Test',
        });
        expect(bodyText()).toContain('A project-specific control objective.');
        expect(bodyText()).toContain('custom');
        expect(document.querySelector('[aria-label="Edit O4"]')).toBeTruthy();
        expect(document.querySelector('[aria-label="Delete O4"]')).toBeTruthy();

        await click(aria('Edit O4'));
        await typeInto(aria('Objective text'), 'Updated project control objective.');
        await click(buttonExact('Save objective'));
        const put = calls.find(
            (c) => c.method === 'PUT' && c.url.endsWith('/control-objectives/catalogue/O4'),
        );
        expect((put?.body as { text?: string })?.text).toBe('Updated project control objective.');
        expect(bodyText()).toContain('Updated project control objective.');

        await click(aria('Delete O4'));
        expect(
            calls.some(
                (c) =>
                    c.method === 'DELETE' &&
                    c.url.endsWith('/control-objectives/catalogue/O4'),
            ),
        ).toBe(true);
        expect(document.querySelector('[aria-label="Delete O4"]')).toBeNull();
        expect(catalogue.some((c) => c.id === 'O4')).toBe(false);
    });
});

describe('Assessment control objectives — Custom objective sets', () => {
    it('creates a set, adds a row, publishes, diffs, applies and deletes it', async () => {
        window.confirm = vi.fn(() => true);
        await mount('sets');
        expect(document.querySelector('.assessment-co-nav a.is-active')?.textContent).toBe(
            'Custom objective sets',
        );
        await typeInto(aria('Set name'), 'Bank policies');
        await typeInto(aria('Code prefix'), 'bnk');
        expect((aria('Code prefix') as HTMLInputElement).value).toBe('BNK');
        await click(buttonExact('Create set'));

        const post = calls.find(
            (c) => c.method === 'POST' && c.url.endsWith('/objective-sets'),
        );
        expect(post?.body).toEqual({ name: 'Bank policies', code_prefix: 'BNK', draft: [] });
        expect(sets.length).toBe(1);
        expect(document.querySelector('[data-testid="set-detail"]')).toBeTruthy();
        expect(buttonExact('Apply published version').disabled).toBe(true);
        expect(buttonExact('Publish version 1').disabled).toBe(true);

        await click(buttonExact('Add a row'));
        expect((aria('Row objective ID') as HTMLInputElement).value).toBe('BNK1');
        await typeInto(aria('Row macro requirement'), 'REQ1 Human Agency and Oversight');
        await typeInto(aria('Row sub-requirement label'), 'Model change approval');
        await typeInto(aria('Row objective text'), 'Every model change is approved.');
        await typeInto(aria('Row legal basis'), 'AI Act Art. 9');
        await typeInto(aria('Row assessment mode'), 'Control');
        await click(buttonExact('Add row'));

        const set1 = sets.find((s) => s.pid !== undefined)!;
        const update = calls.find(
            (c) =>
                c.method === 'PUT' && c.url.endsWith(`/objective-sets/${set1.pid}`),
        );
        expect(update?.body).toMatchObject({
            name: 'Bank policies',
            code_prefix: 'BNK',
            draft: [
                {
                    objective_id: 'BNK1',
                    macro_requirement: 'REQ1 Human Agency and Oversight',
                    sub_requirement_label: 'Model change approval',
                    text: 'Every model change is approved.',
                    legal_basis: 'AI Act Art. 9',
                    assessment_mode: 'Control',
                    target: '',
                    standards_grounding: '',
                    grounding_tier_flag: '',
                    notes: '',
                },
            ],
        });
        expect(bodyText()).toContain('Every model change is approved.');

        await click(buttonExact('Add a row'));
        expect((aria('Row objective ID') as HTMLInputElement).value).toBe('BNK2');
        await click(buttonExact('Cancel'));

        await click(buttonExact('Publish version 1'));
        expect(
            calls.some(
                (c) =>
                    c.method === 'POST' &&
                    c.url.endsWith(`/objective-sets/${set1.pid}/publish`),
            ),
        ).toBe(true);
        expect(bodyText()).toContain('Version 1 published');
        expect(buttonExact('Publish version 2')).toBeTruthy();
        expect(buttonExact('Apply published version').disabled).toBe(false);

        await click(buttonExact('Changes since v1'));
        expect(bodyText()).toContain('v1 → the draft:');
        expect(document.querySelector('[data-testid="set-diff"]')?.textContent).toContain(
            '+BNK2',
        );

        await click(buttonExact('Apply published version'));
        const apply = calls.find(
            (c) =>
                c.method === 'POST' && c.url.endsWith(`/objective-sets/${set1.pid}/apply`),
        );
        expect(apply?.body).toEqual({ number: 1 });
        expect(bodyText()).toContain('Applied version 1');

        await click(buttonExact('Delete set'));
        expect((window.confirm as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBe(1);
        expect(
            calls.some(
                (c) =>
                    c.method === 'DELETE' && c.url.endsWith(`/objective-sets/${set1.pid}`),
            ),
        ).toBe(true);
        expect(sets.length).toBe(0);
        expect(document.querySelector('[data-testid="set-detail"]')).toBeNull();
        expect(bodyText()).toContain('Set Bank policies deleted.');
    });

    it('validates the code prefix and edits/removes a draft row', async () => {
        await mount('sets');
        await typeInto(aria('Set name'), 'Bad code');
        await typeInto(aria('Code prefix'), 'x');
        await click(buttonExact('Create set'));
        expect(bodyText()).toContain('The code prefix must be 2 to 6 capital letters.');
        expect(sets.length).toBe(0);

        sets = [
            {
                pid: 's9',
                name: 'Existing',
                code_prefix: 'EX',
                draft: [makeRow({ objective_id: 'EX1', text: 'Draft text' })],
                published_version: null,
                versions: [],
            },
        ];
        await remount('sets');
        await click(button('Existing'));
        expect(bodyText()).toContain('Draft text');
        await click(aria('Edit row EX1'));
        expect((aria('Row objective ID') as HTMLInputElement).value).toBe('EX1');
        await typeInto(aria('Row objective text'), 'Edited draft text');
        await click(buttonExact('Save row'));
        expect(bodyText()).toContain('Edited draft text');
        expect(sets[0].draft[0].text).toBe('Edited draft text');
        await click(aria('Remove row EX1'));
        expect(sets[0].draft.length).toBe(0);
        expect(bodyText()).toContain('No objective yet: add the first one above.');
    });
});

describe('Assessment control objectives — Objective profiles', () => {
    it('switches a built-in profile and edits/saves selected objectives', async () => {
        await mount('profiles');
        expect(document.querySelector('.assessment-co-nav a.is-active')?.textContent).toBe(
            'Objective profiles',
        );
        expect(bodyText()).toContain('Fairness and oversight');
        expect(bodyText()).toContain('the fairness and oversight dimensions');
        expect(bodyText()).toContain('Full AI Act');
        expect(bodyText()).toContain('every objective');
        expect(bodyText()).toContain('2 of 3 objectives selected · 1 priority objective');
        expect((aria('Select O1') as HTMLInputElement).checked).toBe(true);
        expect((aria('Select O2') as HTMLInputElement).checked).toBe(true);
        expect((aria('Select O3') as HTMLInputElement).checked).toBe(false);

        await click(button('Use Full AI Act'));
        const putSwitch = calls.find(
            (c) => c.method === 'PUT' && c.url.endsWith('/control-objectives/profile'),
        );
        expect(putSwitch?.body).toEqual({
            name: 'Full AI Act',
            profile_key: 'full-ai-act',
            key_objectives: [],
        });
        expect(bodyText()).toContain('Profile switched to Full AI Act.');
        expect((aria('Select O3') as HTMLInputElement).checked).toBe(true);
        expect(bodyText()).toContain('3 of 3 objectives selected');

        await click(aria('Select O3'));
        await click(aria('Priority O2'));
        await click(buttonExact('Save objectives'));
        const puts = calls.filter(
            (c) => c.method === 'PUT' && c.url.endsWith('/control-objectives/profile'),
        );
        const lastPut = puts[puts.length - 1];
        expect(lastPut?.body).toMatchObject({
            profile_key: '',
            objectives: ['O1', 'O2'],
            key_objectives: ['O2'],
        });
        expect(bodyText()).toContain('Objectives saved.');
        expect(bodyText()).toContain('Custom');
        expect((aria('Priority O2') as HTMLInputElement).checked).toBe(true);
    });

    it('filters objectives and uses a published custom set’s objectives', async () => {
        sets = [
            {
                pid: 's-unpub',
                name: 'Unpublished set',
                code_prefix: 'UP',
                draft: [makeRow({ objective_id: 'UP1' })],
                published_version: null,
                versions: [],
            },
            {
                pid: 's-pub',
                name: 'Published set',
                code_prefix: 'BNK',
                draft: [
                    makeRow({ objective_id: 'BNK1' }),
                    makeRow({ objective_id: 'BNK2', text: 'Second custom objective.' }),
                ],
                published_version: 2,
                versions: [
                    {
                        number: 2,
                        objectives: [
                            makeRow({ objective_id: 'BNK1' }),
                            makeRow({ objective_id: 'BNK2', text: 'Second custom objective.' }),
                        ],
                        created_by: 'alice',
                        created_at: '2026-12-17T15:00:00Z',
                    },
                ],
            },
        ];
        await mount('profiles');
        expect(bodyText()).toContain('Unpublished set');
        expect(bodyText()).toContain('Published set');
        expect(bodyText()).toContain('Not published yet');
        expect(bodyText()).toContain('publish a version before using it');
        const useButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('button')).filter(
            (b) => (b.textContent ?? '').includes("Use this set's objectives"),
        );
        expect(useButtons.length).toBe(2);
        expect(useButtons[0].disabled).toBe(true);
        expect(useButtons[1].disabled).toBe(false);

        await typeInto(aria('Filter objectives'), 'zzz');
        expect(bodyText()).toContain('No objective matches that filter.');
        expect(document.querySelectorAll('.assessment-co-pick').length).toBe(0);
        await typeInto(aria('Filter objectives'), '');
        const freshUseButtons = Array.from(
            document.querySelectorAll<HTMLButtonElement>('button'),
        ).filter((b) => (b.textContent ?? '').includes("Use this set's objectives"));
        await click(freshUseButtons[1]);
        const apply = calls.find(
            (c) =>
                c.method === 'POST' && c.url.endsWith('/objective-sets/s-pub/apply'),
        );
        expect(apply?.body).toEqual({ number: 2 });
        const puts = calls.filter(
            (c) => c.method === 'PUT' && c.url.endsWith('/control-objectives/profile'),
        );
        const lastPut = puts[puts.length - 1];
        expect(lastPut?.body).toMatchObject({
            objectives: ['BNK1', 'BNK2'],
            key_objectives: [],
        });
        expect(bodyText()).toContain('Objectives from Published set applied.');
        expect(bodyText()).toContain('BNK1');
        expect(bodyText()).toContain('BNK2');
    });
});
