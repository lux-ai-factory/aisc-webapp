// @vitest-environment jsdom
//
// Guided Checklists / answer form (assessment presentation): library + inline
// form, drafts, finalise, versions, amend and error states. The classic
// ChecklistsPage + SideDrawer is covered by ChecklistsPage.test.tsx.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import AssessmentChecklists from './AssessmentChecklists';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../../../context/ProjectContext', () => ({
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
    };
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
let failAnswerPost: boolean;
let nextSubmissionNumber: number;

function template(overrides: Partial<Installed['template']> = {}): Installed['template'] {
    return {
        catalogue_id: 'risk-management-checklist',
        title: 'Risk Management',
        source: 'AESIA',
        control_topic: 'Risk Management',
        country_ids: [],
        regulation_ids: ['ai-act'],
        question_count: 3,
        tags: [],
        ...overrides,
    };
}

function makeChecklist(questions: Question[]) {
    return {
        pid: 'cl1',
        template: template({ question_count: questions.length }),
        question_count: questions.length,
        questions,
    };
}

function question(order: number, category = 'MG01', article = 'Art. 9'): Question {
    return { order, text: `Question ${order} text`, article, category };
}

function resetState() {
    checklist = makeChecklist([question(1), question(2, 'MG01', 'Art. 10'), question(3, 'MG02', '')]);
    library = [
        {
            pid: 'cl1',
            template: template({ question_count: 3 }),
            question_count: 3,
        },
    ];
    submissions = [];
    details = {};
    calls = [];
    failAnswerPost = false;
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
        if (failAnswerPost) {
            return Promise.resolve(jsonResponse({ detail: 'boom' }, 500));
        }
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
            label: label || checklist.template.title,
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
        // Mirror the backend: reopen returns the OLD (closed) submission; the
        // client must re-fetch the list and pick the new draft.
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
    if (method === 'GET' && url.endsWith('/projects/p1/controls')) {
        return Promise.resolve(jsonResponse(library));
    }
    if (method === 'POST' && url.includes('/catalogue/installs')) {
        return Promise.resolve(jsonResponse({ ok: true }));
    }
    if (method === 'DELETE' && /\/projects\/p1\/controls\/[^/]+$/.test(url)) {
        const pid = url.split('/controls/')[1];
        library = library.filter((c) => c.pid !== pid);
        return Promise.resolve({ ok: true, status: 204, json: async () => undefined });
    }
    if (method === 'GET' && url.endsWith('/catalogue')) {
        return Promise.resolve(jsonResponse({ plugins: [], controls: [] }));
    }
    if (method === 'GET' && url.endsWith('/projects/p1/control-objectives/dimensions')) {
        return Promise.resolve(jsonResponse({ objectives: [], dimensions: [] }));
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

async function renderAt(path: string) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
        root.render(
            <QueryClientProvider client={queryClient}>
                <MemoryRouter initialEntries={[path]}>
                    <Routes>
                        <Route
                            path="/projects/:project_name/checklists"
                            element={<AssessmentChecklists />}
                        />
                        <Route
                            path="/projects/:project_name/checklists/:checklist_pid"
                            element={<AssessmentChecklists />}
                        />
                    </Routes>
                </MemoryRouter>
            </QueryClientProvider>,
        );
    });
    await flush();
}

async function flush(rounds = 8) {
    for (let i = 0; i < rounds; i += 1) {
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
    }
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

async function click(el: HTMLElement) {
    await act(async () => {
        el.click();
    });
    await flush(5);
}

function postCalls() {
    return calls.filter((c) => c.method === 'POST');
}

describe('Guided Checklists — installed library', () => {
    it('shows installed checklists in assessment look with status chips and detail links (no drawer)', async () => {
        library = [
            {
                pid: 'cl1',
                template: template(),
                question_count: 3,
                submission_count: 1,
                latest_version: 1,
                latest_status: 'draft',
                latest_readiness: 60,
            },
            {
                pid: 'cl2',
                template: template({ title: 'Closed checklist', catalogue_id: 'closed-one' }),
                question_count: 4,
                submission_count: 2,
                latest_version: 2,
                latest_status: 'closed',
                latest_readiness: 80,
            },
            {
                pid: 'cl3',
                template: template({ title: 'Fresh checklist', catalogue_id: 'fresh-one' }),
                question_count: 5,
            },
        ];
        await renderAt('/projects/demo/checklists');
        await waitFor(() => bodyText().includes('Risk Management'));
        expect(document.querySelector('.assessment-checklist-page')).toBeTruthy();
        expect(bodyText()).toContain('Step 4 · Answer checklists');
        expect(bodyText()).toContain('Checklists');
        expect(document.querySelector('.assessment-co-nav')).toBeNull();
        expect(document.querySelector('.MuiDrawer-root')).toBeNull();
        expect(bodyText()).toContain('AESIA · Risk Management');
        expect(bodyText()).toContain('3 questions');
        expect(bodyText()).toContain('1 submission');
        expect(bodyText()).toContain('60% ready');
        expect(bodyText()).toContain('Closed checklist');
        expect(bodyText()).toContain('Fresh checklist');

        const links = Array.from(
            document.querySelectorAll<HTMLAnchorElement>('.assessment-checklist-action'),
        );
        expect(links.map((a) => [a.textContent?.trim(), a.getAttribute('href')])).toEqual([
            ['Continue draft', '/projects/demo/checklists/cl1'],
            ['View submission', '/projects/demo/checklists/cl2'],
            ['Start submission', '/projects/demo/checklists/cl3'],
        ]);
        expect(button('Explore catalogue')).toBeTruthy();
        // No Right SideDrawer / classic answer drawer in guided mode.
        expect(document.querySelector('.MuiDrawer-root')).toBeNull();
    });
});

describe('Guided Checklists — answer form', () => {
    it('loads questions grouped by category with section nav, carousel pages, article chip and maturity scale', async () => {
        checklist = makeChecklist([
            question(1, 'MG01', 'Art. 9'),
            question(2, 'MG01', 'Art. 10'),
            question(3, 'MG01'),
            question(4, 'MG01'),
            question(5, 'MG01'),
            question(6, 'MG01'),
            question(7, 'MG02', 'Art. 12'),
        ]);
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
        expect(sectionButtons[0].className).toContain('is-active');
        expect(document.querySelector('.assessment-qual-carousel-count')?.textContent).toBe(
            'Page 1 of 2',
        );
        expect(document.querySelectorAll('textarea[aria-label^="Question "]').length).toBe(5);
        expect(bodyText()).toContain('Art. 9');
        expect(bodyText()).toContain('Maturity');
        expect(document.querySelector('[role="radiogroup"][aria-label="Maturity of question 1"]')).toBeTruthy();
        expect(document.querySelector('input[name="maturity-1"][value="3"]')).toBeTruthy();
        expect(document.querySelector('input[name="maturity-1"][value=""]')).toBeTruthy();
        expect(bodyText()).toContain('No score');
        expect(document.querySelector('.MuiDrawer-root')).toBeNull();

        // Carousel next page shows the 6th MG01 question.
        await click(button('Next ›'));
        expect(document.querySelector('.assessment-qual-carousel-count')?.textContent).toBe(
            'Page 2 of 2',
        );
        expect(aria('Question 6')).toBeTruthy();
        expect(document.querySelector('textarea[aria-label="Question 1"]')).toBeNull();

        // Section nav switches to MG02.
        await click(sectionButtons[1]);
        expect(sectionButtons[1].className).toContain('is-active');
        expect(aria('Question 7')).toBeTruthy();
        expect(bodyText()).toContain('Art. 12');
    });

    it('new submission: name + answer + score → Save draft creates and saves; empty form does not POST', async () => {
        await renderAt('/projects/demo/checklists/cl1');
        await waitFor(() => bodyText().includes('Question 1 text'));
        expect(document.querySelector('input[aria-label="Submission name"]')).toBeTruthy();

        await click(button('Save draft'));
        await waitFor(() => bodyText().includes('Nothing to save'));
        expect(postCalls().length).toBe(0);

        // Maturity scale selection and No score.
        const score3 = document.querySelector('input[name="maturity-1"][value="3"]') as HTMLInputElement;
        await click(score3);
        expect(score3.checked).toBe(true);
        const noScore = document.querySelector('input[name="maturity-1"][value=""]') as HTMLInputElement;
        await click(noScore);
        expect(noScore.checked).toBe(true);
        await click(score3);

        await typeInto(aria('Submission name'), 'My draft');
        await typeInto(aria('Question 1'), 'First answer');
        await click(button('Save draft'));
        await waitFor(() => bodyText().includes('Draft saved.'));

        const create = postCalls().find((c) => c.url.endsWith('/controls/cl1/submissions'));
        expect(create?.body).toEqual({ label: 'My draft' });
        const save = postCalls().find((c) => c.url.endsWith('/submissions/s10/answers'));
        expect(save?.body).toEqual([
            { question_order: 1, answer: 'First answer', score: 3 },
            { question_order: 2, answer: '', score: null },
            { question_order: 3, answer: '', score: null },
        ]);
        expect(bodyText()).toContain('v1 · Draft');
        expect(bodyText()).toContain('My draft');
        expect(bodyText()).toContain('v1 · Draft');
        const versions = Array.from(
            document.querySelectorAll('nav[aria-label="Checklist sections"] .assessment-qual-nav-card button'),
        );
        expect(versions.length).toBe(1);
        expect(versions[0].textContent).toContain('v1 · Draft');
    });

    it('existing draft loads saved answers/scores, clears an answer and updates without creating', async () => {
        const existing: Submission = {
            pid: 's1',
            checklist_pid: 'cl1',
            label: 'Draft one',
            status: 'Draft',
            version: 1,
            coverage: {},
            readiness: 50,
        };
        submissions = [existing];
        details = {
            s1: {
                ...existing,
                answers: [
                    { question_order: 1, answer: 'old answer', score: 2 },
                    { question_order: 2, answer: 'keep answer', score: 4 },
                ],
            },
        };
        await renderAt('/projects/demo/checklists/cl1');
        await waitFor(() => (aria('Question 1') as HTMLTextAreaElement).value === 'old answer');
        expect(
            (
                document.querySelector('input[name="maturity-1"][value="2"]') as HTMLInputElement
            ).checked,
        ).toBe(true);
        expect(
            (
                document.querySelector('input[name="maturity-2"][value="4"]') as HTMLInputElement
            ).checked,
        ).toBe(true);
        expect(bodyText()).toContain('Draft one');
        expect(document.querySelector('input[aria-label="Submission name"]')).toBeNull();

        // Clear question 1's answer and score; leave question 2 intact.
        await typeInto(aria('Question 1'), '');
        await click(document.querySelector('input[name="maturity-1"][value=""]') as HTMLInputElement);
        await click(button('Save draft'));
        await waitFor(() => bodyText().includes('Draft saved.'));

        expect(postCalls().some((c) => c.url.endsWith('/controls/cl1/submissions'))).toBe(false);
        const save = postCalls().find((c) => c.url.endsWith('/submissions/s1/answers'));
        expect(save?.body).toEqual([
            { question_order: 1, answer: '', score: null },
            { question_order: 2, answer: 'keep answer', score: 4 },
            { question_order: 3, answer: '', score: null },
        ]);
        expect(bodyText()).toContain('v1 · Draft');
    });

    it('Finalise saves then closes and the version becomes read-only', async () => {
        const existing: Submission = {
            pid: 's1',
            checklist_pid: 'cl1',
            label: 'Draft one',
            status: 'Draft',
            version: 1,
            coverage: {},
            readiness: null,
        };
        submissions = [existing];
        details = {
            s1: {
                ...existing,
                answers: [{ question_order: 1, answer: 'old answer', score: 2 }],
            },
        };
        await renderAt('/projects/demo/checklists/cl1');
        await waitFor(() => (aria('Question 1') as HTMLTextAreaElement).value === 'old answer');
        await typeInto(aria('Question 1'), 'final answer');
        await click(button('Finalise'));
        await waitFor(() => bodyText().includes('Submission finalised.'));

        const postUrls = postCalls().map((c) => c.url);
        const answersIdx = postUrls.findIndex((u) => u.endsWith('/submissions/s1/answers'));
        const closeIdx = postUrls.findIndex((u) => u.endsWith('/submissions/s1/close'));
        expect(answersIdx).toBeGreaterThanOrEqual(0);
        expect(closeIdx).toBeGreaterThan(answersIdx);
        expect(submissions.find((s) => s.pid === 's1')?.status).toBe('Closed');

        expect(bodyText()).toContain('v1 · Final');
        expect(bodyText()).toContain('final answer');
        expect(bodyText()).toContain('Maturity: 2 — Incomplete');
        expect(document.querySelector('textarea[aria-label="Question 1"]')).toBeNull();
        expect(button('Amend (creates version 2)')).toBeTruthy();
    });

    it('Amend creates the next version draft, loads it and version switching shows read-only/editable states', async () => {
        const closed: Submission = {
            pid: 's1',
            checklist_pid: 'cl1',
            label: 'Final one',
            status: 'Closed',
            version: 1,
            coverage: {},
            readiness: 80,
        };
        submissions = [closed];
        details = {
            s1: {
                ...closed,
                answers: [
                    { question_order: 1, answer: 'final answer', score: 4 },
                    { question_order: 2, answer: 'second final', score: 5 },
                ],
            },
        };
        await renderAt('/projects/demo/checklists/cl1');
        await waitFor(() => bodyText().includes('final answer'));
        expect(document.querySelector('textarea[aria-label="Question 1"]')).toBeNull();
        expect(bodyText()).toContain('v1 · Final');
        expect(bodyText()).toContain('80% ready');

        await click(button('Amend (creates version 2)'));
        await waitFor(() => bodyText().includes('Version 2 draft created.'));

        const reopen = postCalls().find((c) => c.url.endsWith('/submissions/s1/reopen'));
        expect(reopen).toBeTruthy();
        // After reopen the client re-fetches the list and opens the new draft.
        expect(bodyText()).toContain('v2 · Draft');
        expect(document.querySelector('textarea[aria-label="Question 1"]')).toBeTruthy();
        const versionButtons = Array.from(
            document.querySelectorAll<HTMLButtonElement>(
                'nav[aria-label="Checklist sections"] .assessment-qual-nav-card button',
            ),
        );
        expect(versionButtons.map((b) => b.textContent)).toEqual([
            expect.stringContaining('v2 · Draft'),
            expect.stringContaining('v1 · Final'),
        ]);

        // Switch to the closed v1: read-only answers.
        await click(versionButtons[1]);
        await waitFor(() => bodyText().includes('final answer'));
        expect(document.querySelector('textarea[aria-label="Question 1"]')).toBeNull();
        expect(bodyText()).toContain('v1 · Final');
        expect(document.querySelector('[aria-current="page"]')).toBeNull();

        // Switch back to the draft v2: editable again.
        const draftBtn = Array.from(
            document.querySelectorAll<HTMLButtonElement>(
                'nav[aria-label="Checklist sections"] .assessment-qual-nav-card button',
            ),
        )[0];
        await click(draftBtn);
        await waitFor(() => Boolean(document.querySelector('textarea[aria-label="Question 1"]')));
        expect(document.querySelector('textarea[aria-label="Question 1"]')).toBeTruthy();
        expect(bodyText()).toContain('v2 · Draft');
    });

    it('shows an inline error when saving answers fails', async () => {
        const existing: Submission = {
            pid: 's1',
            checklist_pid: 'cl1',
            label: 'Draft one',
            status: 'Draft',
            version: 1,
            coverage: {},
            readiness: null,
        };
        submissions = [existing];
        details = {
            s1: { ...existing, answers: [{ question_order: 1, answer: 'old answer', score: 2 }] },
        };
        await renderAt('/projects/demo/checklists/cl1');
        await waitFor(() => (aria('Question 1') as HTMLTextAreaElement).value === 'old answer');
        failAnswerPost = true;
        await typeInto(aria('Question 1'), 'changed answer');
        await click(button('Save draft'));
        await waitFor(() => bodyText().includes('request failed: 500'));
        expect(bodyText()).toContain('request failed: 500');
        expect((aria('Question 1') as HTMLTextAreaElement).value).toBe('changed answer');
    });
});


describe('Guided Checklists — classic actions on the shared page', () => {
    it('exposes view checklist, update, remove and explore catalogue actions', async () => {
        library = [
            {
                pid: 'cl1',
                template: template(),
                question_count: 3,
            },
            {
                pid: 'cl2',
                template: template({ title: 'Fire Safety', catalogue_id: 'fire-safety' }),
                question_count: 4,
            },
        ];
        await renderAt('/projects/demo/checklists');
        await waitFor(() => bodyText().includes('Risk Management'));

        // View checklist link targets the inline routed detail.
        const view = document.querySelector<HTMLAnchorElement>('a[aria-label="View Risk Management"]');
        expect(view).toBeTruthy();
        expect(view!.getAttribute('href')).toBe('/projects/demo/checklists/cl1');
        expect(view!.textContent).toContain('View checklist');

        // Update re-installs the catalogue checklist.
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

        // Explore catalogue opens the shared catalogue dialog.
        await click(button('Explore catalogue'));
        await waitFor(() => bodyText().includes('Catalogue — checklists'));
        expect(bodyText()).toContain('Catalogue — checklists');

        // Remove calls DELETE and refreshes the installed library.
        await click(aria('Remove Fire Safety'));
        await waitFor(() => calls.some((c) => c.method === 'DELETE'));
        expect(
            calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/projects/p1/controls/cl2')),
        ).toBe(true);
    });

    it('closes an open draft version without saving and reopens the last picked version', async () => {
        const draft: Submission = {
            pid: 's1',
            checklist_pid: 'cl1',
            label: 'Draft one',
            status: 'Draft',
            version: 1,
            coverage: {},
            readiness: null,
        };
        const baseline: Submission = {
            pid: 's0',
            checklist_pid: 'cl1',
            label: 'Baseline',
            status: 'Closed',
            version: 0,
            coverage: {},
            readiness: 80,
        };
        submissions = [draft, baseline];
        details = {
            s1: { ...draft, answers: [{ question_order: 1, answer: 'draft answer', score: 2 }] },
            s0: { ...baseline, answers: [{ question_order: 1, answer: 'baseline answer', score: 3 }] },
        };
        library = [
            {
                pid: 'cl1',
                template: template(),
                question_count: 3,
                submission_count: 2,
                latest_version: 1,
                latest_status: 'draft',
                latest_readiness: null,
            },
        ];
        await renderAt('/projects/demo/checklists');
        await waitFor(() => bodyText().includes('Risk Management'));
        expect(bodyText()).toContain('Continue draft');

        await click(document.querySelector('a.assessment-checklist-action')!);
        await waitFor(() => (aria('Question 1') as HTMLTextAreaElement).value === 'draft answer');

        // Pick the earlier closed version.
        const versionButtons = Array.from(
            document.querySelectorAll<HTMLButtonElement>(
                'nav[aria-label="Checklist sections"] .assessment-qual-nav-card button',
            ),
        );
        await click(versionButtons[1]);
        await waitFor(() => bodyText().includes('baseline answer'));
        expect(bodyText()).toContain('baseline answer');

        // Close version on a draft closes via closeSubmission and does not save edits.
        await click(versionButtons[0]);
        await waitFor(() => (aria('Question 1') as HTMLTextAreaElement).value === 'draft answer');
        await typeInto(aria('Question 1'), 'unsaved edit');
        await click(button('Close version'));
        await waitFor(() => bodyText().includes('Submission version closed.'));
        expect(postCalls().some((c) => c.url.endsWith('/submissions/s1/close'))).toBe(true);
        expect(postCalls().some((c) => c.url.endsWith('/answers'))).toBe(false);
        expect(bodyText()).toContain('v1 · Final');
        expect(document.querySelector('textarea[aria-label="Question 1"]')).toBeNull();

        // Back to the library: the last picked version (v1) and chip are remembered.
        await click(document.querySelector('a.assessment-qual-back')!);
        await waitFor(() => document.querySelector('a.assessment-checklist-action') !== null);
        const chipLabels = Array.from(
            document.querySelectorAll('.assessment-checklist-chip'),
        ).map((el) => (el.textContent ?? '').trim());
        expect(chipLabels).toContain('v1');

        // Reopening the detail restores the remembered version (v1 final).
        await click(document.querySelector('a.assessment-checklist-action')!);
        await waitFor(() => document.querySelector('[data-testid="guided-checklist-detail"]') !== null);
        await waitFor(() => bodyText().includes('v1 · Final'));
        expect(document.querySelector('textarea[aria-label="Question 1"]')).toBeNull();
    });
});
