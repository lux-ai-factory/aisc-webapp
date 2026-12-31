// @vitest-environment jsdom
//
// Classic Checklists (shared checklist page default app presentation): library,
// search, inline routed detail, sections/carousel, drafts/finalise/close/amend,
// remembered versions, explore catalogue, update/remove and error states.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import ChecklistsPage from './ChecklistsPage';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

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

type Question = { order: number; text: string; article: string; category: string };
type Submission = {
    pid: string;
    checklist_pid: string;
    label: string;
    status: string;
    version: number;
    coverage: Record<string, number | string>;
    readiness: number | null;
};
type SubmissionDetail = Submission & {
    answers: { question_order: number; answer: string; score: number | null }[];
};
type Installed = {
    pid: string;
    template: {
        catalogue_id: string;
        title: string;
        source: string;
        control_topic: string;
        country_ids: string[];
        regulation_ids: string[];
        question_count: number;
        tags: string[];
    } | null;
    question_count: number;
    submission_count?: number;
    latest_version?: number;
    latest_status?: string;
    latest_readiness?: number | null;
};

let checklist: {
    pid: string;
    template: Installed['template'];
    question_count: number;
    questions: Question[];
};
let library: Installed[];
let submissions: Submission[];
let details: Record<string, SubmissionDetail>;
let calls: { url: string; method: string; body: unknown }[];
let nextSubmissionNumber: number;

function template(overrides: Partial<NonNullable<Installed['template']>> = {}): NonNullable<Installed['template']> {
    return {
        catalogue_id: 'risk-management-checklist',
        title: 'Risk Management',
        source: 'AESIA',
        control_topic: 'Risk Management',
        country_ids: [],
        regulation_ids: ['ai-act'],
        question_count: 1,
        tags: [],
        ...overrides,
    };
}

function question(order: number, category = 'MG01', article = 'Art. 9'): Question {
    return { order, text: `Question ${order} text`, article, category };
}

function resetState() {
    checklist = {
        pid: 'cl1',
        template: template(),
        question_count: 1,
        questions: [question(1, 'c', 'a')],
    };
    library = [
        {
            pid: 'cl1',
            template: template(),
            question_count: 1,
        },
    ];
    submissions = [];
    details = {};
    calls = [];
    nextSubmissionNumber = 10;
}

function jsonResponse(payload: unknown, status = 200) {
    return { ok: status >= 200 && status < 300, status, json: async () => payload };
}

function handleFetch(url: string, init?: RequestInit): Promise<unknown> {
    const method = init?.method ?? 'GET';
    const body =
        typeof init?.body === 'string' && init.body !== '' ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, body });

    if (method === 'POST' && /\/controls\/submissions\/[^/]+\/answers$/.test(url)) {
        const pid = url.split('/submissions/')[1].split('/')[0];
        const current = details[pid] ?? (() => {
            const sub = submissions.find((s) => s.pid === pid)!;
            return { ...sub, answers: [] as SubmissionDetail['answers'] };
        })();
        details[pid] = {
            ...current,
            answers: (body as { question_order: number; answer: string; score: number | null }[]).map(
                (a) => ({ ...a }),
            ),
        };
        return Promise.resolve(jsonResponse(details[pid]));
    }
    if (method === 'POST' && /\/controls\/cl1\/submissions$/.test(url)) {
        const label = (body?.label as string | undefined) ?? '';
        const version =
            submissions.length === 0
                ? 1
                : Math.max(...submissions.map((s) => s.version)) + 1;
        const created: Submission = {
            pid: `s${nextSubmissionNumber}`,
            checklist_pid: 'cl1',
            label: label || checklist.template?.title || 'Checklist',
            status: 'Draft',
            version,
            coverage: {},
            readiness: null,
        };
        nextSubmissionNumber += 1;
        submissions = [created, ...submissions];
        details[created.pid] = { ...created, answers: [] };
        return Promise.resolve(jsonResponse(created));
    }
    if (method === 'POST' && /\/controls\/submissions\/[^/]+\/close$/.test(url)) {
        const pid = url.split('/submissions/')[1].split('/')[0];
        const sub = submissions.find((s) => s.pid === pid);
        if (!sub) return Promise.resolve(jsonResponse({ detail: 'not found' }, 404));
        sub.status = 'Closed';
        submissions = submissions.map((s) => (s.pid === pid ? { ...sub } : s));
        if (details[pid]) details[pid] = { ...details[pid], status: 'Closed' };
        return Promise.resolve(jsonResponse({ ...sub }));
    }
    if (method === 'POST' && /\/controls\/submissions\/[^/]+\/reopen$/.test(url)) {
        const pid = url.split('/submissions/')[1].split('/')[0];
        const old = submissions.find((s) => s.pid === pid);
        if (!old) return Promise.resolve(jsonResponse({ detail: 'not found' }, 404));
        const next: Submission = {
            pid: `s${nextSubmissionNumber}`,
            checklist_pid: 'cl1',
            label: old.label,
            status: 'Draft',
            version: old.version + 1,
            coverage: {},
            readiness: null,
        };
        nextSubmissionNumber += 1;
        submissions = [next, ...submissions];
        details[next.pid] = { ...next, answers: [] };
        return Promise.resolve(jsonResponse({ ...old }));
    }
    if (method === 'GET' && /\/controls\/submissions\/[^/]+$/.test(url)) {
        const pid = url.split('/submissions/')[1];
        const detail = details[pid];
        if (!detail) return Promise.resolve(jsonResponse({ detail: 'not found' }, 404));
        return Promise.resolve(jsonResponse(detail));
    }
    if (method === 'GET' && url.endsWith('/controls/cl1/submissions')) {
        return Promise.resolve(jsonResponse(submissions));
    }
    if (method === 'GET' && url.endsWith('/controls/cl1')) {
        return Promise.resolve(jsonResponse(checklist));
    }
    if (method === 'POST' && url.endsWith('/projects/p1/controls')) {
        const created = {
            pid: 'clx',
            template: {
                catalogue_id: 'custom-x',
                title: String((body as { name?: string })?.name ?? 'My Checklist'),
                source: '',
                control_topic: '',
                country_ids: [],
                regulation_ids: [],
                question_count: 1,
                tags: [],
            },
            question_count: 1,
            questions: [{ order: 1, text: 'First q', article: '', category: '' }],
        };
        return Promise.resolve(jsonResponse(created));
    }
    if (method === 'GET' && url.endsWith('/projects/p1/controls')) {
        return Promise.resolve(jsonResponse(library));
    }
    if (method === 'DELETE' && /\/projects\/p1\/controls\/[^/]+$/.test(url)) {
        const pid = url.split('/controls/')[1];
        library = library.filter((c) => c.pid !== pid);
        return Promise.resolve({ ok: true, status: 204, json: async () => undefined });
    }
    if (method === 'POST' && url.includes('/catalogue/installs')) {
        return Promise.resolve(jsonResponse({ ok: true }));
    }
    if (method === 'GET' && url.endsWith('/catalogue')) {
        return Promise.resolve(jsonResponse({ plugins: [], controls: [] }));
    }
    if (method === 'GET' && url.endsWith('/projects/p1/control-objectives/dimensions')) {
        return Promise.resolve(
            jsonResponse({ objectives: ['O1'], dimensions: ['human-agency-oversight'] }),
        );
    }
    throw new Error(`unexpected fetch: ${method} ${url}`);
}

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    resetState();
    window.sessionStorage.clear();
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
    vi.unstubAllGlobals();
});

async function flush(rounds = 5) {
    for (let i = 0; i < rounds; i += 1) {
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
    }
}

async function renderAt(path: string) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
        root.render(
            <QueryClientProvider client={queryClient}>
                <MemoryRouter initialEntries={[path]}>
                    <Routes>
                        <Route
                            path="/projects/:project_name/checklists"
                            element={<ChecklistsPage />}
                        />
                        <Route
                            path="/projects/:project_name/checklists/:checklist_pid"
                            element={<ChecklistsPage />}
                        />
                    </Routes>
                </MemoryRouter>
            </QueryClientProvider>,
        );
    });
    await flush();
}

async function waitFor(predicate: () => boolean, rounds = 80) {
    for (let i = 0; i < rounds; i += 1) {
        if (predicate()) return;
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 10));
        });
    }
}

function bodyText(): string {
    return document.body.textContent ?? '';
}

function button(label: string): HTMLButtonElement {
    const found = Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
        (b.textContent ?? '').trim() === label,
    );
    if (!found) throw new Error(`button not found: ${label}`);
    return found;
}

function aria(label: string): HTMLElement {
    const el = document.querySelector(`[aria-label="${label}"]`);
    if (!el) throw new Error(`aria element not found: ${label}`);
    return el as HTMLElement;
}

async function typeInto(el: HTMLElement, value: string) {
    const proto =
        el.tagName === 'TEXTAREA'
            ? window.HTMLTextAreaElement.prototype
            : window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
    await act(async () => {
        el.dispatchEvent(new Event('input', { bubbles: true }));
    });
}

async function click(el: Element | undefined | null) {
    expect(el, 'element to click').toBeTruthy();
    await act(async () => {
        (el as HTMLElement).click();
    });
    await flush(5);
}

function postCalls() {
    return calls.filter((c) => c.method === 'POST');
}

describe('ChecklistsPage (classic shared implementation)', () => {
    it('renders installed cards with chips, search, view link, update and remove actions', async () => {
        library = [
            library[0],
            {
                pid: 'cl2',
                template: template({
                    title: 'Fire Safety',
                    catalogue_id: 'fire-safety',
                    control_topic: 'Fire',
                }),
                question_count: 5,
            },
        ];
        await renderAt('/projects/demo/checklists');
        await waitFor(() => bodyText().includes('Risk Management'));
        expect(document.querySelector('[data-testid="checklists-page"]')).toBeTruthy();
        expect(bodyText()).toContain('Checklists');
        expect(bodyText()).toContain('Risk Management');
        expect(bodyText()).toContain('AESIA');
        expect(bodyText()).toContain('1 questions');
        expect(bodyText()).toContain('Fire Safety');
        expect(aria('View Risk Management')).toBeTruthy();
        expect(aria('Update Risk Management')).toBeTruthy();
        expect(aria('Remove Risk Management')).toBeTruthy();
        expect(button('Explore catalogue')).toBeTruthy();

        // Search filters installed checklists.
        await typeInto(aria('Search checklists'), 'fire');
        await flush(2);
        expect(bodyText()).toContain('Fire Safety');
        expect(bodyText()).not.toContain('Risk Management');
        await typeInto(aria('Search checklists'), 'no-such-thing');
        await flush(2);
        expect(bodyText()).toContain('No installed checklist matches that search.');
    });

    it('opens the inline routed detail via link and shows versions with status', async () => {
        submissions = [
            { pid: 's1', checklist_pid: 'cl1', label: 'First pass', status: 'draft', version: 1, coverage: {}, readiness: null },
            { pid: 's0', checklist_pid: 'cl1', label: 'Baseline', status: 'closed', version: 0, coverage: {}, readiness: 80 },
        ];
        details = {
            s1: { ...submissions[0], answers: [{ question_order: 1, answer: 'draft answer', score: 2 }] },
            s0: { ...submissions[1], answers: [{ question_order: 1, answer: 'baseline answer', score: 3 }] },
        };
        await renderAt('/projects/demo/checklists');
        await waitFor(() => bodyText().includes('Risk Management'));
        const action = document.querySelector<HTMLAnchorElement>('a.assessment-checklist-action');
        expect(action?.getAttribute('href')).toBe('/projects/demo/checklists/cl1');
        await click(action);
        await waitFor(() => document.querySelector('[data-testid="checklist-detail"]') !== null);
        expect(bodyText()).toContain('Risk Management');
        expect(bodyText()).toContain('Sections');
        const versions = Array.from(
            document.querySelectorAll<HTMLButtonElement>(
                'nav[aria-label="Checklist sections"] .assessment-qual-nav-card button',
            ),
        );
        expect(versions.map((b) => b.textContent)).toEqual([
            expect.stringContaining('v1 · Draft'),
            expect.stringContaining('v0 · Final'),
        ]);
        expect(bodyText()).toContain('80% ready');
        await waitFor(() => (aria('Question 1') as HTMLTextAreaElement).value === 'draft answer');
        expect((aria('Question 1') as HTMLTextAreaElement).value).toBe('draft answer');
    });

    it('reopens detail on the submission version picked before and updates the card chip', async () => {
        library = [
            {
                ...library[0],
                submission_count: 2,
                latest_version: 1,
                latest_status: 'draft',
            },
        ];
        submissions = [
            { pid: 's1', checklist_pid: 'cl1', label: 'First pass', status: 'draft', version: 1, coverage: {}, readiness: null },
            { pid: 's0', checklist_pid: 'cl1', label: 'Baseline', status: 'closed', version: 0, coverage: {}, readiness: 80 },
        ];
        details = {
            s1: { ...submissions[0], answers: [{ question_order: 1, answer: 'draft answer', score: 2 }] },
            s0: { ...submissions[1], answers: [{ question_order: 1, answer: 'baseline answer', score: 3 }] },
        };
        await renderAt('/projects/demo/checklists');
        await waitFor(() => bodyText().includes('v1'));
        expect(bodyText()).toContain('v1');

        await click(document.querySelector('a.assessment-checklist-action'));
        await waitFor(() => (aria('Question 1') as HTMLTextAreaElement).value === 'draft answer');
        const versionButtons = () =>
            Array.from(
                document.querySelectorAll<HTMLButtonElement>(
                    'nav[aria-label="Checklist sections"] .assessment-qual-nav-card button',
                ),
            );
        await click(versionButtons()[1]);
        await waitFor(() => bodyText().includes('baseline answer'));
        expect(bodyText()).toContain('baseline answer');

        // Back to the library: the picked v0 drives the card chip and reopening
        // the detail restores that version rather than the draft.
        await click(document.querySelector('a.assessment-qual-back'));
        await waitFor(() => document.querySelector('a.assessment-checklist-action') !== null);
        const chipLabels = Array.from(
            document.querySelectorAll('.assessment-checklist-chip'),
        ).map((el) => (el.textContent ?? '').trim());
        expect(chipLabels).toContain('v0');
        expect(chipLabels).not.toContain('v1');
        await click(document.querySelector('a.assessment-checklist-action'));
        await waitFor(() => bodyText().includes('baseline answer'));
        expect(bodyText()).toContain('baseline answer');
        expect(bodyText()).toContain('v0 · Final');
        expect(document.querySelector('textarea[aria-label="Question 1"]')).toBeNull();
    });

    it('does not save an empty checklist form as a draft', async () => {
        await renderAt('/projects/demo/checklists/cl1');
        await waitFor(() => bodyText().includes('Question 1 text'));
        await click(button('Save draft'));
        await waitFor(() => bodyText().includes('Nothing to save'));
        expect(bodyText()).toContain('Nothing to save');
        expect(postCalls().length).toBe(0);
    });

    it("shows the submitted version's answers read-only when opening detail", async () => {
        submissions = [
            { pid: 's2', checklist_pid: 'cl1', label: 'Submitted', status: 'closed', version: 2, coverage: {}, readiness: 80 },
            { pid: 's1', checklist_pid: 'cl1', label: 'Baseline', status: 'closed', version: 1, coverage: {}, readiness: 60 },
        ];
        details = {
            s1: { ...submissions[1], answers: [{ question_order: 1, answer: 'baseline answer', score: 3 }] },
            s2: { ...submissions[0], answers: [{ question_order: 1, answer: 'submitted answer', score: 4 }] },
        };
        await renderAt('/projects/demo/checklists/cl1');
        await waitFor(() => bodyText().includes('submitted answer'));
        expect(bodyText()).toContain('submitted answer');
        expect(document.querySelector('textarea[aria-label="Question 1"]')).toBeNull();
        expect(bodyText()).toContain('v2 · Final');
        expect(bodyText()).toContain('Maturity: 4 — Substantially implemented');
    });

    it('creates a new checklist from the explore catalogue dialog', async () => {
        await renderAt('/projects/demo/checklists');
        await waitFor(() => bodyText().includes('Risk Management'));
        await click(button('Explore catalogue'));
        await waitFor(() => bodyText().includes('Catalogue — checklists'));
        const newChecklist = Array.from(document.querySelectorAll('button')).find((b) =>
            (b.textContent ?? '').includes('New checklist'),
        );
        await click(newChecklist);
        const name = aria('Checklist name') as HTMLInputElement;
        const questionInput = aria('Question text 1') as HTMLInputElement;
        expect(name).toBeTruthy();
        expect(questionInput).toBeTruthy();
        await typeInto(name, 'My Checklist');
        await typeInto(questionInput, 'First q');
        await click(button('Create'));
        await waitFor(() => postCalls().some((c) => c.url.endsWith('/projects/p1/controls')));
        const post = postCalls().find((c) => c.url.endsWith('/projects/p1/controls'));
        expect(post?.body).toMatchObject({
            name: 'My Checklist',
            questions: [{ text: 'First q', article: '', category: '' }],
        });
    });

    it('shows an empty state with no installed checklists', async () => {
        library = [];
        await renderAt('/projects/demo/checklists');
        await waitFor(() => bodyText().includes('No checklists installed'));
        expect(bodyText()).toContain('No checklists installed');
        expect(button('Explore catalogue')).toBeTruthy();
    });

    it('updates and removes a checklist from the library', async () => {
        await renderAt('/projects/demo/checklists');
        await waitFor(() => bodyText().includes('Risk Management'));
        await click(aria('Update Risk Management'));
        expect(
            calls.some(
                (c) =>
                    c.method === 'POST' &&
                    c.url.includes('/projects/p1/catalogue/installs') &&
                    c.url.includes('catalogue_id=risk-management-checklist') &&
                    c.url.includes('kind=control'),
            ),
        ).toBe(true);
        const libraryGetsBefore = calls.filter(
            (c) => c.method === 'GET' && c.url.endsWith('/projects/p1/controls'),
        ).length;
        await click(aria('Remove Risk Management'));
        await waitFor(() => calls.some((c) => c.method === 'DELETE'));
        expect(
            calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/projects/p1/controls/cl1')),
        ).toBe(true);
        const libraryGetsAfter = calls.filter(
            (c) => c.method === 'GET' && c.url.endsWith('/projects/p1/controls'),
        ).length;
        expect(libraryGetsAfter).toBeGreaterThan(libraryGetsBefore);
    });

    it('answers a checklist: creates a draft submission and saves the answers', async () => {
        await renderAt('/projects/demo/checklists/cl1');
        await waitFor(() => bodyText().includes('Question 1 text'));
        const field = aria('Question 1') as HTMLTextAreaElement;
        await typeInto(field, 'my answer');
        await click(button('Save draft'));
        await waitFor(() => bodyText().includes('Draft saved.'));
        const create = postCalls().find((c) => c.url.endsWith('/projects/p1/controls/cl1/submissions'));
        expect(create).toBeTruthy();
        const save = postCalls().find((c) => c.url.endsWith('/controls/submissions/s10/answers'));
        expect(save).toBeTruthy();
        expect(save?.body).toEqual([{ question_order: 1, answer: 'my answer', score: null }]);
        expect(bodyText()).toContain('v1 · Draft');
    });

    it('supports section navigation, carousel paging, Finalise and Amend versions', async () => {
        checklist = {
            pid: 'cl1',
            template: template({ question_count: 7 }),
            question_count: 7,
            questions: [
                question(1, 'MG01', 'Art. 9'),
                question(2, 'MG01', 'Art. 10'),
                question(3, 'MG01'),
                question(4, 'MG01'),
                question(5, 'MG01'),
                question(6, 'MG01'),
                question(7, 'MG02', 'Art. 12'),
            ],
        };
        library = [
            { pid: 'cl1', template: template({ question_count: 7 }), question_count: 7 },
        ];
        await renderAt('/projects/demo/checklists/cl1');
        await waitFor(() => bodyText().includes('Question 1 text'));
        const sectionButtons = Array.from(
            document.querySelectorAll<HTMLButtonElement>(
                'nav[aria-label="Checklist sections"] > button',
            ),
        );
        expect(sectionButtons.map((b) => b.textContent)).toEqual(['MG01', 'MG02']);
        expect(document.querySelector('.assessment-qual-carousel-count')?.textContent).toBe(
            'Page 1 of 2',
        );
        expect(document.querySelectorAll('textarea[aria-label^="Question "]').length).toBe(5);
        await click(button('Next ›'));
        expect(aria('Question 6')).toBeTruthy();
        await click(sectionButtons[1]);
        expect(aria('Question 7')).toBeTruthy();
        expect(bodyText()).toContain('Art. 12');

        // Finalise: saves answers then closes, read-only, Amend creates v2 draft.
        await typeInto(aria('Question 7'), 'final answer');
        await click(button('Finalise'));
        await waitFor(() => bodyText().includes('Submission finalised.'));
        const postUrls = postCalls().map((c) => c.url);
        expect(postUrls.some((u) => u.endsWith('/controls/cl1/submissions'))).toBe(true);
        expect(postUrls.some((u) => u.endsWith('/close'))).toBe(true);
        expect(bodyText()).toContain('v1 · Final');
        expect(bodyText()).toContain('final answer');
        expect(document.querySelector('textarea[aria-label="Question 7"]')).toBeNull();

        await click(button('Amend (creates version 2)'));
        await waitFor(() => bodyText().includes('Version 2 draft created.'));
        expect(postCalls().some((c) => c.url.endsWith('/submissions/s10/reopen'))).toBe(true);
        expect(bodyText()).toContain('v2 · Draft');
        expect(aria('Question 7')).toBeTruthy();
    });

    it('closes an open draft version without saving new answers', async () => {
        const draft: Submission = {
            pid: 's1',
            checklist_pid: 'cl1',
            label: 'Draft one',
            status: 'Draft',
            version: 1,
            coverage: {},
            readiness: null,
        };
        submissions = [draft];
        details = {
            s1: { ...draft, answers: [{ question_order: 1, answer: 'saved answer', score: 2 }] },
        };
        await renderAt('/projects/demo/checklists/cl1');
        await waitFor(() => (aria('Question 1') as HTMLTextAreaElement).value === 'saved answer');
        await typeInto(aria('Question 1'), 'unsaved edit');
        await click(button('Close version'));
        await waitFor(() => bodyText().includes('Submission version closed.'));
        expect(postCalls().some((c) => c.url.endsWith('/submissions/s1/close'))).toBe(true);
        expect(postCalls().some((c) => c.url.endsWith('/answers'))).toBe(false);
        expect(bodyText()).toContain('v1 · Final');
        expect(document.querySelector('textarea[aria-label="Question 1"]')).toBeNull();
    });

    it('shows an inline error when saving answers fails', async () => {
        const draft: Submission = {
            pid: 's1',
            checklist_pid: 'cl1',
            label: 'Draft one',
            status: 'Draft',
            version: 1,
            coverage: {},
            readiness: null,
        };
        submissions = [draft];
        details = {
            s1: { ...draft, answers: [{ question_order: 1, answer: 'old answer', score: 2 }] },
        };
        await renderAt('/projects/demo/checklists/cl1');
        await waitFor(() => (aria('Question 1') as HTMLTextAreaElement).value === 'old answer');
        // Make the next answers POST fail.
        const original = handleFetch;
        vi.stubGlobal(
            'fetch',
            vi.fn().mockImplementation((url: string, init?: RequestInit) => {
                if ((init?.method ?? 'GET') === 'POST' && url.endsWith('/answers')) {
                    return Promise.resolve(jsonResponse({ detail: 'boom' }, 500));
                }
                return original(url, init);
            }),
        );
        await typeInto(aria('Question 1'), 'changed answer');
        await click(button('Save draft'));
        await waitFor(() => bodyText().includes('request failed: 500'));
        expect(bodyText()).toContain('request failed: 500');
        expect((aria('Question 1') as HTMLTextAreaElement).value).toBe('changed answer');
    });
});
