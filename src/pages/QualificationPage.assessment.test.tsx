// @vitest-environment jsdom
//
// Assessment qualification main flow: default Annex IV questionnaire on a new
// project → Continue opens the inline full-screen form (no dialog) → Import a
// file prefills the form → save / build the AI card; consistent action bar and
// section sidenav.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import QualificationPage from './QualificationPage';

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

vi.mock('../context/UiModeContext', () => ({
    useUiMode: () => ({
        uiProfile: 'assessment',
        assessmentMode: 'compliance',
        assessmentShell: true,
        complianceFlow: true,
        projectId: 'p1',
        setUiProfile: () => {},
        setAssessmentMode: () => {},
    }),
}));

const defaultDefinition = {
    blocks: [
        'description',
        'targetUseCase',
        'targetUsers',
        'intendedDeployers',
        'targetSystem',
        'sector',
        'marketForm',
        'locality',
        'risks',
    ],
    questions: [
        {
            field: 'q:annex-1:1a',
            text: 'If this version replaces an earlier one, describe what changed.',
            citation: 'Annex IV(1)(a)',
            required: true,
            annexPoint: '1a',
        },
        {
            field: 'q:annex-1:1b',
            text: 'Does the system work with hardware or software that is not part of it?',
            citation: 'Annex IV(1)(b)',
            required: false,
            annexPoint: '1b',
        },
        {
            field: 'q:annex-2:2a',
            text: 'How was the system built, step by step?',
            citation: 'Annex IV(2)(a)',
            required: true,
            annexPoint: '2a',
        },
    ],
};

const prefillResult = {
    filename: 'noa-technical-documentation.md',
    characters: 12000,
    note: '',
    source: 'document',
    model: null,
    values: {
        'q:annex-1:1a': 'Version 0.1.0 is the first release.',
        'q:annex-1:1b': 'A web application posting to the server.',
        'q:annex-2:2a': 'Built on general-purpose language models.',
    },
    filled: ['q:annex-1:1a', 'q:annex-1:1b', 'q:annex-2:2a'],
    kept: [],
    proposed: ['q:annex-1:1a', 'q:annex-1:1b', 'q:annex-2:2a'],
    profile: {
        description: 'A conversational assistant on a web page.',
        targetUseCase: 'Referral: understand what a resident needs.',
    },
    profileFilled: ['description', 'targetUseCase'],
    tags: { targetSystem: ['NarrowAI'] },
    tagsFilled: ['targetSystem'],
    risks: [
        {
            affected: 'VulnerablePerson',
            risk: 'A person is referred to a different kind of help because of who they say they are',
            source: 'The language model associates a stated identity with a type of service',
            vulnerability: 'Nothing checks the referral depends only on the need',
            consequence: 'The person does not reach the help they asked for',
            impactAreas: ['RightToNondiscrimination'],
            control: '',
            followUpControl: '',
            sourceTerm: 'InaccurateRecommendation',
            consequenceTerm: 'Bias',
            impactTerm: '',
            controlTerm: '',
            followUpControlTerm: '',
        },
    ],
    risksKept: false,
    risksProposed: 1,
    picks: { systemType: 'NarrowAI' },
    picksProposed: 1,
    unmatched: [],
    unplaced: {},
};

let container: HTMLElement;
let root: Root;
let calls: { url: string; method: string; body: unknown }[];
let selection: string | null;
let qualifications: Record<string, unknown>[];

function jsonResponse(payload: unknown, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => payload,
    };
}

beforeEach(() => {
    calls = [];
    selection = null;
    qualifications = [];
    vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string, init?: RequestInit) => {
            const method = init?.method ?? 'GET';
            const body =
                typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
            calls.push({ url, method, body });
            if (url.includes('/projects/p1/qualification/prefill') && method === 'POST') {
                return Promise.resolve(jsonResponse(prefillResult));
            }
            if (url.endsWith('/projects/p1/qualification/vocabularies')) {
                return Promise.resolve(jsonResponse({}));
            }
            if (url.endsWith('/questionnaires/default')) {
                return Promise.resolve(
                    jsonResponse({
                        id: 'annex-iv-default',
                        name: 'Annex IV default',
                        description: 'Default Annex IV questionnaire',
                        version: 1,
                        definition: defaultDefinition,
                    }),
                );
            }
            if (url.includes('/questionnaires/projects/p1') && !url.endsWith('/versions')) {
                return Promise.resolve(jsonResponse([]));
            }
            if (url.endsWith('/projects/p1/questionnaire')) {
                if (method === 'PUT') selection = body.questionnaire_id;
                return Promise.resolve(jsonResponse({ questionnaire_id: selection }));
            }
            if (url.endsWith('/projects/p1/qualification') && method === 'POST') {
                const previous = qualifications.find((q) => q.questionnaire_id === body.questionnaire_id && q.status === 'draft');
                const draft = {
                    pid: 'd1',
                    questionnaire_id: body.questionnaire_id,
                    questionnaire_version: body.questionnaire_version ?? 1,
                    answers: body.answers,
                    system_card: null,
                    system_version: null,
                    status: 'draft',
                };
                qualifications = [
                    ...qualifications.filter((q) => q.pid !== previous?.pid),
                    draft,
                ];
                return Promise.resolve(jsonResponse(draft));
            }
            if (url.includes('/projects/p1/qualification/d1/complete')) {
                const draft = qualifications.find((q) => q.pid === 'd1');
                const completed = {
                    ...(draft ?? { pid: 'd1', questionnaire_id: 'annex-iv-default', answers: {} }),
                    pid: 'd2',
                    status: 'completed',
                    system_card: { view: { summary: { label: 'Noa' }, counts: { nodes: 5 } } },
                    system_version: {
                        pid: 'sv1',
                        project_id: 'p1',
                        number: 1,
                        name: 'Noa',
                        version: '0.1.0',
                        provider: 'LIST',
                        description: '',
                        created_at: '2026-11-20T09:45:00Z',
                        created_by: 'alice',
                    },
                };
                qualifications = [
                    ...qualifications.filter((q) => q.pid !== 'd1'),
                    completed,
                ];
                return Promise.resolve(jsonResponse(completed));
            }
            if (url.includes('/projects/p1/qualification/d2/versions')) {
                return Promise.resolve(
                    jsonResponse(qualifications.filter((q) => q.status === 'completed')),
                );
            }
            if (url.endsWith('/projects/p1/qualification')) {
                return Promise.resolve(jsonResponse(qualifications));
            }
            throw new Error(`unexpected fetch: ${method} ${url}`);
        }),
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

async function renderPage() {
    await act(async () => {
        root.render(<QualificationPage />);
    });
    await act(async () => {});
}

function button(text: string): HTMLButtonElement {
    const found = Array.from(document.body.querySelectorAll<HTMLButtonElement>('button')).find(
        (b) => (b.textContent ?? '').trim().includes(text),
    );
    if (!found) throw new Error(`button not found: ${text}`);
    return found;
}

function inputByLabel(label: string): HTMLInputElement | HTMLTextAreaElement {
    const input = document.body.querySelector(
        `[aria-label="${label}"]`,
    ) as HTMLInputElement | HTMLTextAreaElement | null;
    if (!input) throw new Error(`input not found: ${label}`);
    return input;
}

async function continueToForm() {
    await act(async () => {
        button('Continue').click();
    });
    await act(async () => {});
    await act(async () => {});
}

describe('QualificationPage — assessment main flow', () => {
    it('presents the default Annex IV questionnaire on a new project, with sidenav + top-right actions', async () => {
        await renderPage();
        const text = document.body.textContent ?? '';
        expect(text).toContain('Qualification');
        expect(text).toContain('Annex IV default');
        expect(text).toContain('Continue');
        // top-right action bar
        expect(button('Latest AI card')).toBeTruthy();
        expect(button('AI card versions')).toBeTruthy();
        expect(button('Questionnaire setup')).toBeTruthy();
        expect(button('Latest AI card').disabled).toBe(true);
        // section sidenav (default Annex IV sections)
        const navLinks = Array.from(
            document.querySelectorAll('.assessment-qual-nav a'),
        ).map((a) => (a.textContent ?? '').trim());
        expect(navLinks).toEqual([
            'Identification and use',
            'General description',
            'Development and design',
            'System components',
            'Risk identification',
        ]);
        // no modal/dialog on the landing
        expect(document.querySelector('.MuiDialog-root')).toBeNull();
    });

    it('Continue shows the inline full-screen questionnaire form (no dialog)', async () => {
        await renderPage();
        await continueToForm();

        expect(document.querySelector('.assessment-qual-form')).toBeTruthy();
        expect(document.querySelector('.MuiDialog-root')).toBeNull();
        expect(document.querySelector('.side-drawer-paper')).toBeNull();
        // sections render inline, with the default questions
        const sectionTitles = Array.from(
            document.querySelectorAll('.assessment-qual-section-title'),
        ).map((el) => (el.textContent ?? '').trim());
        expect(sectionTitles).toEqual([
            'Identification and use',
            'General description',
            'Development and design',
            'System components',
            'Risk identification',
        ]);
        expect(document.body.textContent).toContain(
            'If this version replaces an earlier one, describe what changed.',
        );
        expect(document.body.textContent).toContain('How was the system built, step by step?');
        expect(inputByLabel('q:annex-1:1a')).toBeTruthy();
        // selection was persisted through the existing API on Continue
        const put = calls.find((c) => c.method === 'PUT' && c.url.endsWith('/projects/p1/questionnaire'));
        expect(put?.body).toEqual({ questionnaire_id: 'annex-iv-default' });
        // top-right action bar stays consistent on the form screen
        expect(button('AI card versions')).toBeTruthy();
        expect(button('Questionnaire setup')).toBeTruthy();
    });

    it('imports a file to prefill the form, then saves and builds the AI card', async () => {
        await renderPage();
        await continueToForm();

        const fileInput = document.body.querySelector(
            'input[type="file"][accept*=".md"]',
        ) as HTMLInputElement;
        expect(fileInput).toBeTruthy();
        const file = new File(['# Noa'], 'noa-technical-documentation.md', {
            type: 'text/markdown',
        });
        await act(async () => {
            Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
            fileInput.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await act(async () => {});
        await act(async () => {});

        const prefillCall = calls.find((c) => c.url.includes('/qualification/prefill'));
        expect(prefillCall).toBeTruthy();
        expect(inputByLabel('q:annex-1:1a').value).toBe(
            'Version 0.1.0 is the first release.',
        );
        expect(inputByLabel('Description').value).toBe(
            'A conversational assistant on a web page.',
        );
        expect(document.body.textContent).toContain('noa-technical-documentation.md');
        // the prefilled risk chain is part of the form
        expect(document.body.textContent).toContain('Risk 1');

        await act(async () => {
            button('Save draft').click();
        });
        await act(async () => {});
        const save = calls.find(
            (c) => c.method === 'POST' && c.url.endsWith('/projects/p1/qualification'),
        );
        expect(save).toBeTruthy();
        const savedBody = save?.body as { questionnaire_id: string; answers: Record<string, unknown> };
        expect(savedBody.questionnaire_id).toBe('annex-iv-default');
        expect(savedBody.answers['q:annex-1:1a']).toBe('Version 0.1.0 is the first release.');
        expect((savedBody.answers['__blocks'] as Record<string, unknown>)).toBeTruthy();
        expect(document.body.textContent).toContain('answers · draft');

        await act(async () => {
            button('Save & build AI card').click();
        });
        await act(async () => {});
        await act(async () => {});
        expect(calls.some((c) => c.url.includes('/projects/p1/qualification/d1/complete'))).toBe(true);
        // back on the landing with the completed AI card version recorded
        expect(document.querySelector('.assessment-qual-form')).toBeNull();
        expect(document.body.textContent).toContain('Latest AI card: v1');
        expect(button('Latest AI card').disabled).toBe(false);
    });

    it('AI card versions and Questionnaire setup open inline panels; Back returns', async () => {
        await renderPage();

        await act(async () => {
            button('Questionnaire setup').click();
        });
        await act(async () => {});
        expect(document.body.textContent).toContain('Choose the questionnaire this project answers');
        expect(document.body.textContent).toContain('Annex IV default');
        expect(document.body.textContent).toContain('Selected');

        await act(async () => {
            button('Back').click();
        });
        await act(async () => {});

        await act(async () => {
            button('AI card versions').click();
        });
        await act(async () => {});
        expect(document.body.textContent).toContain('No AI card versions yet');

        await act(async () => {
            button('Back').click();
        });
        await act(async () => {});
        expect(document.body.textContent).toContain('Continue');
    });
});
