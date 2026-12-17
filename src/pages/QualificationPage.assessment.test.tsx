// @vitest-environment jsdom
//
// Assessment qualification main flow, aligned to the pilot Annex IV form:
// landing → Continue inline form → sections/sidenav/top actions → field types
// and option lists → components/risks repeating groups + conditional Third
// party → carousels + footer save-choice → prefill / save draft / save as vN.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import QualificationPage from './QualificationPage';
import { ANNEX_IV_QUESTION_FIELDS } from '../data/annexIvForm';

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
    questions: ANNEX_IV_QUESTION_FIELDS.map((f) => ({
        field: f.name,
        text: f.label,
        citation: f.citation ?? '',
        required: f.required,
        annexPoint: f.annexPoint,
    })),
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
    tags: { targetSystem: ['NarrowAI'], sector: ['PublicService'] },
    tagsFilled: ['targetSystem', 'sector'],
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
            impactTerm: 'DiscriminatoryTreatment',
            controlTerm: '',
            followUpControlTerm: '',
        },
    ],
    risksKept: false,
    risksProposed: 1,
    components: [
        {
            key: '',
            name: 'OpenAI model',
            role: 'Answers the question',
            type: 'llm',
            provider: 'third_party',
            providerName: 'OpenAI (gpt-4o-mini)',
        },
    ],
    componentsKept: false,
    componentsProposed: 1,
    picks: { systemType: 'NarrowAI', purpose: 'ProducingRecommendation' },
    picksProposed: 2,
    unmatched: [],
    unplaced: {
        systemName: 'Noa',
        systemVersion: 'v0.1.0',
        company: 'LIST',
        purpose: 'ProducingRecommendation',
        targetSystemTags: [
            'NaturalLanguageGeneration',
            'QuestionAnswering',
            'InformationRetrieval',
        ],
    },
};

let container: HTMLElement;
let root: Root;
let calls: { url: string; method: string; body: unknown }[];
let selection: string | null;
let qualifications: Record<string, unknown>[];
let completeResponse: Record<string, unknown> | null;
let patchResponse: Record<string, unknown> | null;
let patchErrorStatus: number | null;

function jsonResponse(payload: unknown, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => payload,
    };
}

beforeEach(() => {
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
    calls = [];
    selection = null;
    qualifications = [];
    completeResponse = null;
    patchResponse = null;
    patchErrorStatus = null;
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
                return Promise.resolve(
                    jsonResponse({
                        AISystem: ['NarrowAI', 'DecisionSupport'],
                        AISubject: ['VulnerablePerson'],
                        AIComponent: ['DecisionTree', 'TrainedModel'],
                        AIOperator: ['Police'],
                        Purpose: ['ProducingRecommendation', 'AssessingCreditworthiness'],
                        RiskSource: ['ErroneousInputData', 'BiasedTrainingData'],
                        Consequence: ['DegradedAccuracy', 'Bias'],
                        Impact: ['UnfavourableTreatment', 'DiscriminatoryTreatment'],
                        AreaOfImpact: ['Safety', 'Right'],
                    }),
                );
            }
            if (
                url.includes('/projects/p1/qualification/') &&
                url.includes('/nodes/') &&
                method === 'PUT'
            ) {
                if (patchErrorStatus !== null) {
                    return Promise.resolve(
                        jsonResponse({ detail: 'forbidden' }, patchErrorStatus),
                    );
                }
                const base = (qualifications[0] ?? {}) as Record<string, unknown>;
                const updated =
                    patchResponse ??
                    ({
                        ...base,
                        pid: 'd3',
                        system_version: {
                            ...((base['system_version'] as Record<string, unknown>) ?? {}),
                            pid: 'sv2',
                            number: 2,
                        },
                    } as Record<string, unknown>);
                qualifications = [
                    ...qualifications.filter((q) => q.pid !== updated.pid),
                    updated,
                ];
                return Promise.resolve(jsonResponse(updated));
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
                const draft = {
                    pid: 'd1',
                    questionnaire_id: body.questionnaire_id,
                    questionnaire_version: body.questionnaire_version ?? 1,
                    answers: body.answers,
                    system_card: null,
                    system_version: null,
                    status: 'draft',
                };
                qualifications = [...qualifications.filter((q) => q.pid !== 'd1'), draft];
                return Promise.resolve(jsonResponse(draft));
            }
            if (url.includes('/projects/p1/qualification/d1/complete')) {
                const draft = qualifications.find((q) => q.pid === 'd1');
                const completed = completeResponse ?? {
                    ...(draft ?? { pid: 'd1', questionnaire_id: 'annex-iv-default', answers: {} }),
                    pid: 'd2',
                    status: 'completed',
                    system_card: { view: { summary: { label: 'Noa' }, counts: { nodes: 5 } } },
                    system_version: {
                        pid: 'sv1',
                        project_id: 'p1',
                        number: 1,
                        revision: 1,
                        name: 'Noa',
                        version: '0.1.0',
                        provider: 'LIST',
                        description: '',
                        created_at: '2026-11-20T09:45:00Z',
                        created_by: 'alice',
                    },
                };
                qualifications = [
                    ...qualifications.filter(
                        (q) => q.pid !== 'd1' && q.pid !== completed.pid,
                    ),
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

function sectionButton(title: string): HTMLButtonElement {
    const found = Array.from(
        document.querySelectorAll<HTMLButtonElement>('.assessment-qual-nav button'),
    ).find((b) => (b.textContent ?? '').trim() === title);
    if (!found) throw new Error(`section button not found: ${title}`);
    return found;
}

async function goToSection(title: string) {
    await act(async () => {
        sectionButton(title).click();
    });
    await act(async () => {});
}

function inputByLabel(label: string): HTMLInputElement | HTMLTextAreaElement {
    const input = document.body.querySelector(
        `[aria-label="${label}"]`,
    ) as HTMLInputElement | HTMLTextAreaElement | null;
    if (!input) throw new Error(`input not found: ${label}`);
    return input;
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
    const el = document.getElementById(id);
    if (!el) throw new Error(`element #${id} not found`);
    return el as T;
}

function fieldInputByLabel(label: string): HTMLInputElement | HTMLTextAreaElement {
    const labelEl = Array.from(document.querySelectorAll('label')).find((l) =>
        (l.textContent ?? '').trim().startsWith(label),
    );
    const id = labelEl?.getAttribute('for');
    if (id) {
        const el = document.getElementById(id);
        if (el) return el as HTMLInputElement | HTMLTextAreaElement;
    }
    const container = labelEl?.closest('.MuiFormControl-root');
    const el = container?.querySelector('input, textarea');
    if (!el) throw new Error(`field not found: ${label}`);
    return el as HTMLInputElement | HTMLTextAreaElement;
}

async function typeInto(
    input: HTMLInputElement | HTMLTextAreaElement,
    value: string,
) {
    await act(async () => {
        const proto =
            input instanceof HTMLTextAreaElement
                ? HTMLTextAreaElement.prototype
                : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')!.set!;
        setter.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
    });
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
        expect(button('Latest AI card')).toBeTruthy();
        expect(button('AI card versions')).toBeTruthy();
        expect(button('Questionnaire setup')).toBeTruthy();
        expect(button('Latest AI card').disabled).toBe(true);
        const navLinks = Array.from(
            document.querySelectorAll('.assessment-qual-nav button'),
        ).map((a) => (a.textContent ?? '').trim());
        expect(navLinks).toEqual([
            'Identification and use',
            'General description',
            'Development and design',
            'System components',
            'Risk identification',
        ]);
        expect(document.querySelector('.MuiDialog-root')).toBeNull();
        // New project flow has no AI card entry, so no nav divider.
        expect(document.querySelector('.assessment-qual-nav-divider')).toBeNull();
    });

    it('Continue shows the inline full-screen form (no dialog) with the Identification panel and exact field types/options', async () => {
        await renderPage();
        await continueToForm();

        expect(document.querySelector('.assessment-qual-form')).toBeTruthy();
        expect(document.querySelector('.MuiDialog-root')).toBeNull();
        expect(document.querySelector('.side-drawer-paper')).toBeNull();
        expect(document.querySelectorAll('.assessment-qual-nav button').length).toBe(5);

        // Start from a document
        expect(document.body.textContent).toContain('Start from a document');
        const documentInput = byId<HTMLInputElement>('document');
        expect(documentInput.type).toBe('file');
        expect(documentInput.accept).toBe('.pdf,.docx,.txt,.md,.markdown');
        expect(document.body.textContent).toContain('Identification');

        // Identification fields: required text inputs + placeholders/citations
        const systemName = byId<HTMLInputElement>('systemName');
        expect(systemName.required).toBe(true);
        expect(systemName.placeholder).toBe('e.g. ShelfScan Vision');
        expect(byId<HTMLInputElement>('systemVersion').required).toBe(true);
        expect(byId<HTMLInputElement>('company').required).toBe(true);
        expect(document.body.textContent).toContain('Annex IV 1(a)');

        // Selects and their full option lists
        const provider = byId<HTMLSelectElement>('providerTerm');
        expect(provider.options.length).toBe(18);
        expect(provider.options[0].textContent).toBe('Not chosen');
        expect(byId<HTMLSelectElement>('systemType').options.length).toBe(14);
        expect(byId<HTMLSelectElement>('purpose').options.length).toBe(123);
        expect(byId<HTMLSelectElement>('deployerTerm').options.length).toBe(18);

        // Textareas: rows / maxlength / counter
        const description = byId<HTMLTextAreaElement>('description');
        expect(description.rows).toBe(3);
        expect(description.maxLength).toBe(2000);
        expect(document.body.textContent).toContain('0 / 2000');
        expect(byId<HTMLTextAreaElement>('targetUseCase').rows).toBe(3);
        expect(byId<HTMLTextAreaElement>('targetUsers').rows).toBe(2);
        expect(byId<HTMLTextAreaElement>('intendedDeployers').rows).toBe(2);
        expect(document.body.textContent).toContain('Target users and people affected');

        // Multiselects: capabilities picker (32 options) + 11/4/3 toggle chips
        const capabilityPicker = byId<HTMLSelectElement>('targetSystemPick');
        expect(capabilityPicker.options.length).toBe(32 + 1); // placeholder + 32 options
        expect(capabilityPicker.options[0].textContent).toBe('Add a capability…');
        expect(document.querySelectorAll('.assessment-qual-chip-toggle').length).toBe(11 + 4 + 3);
        expect(document.body.textContent).toContain('Application domains');
        expect(document.body.textContent).toContain('How the system reaches the market');
        expect(document.body.textContent).toContain('Where the system is used');

        const put = calls.find(
            (c) => c.method === 'PUT' && c.url.endsWith('/projects/p1/questionnaire'),
        );
        expect(put?.body).toEqual({ questionnaire_id: 'annex-iv-default' });
    });

    it('renders General description / Development and design questions with carousel paging', async () => {
        await renderPage();
        await continueToForm();

        await goToSection('General description');
        expect(document.querySelectorAll('[id^="q:annex-1:"]').length).toBe(5);
        expect(byId<HTMLTextAreaElement>('q:annex-1:1a').required).toBe(true);
        expect(byId<HTMLTextAreaElement>('q:annex-1:1b').required).toBe(false);
        expect(document.body.textContent).toContain('Annex IV(1)(a)');
        expect(document.body.textContent).toContain('where applicable');
        expect(document.querySelector('.assessment-qual-carousel-count')?.textContent).toBe(
            'Page 1 of 2',
        );
        expect(
            document.querySelector<HTMLButtonElement>('.assessment-qual-carousel-prev')?.disabled,
        ).toBe(true);
        expect(document.querySelectorAll('.assessment-qual-carousel-dot').length).toBe(2);

        await act(async () => {
            document.querySelector<HTMLButtonElement>('.assessment-qual-carousel-next')!.click();
        });
        await act(async () => {});
        expect(document.querySelector('.assessment-qual-carousel-count')?.textContent).toBe(
            'Page 2 of 2',
        );
        expect(document.querySelectorAll('[id^="q:annex-1:"]').length).toBe(1);
        expect(byId<HTMLTextAreaElement>('q:annex-1:1gh')).toBeTruthy();

        await goToSection('Development and design');
        expect(document.querySelectorAll('[id^="q:annex-2:"]').length).toBe(5);
        expect(byId<HTMLTextAreaElement>('q:annex-2:2b').rows).toBe(5);
        expect(byId<HTMLTextAreaElement>('q:annex-2:2d').required).toBe(false);
        await act(async () => {
            document.querySelector<HTMLButtonElement>('.assessment-qual-carousel-dot:last-child')!.click();
        });
        await act(async () => {});
        expect(document.querySelector('.assessment-qual-carousel-count')?.textContent).toBe(
            'Page 2 of 2',
        );
        expect(document.querySelectorAll('[id^="q:annex-2:"]').length).toBe(3);
        expect(byId<HTMLTextAreaElement>('q:annex-2:2g').rows).toBe(5);
    });

    it('renders System components repeating group with conditional Third party', async () => {
        await renderPage();
        await continueToForm();
        await goToSection('System components');

        expect(document.body.textContent).toContain('+ Add a component');
        await act(async () => {
            button('+ Add a component').click();
        });
        await act(async () => {});
        const name = byId<HTMLInputElement>('component:0:name');
        expect(name.required).toBe(true);
        expect(name.maxLength).toBe(120);
        const type = byId<HTMLSelectElement>('component:0:type');
        expect(type.options.length).toBe(31);
        expect(Array.from(type.querySelectorAll('optgroup')).map((g) => g.label)).toEqual([
            'Standard types',
            'Other types',
        ]);
        const provider = byId<HTMLSelectElement>('component:0:provider');
        expect(Array.from(provider.options).map((o) => o.value)).toEqual([
            'in_house',
            'third_party',
        ]);
        // In-house by default → no Third party input.
        expect(document.getElementById('component:0:providerName')).toBeNull();

        await act(async () => {
            provider.value = 'third_party';
            provider.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await act(async () => {});
        const thirdParty = inputByLabel('Third party') as HTMLInputElement;
        expect(thirdParty.required).toBe(true);
        expect(thirdParty.placeholder).toBe('the third party, e.g. OpenAI');

        // Add a second component → carousel Component 1 of 2.
        await act(async () => {
            button('+ Add a component').click();
        });
        await act(async () => {});
        expect(document.querySelector('.assessment-qual-carousel-count')?.textContent).toBe(
            'Component 2 of 2',
        );
        expect(document.querySelectorAll('.assessment-qual-carousel-dot').length).toBe(2);
        await act(async () => {
            document.querySelector<HTMLButtonElement>('.assessment-qual-carousel-prev')!.click();
        });
        await act(async () => {});
        expect(document.querySelector('.assessment-qual-carousel-count')?.textContent).toBe(
            'Component 1 of 2',
        );
    });

    it('renders Risk identification repeating group with terms, groups and area chips', async () => {
        await renderPage();
        await continueToForm();
        await goToSection('Risk identification');

        await act(async () => {
            button('+ Add another risk').click();
        });
        await act(async () => {});
        const risk = byId<HTMLTextAreaElement>('risk:0:risk');
        expect(risk.required).toBe(true);
        expect(risk.rows).toBe(2);
        const sourceTerm = byId<HTMLSelectElement>('risk:0:sourceTerm');
        expect(sourceTerm.getAttribute('aria-label')).toBe('What causes it: term');
        expect(sourceTerm.options.length).toBe(45);
        expect(sourceTerm.required).toBe(true);
        const consequenceTerm = byId<HTMLSelectElement>('risk:0:consequenceTerm');
        expect(consequenceTerm.options.length).toBe(8);
        const impactTerm = byId<HTMLSelectElement>('risk:0:impactTerm');
        expect(impactTerm.options.length).toBe(10);
        expect(impactTerm.getAttribute('aria-label')).toBe('Kind of harm: term');
        const affected = byId<HTMLSelectElement>('risk:0:affected');
        expect(affected.options.length).toBe(22);
        expect(Array.from(affected.querySelectorAll('optgroup')).map((g) => g.label)).toEqual([
            'Standard groups',
            'Other groups',
        ]);
        // 7 What is affected chips
        expect(document.querySelectorAll('.assessment-qual-chips .assessment-qual-chip-toggle').length).toBe(7);
        expect(document.body.textContent).toContain('Which weakness in the system makes it possible');
        expect(document.body.textContent).toContain('What is affected');

        await act(async () => {
            button('+ Add another risk').click();
        });
        await act(async () => {});
        expect(document.querySelector('.assessment-qual-carousel-count')?.textContent).toBe(
            'Risk 2 of 2',
        );
        expect(document.querySelectorAll('.assessment-qual-carousel-dot').length).toBe(2);
    });

    it('shows the footer save-choice radios and save actions', async () => {
        await renderPage();
        await continueToForm();
        expect(document.body.textContent).toContain('What does this save do?');
        const radios = Array.from(
            document.querySelectorAll<HTMLInputElement>('input[type="radio"][name="change"]'),
        );
        expect(radios.map((r) => r.value)).toEqual(['system', 'correction']);
        expect(radios.some((r) => r.checked)).toBe(false);
        expect(document.body.textContent).toContain('The system changed (new version)');
        expect(document.body.textContent).toContain(
            'Correcting the description of Version 1 (saved as Version 1, revision 2)',
        );
        expect(button('Save as v1').disabled).toBe(true);
        await act(async () => {
            radios[0].click();
        });
        await act(async () => {});
        expect(button('Save as v1').disabled).toBe(false);
        expect(button('Save draft')).toBeTruthy();
        expect(button('Cancel')).toBeTruthy();
    });

    it('imports a file to prefill the form, then saves and builds the AI card', async () => {
        await renderPage();
        await continueToForm();

        const fileInput = byId<HTMLInputElement>('document');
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
        expect(document.body.textContent).toContain('noa-technical-documentation.md');
        // Identification metadata + description + tags filled on the active section
        expect(byId<HTMLInputElement>('systemName').value).toBe('Noa');
        expect(byId<HTMLInputElement>('systemVersion').value).toBe('v0.1.0');
        expect(byId<HTMLInputElement>('company').value).toBe('LIST');
        expect(byId<HTMLSelectElement>('systemType').value).toBe('NarrowAI');
        expect(byId<HTMLTextAreaElement>('description').value).toBe(
            'A conversational assistant on a web page.',
        );
        expect(document.body.textContent).toContain('1 selected.');

        await goToSection('General description');
        expect(byId<HTMLTextAreaElement>('q:annex-1:1a').value).toBe(
            'Version 0.1.0 is the first release.',
        );
        await goToSection('Risk identification');
        expect(byId<HTMLTextAreaElement>('risk:0:risk').value).toContain('A person is referred');
        expect(byId<HTMLSelectElement>('risk:0:sourceTerm').value).toBe(
            'InaccurateRecommendation',
        );

        await goToSection('System components');
        // the uploaded document's Components block filled the repeating group
        expect(document.body.textContent).toContain('Component 1');
        expect(byId<HTMLInputElement>('component:0:name').value).toBe('OpenAI model');
        expect(byId<HTMLSelectElement>('component:0:provider').value).toBe('third_party');
        expect(inputByLabel('Third party').value).toBe('OpenAI (gpt-4o-mini)');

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
        expect(savedBody.answers['systemName']).toBe('Noa');
        expect(savedBody.answers['company']).toBe('LIST');
        const blocks = savedBody.answers['__blocks'] as Record<string, unknown>;
        expect((blocks.profile as Record<string, unknown>).description).toBe(
            'A conversational assistant on a web page.',
        );
        expect((blocks.tags as Record<string, unknown>).targetSystem).toEqual([
            'NaturalLanguageGeneration',
            'QuestionAnswering',
            'InformationRetrieval',
        ]);
        expect((blocks.components as Array<Record<string, unknown>>)[0].name).toBe(
            'OpenAI model',
        );
        expect((blocks.components as Array<Record<string, unknown>>)[0].providerName).toBe(
            'OpenAI (gpt-4o-mini)',
        );
        expect((blocks.risks as Array<Record<string, unknown>>)[0].risk).toContain(
            'A person is referred',
        );
        expect(document.body.textContent).toContain('answers · draft');

        // Choose the save-choice, then save as v1 (new project has no card yet).
        await act(async () => {
            const radio = document.querySelector<HTMLInputElement>(
                'input[type="radio"][name="change"][value="system"]',
            )!;
            radio.click();
        });
        await act(async () => {});
        await act(async () => {
            button('Save as v1').click();
        });
        await act(async () => {});
        await act(async () => {});
        expect(calls.some((c) => c.url.includes('/projects/p1/qualification/d1/complete'))).toBe(true);
        expect(document.querySelector('.assessment-qual-form')).toBeNull();
        // Saving returns to the readonly saved card view, with the AI card nav item.
        expect(document.querySelector('.assessment-qual-saved')).toBeTruthy();
        expect(document.body.textContent).toContain('AI card · Version 1');
        expect(document.body.textContent).toContain('Update the answers');
        expect(document.body.textContent).toContain('Questionnaire: Annex IV default v1');
        expect(
            Array.from(document.querySelectorAll('.assessment-qual-nav button')).map((b) =>
                (b.textContent ?? '').trim(),
            ),
        ).toEqual([
            'Identification and use',
            'General description',
            'Development and design',
            'System components',
            'Risk identification',
            'AI card',
        ]);
        expect(button('Latest AI card').disabled).toBe(false);
    });

    function savedCard(over: Record<string, unknown> = {}) {
        return {
            pid: 'd2',
            questionnaire_id: 'annex-iv-default',
            questionnaire_version: 1,
            answers: {
                systemName: 'Noa',
                systemVersion: 'v0.1.0',
                company: 'Luxembourg Institute of Science and Technology (LIST)',
                systemType: 'NarrowAI',
                purpose: 'ProducingRecommendation',
                'q:annex-1:1a': 'The saved first answer.',
                __blocks: {
                    profile: {
                        description: 'Saved description of the assistant.',
                        targetUseCase: 'Referral to the right service.',
                    },
                    tags: {
                        targetSystem: ['NaturalLanguageGeneration'],
                        sector: ['PublicService'],
                    },
                    components: [
                        {
                            key: 'c1',
                            name: 'OpenAI model',
                            role: 'Answers the question',
                            type: 'llm',
                            provider: 'third_party',
                            providerName: 'OpenAI (gpt-4o-mini)',
                        },
                    ],
                    risks: [
                        {
                            risk: 'A person is sent to the wrong service',
                            source: 'The model misreads the need',
                            sourceTerm: 'InaccurateRecommendation',
                            vulnerability: '',
                            consequence: 'The person does not get help',
                            consequenceTerm: 'Bias',
                            impactTerm: 'DiscriminatoryTreatment',
                            affected: 'VulnerablePerson',
                            impactAreas: ['RightToNondiscrimination'],
                            control: '',
                            followUpControl: '',
                            controlTerm: '',
                            followUpControlTerm: '',
                        },
                    ],
                },
            },
            system_card: {
                format: 'airo-min',
                provider: 'backend-fallback',
                nodes: 0,
                triples: 0,
                card: { summary: { label: 'qualification summary (no service configured)' } },
            },
            system_card_jsonld: JSON.stringify({ provider: 'backend-fallback', nodes: 0 }),
            system_version: {
                pid: 'sv1',
                project_id: 'p1',
                number: 1,
                revision: 1,
                name: 'Noa',
                version: 'v0.1.0',
                provider: 'LIST',
                description: '',
                created_at: '2026-11-20T09:45:00Z',
                created_by: 'alice',
            },
            status: 'completed',
            ...over,
        };
    }

    it('shows saved answers readonly, with Update the answers opening the prefilled editor', async () => {
        qualifications = [savedCard()];
        await renderPage();

        expect(document.querySelector('.assessment-qual-saved')).toBeTruthy();
        expect(document.querySelector('.assessment-qual-form')).toBeNull();
        expect(document.getElementById('systemName')).toBeNull();
        const savedHead = document.querySelector('.assessment-qual-saved-head')?.textContent ?? '';
        expect(savedHead).toContain('AI card · Version 1');
        expect(savedHead).toContain('Noa');
        expect(savedHead).toContain('Luxembourg Institute of Science and Technology (LIST)');
        expect(savedHead).toContain('System release v0.1.0');
        expect(savedHead).toContain('saved 2026-11-20 09:45 UTC');
        expect(savedHead).toContain('Questionnaire: Annex IV default v1');
        expect(button('Update the answers')).toBeTruthy();
        const nav = document.querySelector('.assessment-qual-nav');
        const divider = nav?.querySelector('.assessment-qual-nav-divider');
        expect(divider).toBeTruthy();
        expect(divider?.getAttribute('role')).toBe('separator');
        expect(nav?.lastElementChild?.textContent?.trim()).toBe('AI card');
        expect(divider?.nextElementSibling?.textContent?.trim()).toBe('AI card');
        // saved identification values are text, not editable inputs
        expect(document.querySelector('.assessment-qual-saved')?.textContent).toContain('Noa');
        expect(document.querySelector('.assessment-qual-saved')?.textContent).toContain(
            'Saved description of the assistant.',
        );

        await goToSection('General description');
        expect(document.querySelector('.assessment-qual-saved')?.textContent).toContain(
            'The saved first answer.',
        );
        expect(document.querySelector('.assessment-qual-form')).toBeNull();

        await goToSection('System components');
        expect(document.querySelector('.assessment-qual-saved')?.textContent).toContain(
            'OpenAI model',
        );
        expect(document.querySelector('.assessment-qual-saved')?.textContent).toContain(
            'OpenAI (gpt-4o-mini)',
        );

        await goToSection('Risk identification');
        const riskText = document.querySelector('.assessment-qual-saved')?.textContent ?? '';
        expect(riskText).toContain('A person is sent to the wrong service');
        expect(riskText).toContain('Inaccurate Recommendation');
        expect(riskText).toContain('Right To Non-discrimination');
        expect(riskText).toContain('Vulnerable Person');

        await goToSection('Identification and use');
        await act(async () => {
            button('Update the answers').click();
        });
        await act(async () => {});
        await act(async () => {});
        expect(document.querySelector('.assessment-qual-form')).toBeTruthy();
        expect(byId<HTMLInputElement>('systemName').value).toBe('Noa');
        expect(byId<HTMLTextAreaElement>('description').value).toBe(
            'Saved description of the assistant.',
        );
        await goToSection('System components');
        expect(byId<HTMLInputElement>('component:0:name').value).toBe('OpenAI model');
        expect(document.body.textContent).toContain('What does this save do?');
        expect(
            document.querySelectorAll('input[type="radio"][name="change"]').length,
        ).toBe(2);
    });

    it('shows the AI card nav page with overview, downloads and the fallback notice', async () => {
        qualifications = [savedCard()];
        const blobs: Blob[] = [];
        vi.stubGlobal('URL', {
            ...URL,
            createObjectURL: vi.fn((blob: Blob) => {
                blobs.push(blob);
                return 'blob:ai-card';
            }),
            revokeObjectURL: vi.fn(),
        });
        await renderPage();

        const navTexts = Array.from(
            document.querySelectorAll('.assessment-qual-nav button'),
        ).map((b) => (b.textContent ?? '').trim());
        expect(navTexts[navTexts.length - 1]).toBe('AI card');

        await goToSection('AI card');
        const page = document.querySelector('.assessment-qual-ai-card');
        expect(page).toBeTruthy();
        const text = page?.textContent ?? '';
        expect(text).toContain('AI card · Version 1');
        expect(text).toContain('Noa');
        expect(text).toContain('backend-fallback');
        expect(text).toContain('qualification summary (no service configured)');
        expect(text).toContain('6 answers · 1 components · 1 risks');
        // honest empty state: no graph canvas when the fallback card has no view/graph
        expect(text).toContain('summary fallback');
        expect(text).toContain('ontology service is not configured');
        expect(document.querySelector('.react-flow')).toBeNull();
        expect(document.querySelector('.assessment-qual-ai-modes')).toBeNull();

        const pdf = Array.from(document.querySelectorAll('a')).find((a) =>
            (a.textContent ?? '').includes('Download PDF'),
        ) as HTMLAnchorElement | undefined;
        expect(pdf).toBeTruthy();
        expect(pdf?.getAttribute('href')).toContain(
            '/projects/p1/qualification/d2/ai-card.pdf',
        );
        expect(pdf?.getAttribute('download')).toBe('noa_v0.1.0_v1_ai_card.pdf');

        await act(async () => {
            button('Download JSON').click();
        });
        await act(async () => {
            button('JSON-LD').click();
        });
        expect(blobs.length).toBe(2);
        const json = JSON.parse(await blobs[0].text()) as Record<string, unknown>;
        expect((json['card'] as Record<string, unknown>)['summary']).toEqual({
            label: 'qualification summary (no service configured)',
        });
        expect(await blobs[1].text()).toBe(JSON.stringify({ provider: 'backend-fallback', nodes: 0 }));
    });

    it('reuses CardGraph on the AI card page when the card has a view', async () => {
        const view = {
            system: {
                id: 'sys1',
                label: 'Noa',
                cls: 'AISystem',
                vair: 'DecisionSupport',
                fullText: 'Noa',
            },
            rows: [],
            chains: [],
        };
        qualifications = [
            savedCard({
                system_card: {
                    format: 'airo',
                    provider: 'ontology-service',
                    view,
                    card: { summary: { label: 'Noa card' } },
                },
                system_card_jsonld: JSON.stringify({ '@id': 'sys1', label: 'Noa' }),
            }),
        ];
        await renderPage();
        await goToSection('AI card');
        expect(document.querySelector('.assessment-qual-card-graph')).toBeTruthy();
        expect(document.querySelector('.assessment-qual-ai-empty')).toBeNull();
        expect(document.querySelector('.react-flow')).toBeTruthy();
        const modes = Array.from(
            document.querySelectorAll<HTMLButtonElement>('.assessment-qual-ai-modes button'),
        );
        expect(modes.map((b) => (b.textContent ?? '').trim())).toEqual(['Graph', 'List']);
        expect(modes[0].getAttribute('aria-pressed')).toBe('true');

        // Clicking a graph node opens the shared node editor dialog.
        const graphNode = document.querySelector('.graph-node') as HTMLElement;
        expect(graphNode).toBeTruthy();
        await act(async () => {
            graphNode.click();
        });
        await act(async () => {});
        const dialog = document.querySelector('.MuiDialog-root');
        expect(dialog).toBeTruthy();
        const dialogText = dialog?.textContent ?? '';
        expect(dialogText).toContain('Name');
        expect(dialogText).toContain('Vocabulary term');
        expect(dialogText).toContain('Why (recorded on the card)');
        expect(dialogText).toContain('Source text (Full text)');
        expect(dialogText).toContain('Currently: DecisionSupport');
        expect(fieldInputByLabel('Name').value).toBe('Noa');
        expect(button('Save correction').disabled).toBe(true);
        await act(async () => {
            button('Cancel').click();
        });
        await act(async () => {});
        expect(document.querySelector('.MuiDialog-root')).toBeNull();
    });

    it('shows the ontology list view with coverage, rows, risk chains and additional docs', async () => {
        const view = {
            system: {
                id: 'system',
                label: 'Noa v0.1.0',
                cls: 'AISystem',
                vair: 'NarrowAI',
                fullText: null,
                provenance: 'form',
            },
            coverage: { summary: 'Annex IV coverage: 14 of 14 points.' },
            rows: [
                {
                    property: 'hasPurpose',
                    label: 'Purpose',
                    citation: 'Art 3(12); Annex IV 1(a)',
                    nodes: [
                        {
                            id: 'purpose',
                            label: 'Referral to the right service',
                            cls: 'Purpose',
                            vair: 'ProducingRecommendation',
                            fullText: 'Referral to the right service',
                            provenance: 'form',
                            termExpected: true,
                        },
                    ],
                },
                {
                    property: 'hasComponent',
                    label: 'Components',
                    citation: 'Annex IV 2(c)',
                    nodes: [
                        {
                            id: 'component-c1',
                            label: 'Guardrail prompt',
                            cls: 'AIComponent',
                            vair: null,
                            provenance: 'form',
                            termNotApplicable: true,
                        },
                    ],
                },
            ],
            chains: [
                {
                    risk: {
                        id: 'risk0',
                        label: 'Wrong service recommended',
                        cls: 'Risk',
                        vair: null,
                        provenance: 'form',
                        termExpected: false,
                    },
                    source: {
                        id: 'risk0_source',
                        label: 'The model misreads the need',
                        cls: 'RiskSource',
                        vair: 'ErroneousInputData',
                        provenance: 'form',
                        termExpected: true,
                    },
                    vulnerability: {
                        id: 'risk0_vulnerability',
                        label: 'No check on the need',
                        cls: 'Vulnerability',
                        vair: null,
                        provenance: 'form',
                        termExpected: false,
                    },
                    consequence: {
                        id: 'risk0_consequence',
                        label: 'Person does not get help',
                        cls: 'Consequence',
                        vair: 'DegradedAccuracy',
                        provenance: 'form',
                        termExpected: true,
                    },
                    impact: {
                        id: 'risk0_impact',
                        label: 'Unfavourable treatment',
                        cls: 'Impact',
                        vair: 'UnfavourableTreatment',
                        provenance: 'form',
                        termExpected: true,
                    },
                    stakeholder: {
                        id: 'subject_VulnerablePerson',
                        label: 'Vulnerable person',
                        cls: 'AISubject',
                        vair: 'VulnerablePerson',
                        provenance: 'form',
                        termExpected: true,
                    },
                    areas: [
                        {
                            id: 'area_Safety',
                            label: 'Safety',
                            cls: 'AreaOfImpact',
                            vair: 'Safety',
                            provenance: 'form',
                            termExpected: true,
                        },
                    ],
                    citation: 'Art 9(2); Annex IV 5',
                },
                {
                    risk: {
                        id: 'risk1',
                        label: 'Personal data exposed',
                        cls: 'Risk',
                        vair: null,
                        provenance: 'form',
                        termExpected: false,
                    },
                    source: null,
                    vulnerability: null,
                    consequence: null,
                    impact: null,
                    stakeholder: null,
                    areas: [],
                    citation: 'Art 9(2); Annex IV 5',
                },
            ],
            additionalDocumentation: [
                {
                    form: 'Acme AI policy',
                    entries: [
                        {
                            key: 's-acme:q2',
                            question: 'Who signs off releases?',
                            citation: 'Acme AI policy §2',
                            answer: 'The board signs off each release.',
                        },
                    ],
                },
            ],
        };
        qualifications = [
            savedCard({
                system_card: {
                    format: 'airo-min',
                    provider: 'backend-ontology',
                    nodes: 20,
                    triples: 60,
                    view,
                    card: { summary: { label: 'Noa v0.1.0' } },
                },
                system_card_jsonld: JSON.stringify({ '@graph': [{ '@id': 'system' }] }),
            }),
        ];
        await renderPage();
        await goToSection('AI card');
        expect(document.querySelector('.react-flow')).toBeTruthy();
        const modeButton = (label: string) =>
            Array.from(
                document.querySelectorAll<HTMLButtonElement>('.assessment-qual-ai-modes button'),
            ).find((b) => (b.textContent ?? '').trim() === label)!;
        await act(async () => {
            modeButton('List').click();
        });
        await act(async () => {});
        expect(document.querySelector('.assessment-qual-onto-list')).toBeTruthy();
        expect(document.querySelector('.react-flow')).toBeNull();
        expect(modeButton('List').getAttribute('aria-pressed')).toBe('true');
        const listText = document.querySelector('.assessment-qual-onto-list')?.textContent ?? '';
        expect(listText).toContain('Annex IV coverage: 14 of 14 points.');
        expect(listText).toContain('Identification and use');
        expect(listText).toContain('Purpose');
        expect(listText).toContain('Art 3(12); Annex IV 1(a)');
        expect(listText).toContain('Referral to the right service');
        expect(listText).toContain('ProducingRecommendation');
        expect(listText).toContain('Guardrail prompt');
        expect(listText).toContain('AIComponent');
        expect(listText).toContain('Risk identification');
        expect(listText).toContain('Risk 1 of 2');
        expect(listText).toContain('Risk 2 of 2');
        expect(listText).toContain('Art 9(2); Annex IV 5');
        for (const step of [
            'caused by',
            'exploiting',
            'the risk',
            'leading to',
            'impact',
            'affecting',
            'areas',
        ]) {
            expect(listText).toContain(step);
        }
        expect(listText).toContain('Wrong service recommended');
        expect(listText).toContain('The model misreads the need');
        expect(listText).toContain('ErroneousInputData');
        expect(listText).toContain('No check on the need');
        expect(listText).toContain('DegradedAccuracy');
        expect(listText).toContain('UnfavourableTreatment');
        expect(listText).toContain('VulnerablePerson');
        expect(listText).toContain('Safety');
        expect(listText).toContain('Additional documentation: Acme AI policy');
        expect(listText).toContain('Who signs off releases?');
        expect(listText).toContain('Acme AI policy §2');
        expect(listText).toContain('The board signs off each release.');
        expect(document.querySelectorAll('.assessment-qual-onto-table tr').length).toBe(2);
        expect(document.querySelectorAll('.assessment-qual-onto-chain').length).toBe(2);

        await act(async () => {
            modeButton('Graph').click();
        });
        await act(async () => {});
        expect(document.querySelector('.assessment-qual-onto-list')).toBeNull();
        expect(document.querySelector('.react-flow')).toBeTruthy();
    });

    function editableCardView(overrides: Record<string, unknown> = {}) {
        return {
            system: {
                id: 'system',
                label: 'Noa v0.1.0',
                cls: 'AISystem',
                vair: 'NarrowAI',
                fullText: 'Noa v0.1.0',
                provenance: 'form',
            },
            coverage: { summary: 'Annex IV coverage: 1 of 14 points.' },
            rows: [
                {
                    property: 'hasPurpose',
                    label: 'Purpose',
                    citation: 'Art 3(12); Annex IV 1(a)',
                    nodes: [
                        {
                            id: 'purpose',
                            label: 'Referral to the right service',
                            cls: 'Purpose',
                            vair: 'ProducingRecommendation',
                            fullText: 'Referral to the right service',
                            provenance: 'form',
                            termExpected: true,
                        },
                    ],
                },
            ],
            chains: [
                {
                    risk: {
                        id: 'risk0',
                        label: 'Wrong service recommended',
                        cls: 'Risk',
                        vair: null,
                        provenance: 'form',
                        termExpected: false,
                    },
                    source: {
                        id: 'risk0_source',
                        label: 'The model misreads the need',
                        cls: 'RiskSource',
                        vair: 'ErroneousInputData',
                        provenance: 'form',
                        termExpected: true,
                    },
                    vulnerability: null,
                    consequence: {
                        id: 'risk0_consequence',
                        label: 'Person does not get help',
                        cls: 'Consequence',
                        vair: 'DegradedAccuracy',
                        provenance: 'form',
                        termExpected: true,
                    },
                    impact: {
                        id: 'risk0_impact',
                        label: 'Unfavourable treatment',
                        cls: 'Impact',
                        vair: 'UnfavourableTreatment',
                        provenance: 'form',
                        termExpected: true,
                    },
                    stakeholder: {
                        id: 'subject_VulnerablePerson',
                        label: 'Vulnerable person',
                        cls: 'AISubject',
                        vair: 'VulnerablePerson',
                        provenance: 'form',
                        termExpected: true,
                    },
                    areas: [],
                    citation: 'Art 9(2); Annex IV 5',
                },
            ],
            additionalDocumentation: [],
            ...overrides,
        };
    }

    it('opens the editor from a list node chip and saves a correction that updates graph and list', async () => {
        const baseView = editableCardView();
        const baseCard = savedCard({
            system_card: {
                format: 'airo-min',
                provider: 'backend-ontology',
                nodes: 20,
                triples: 60,
                view: baseView,
                card: { summary: { label: 'Noa v0.1.0' } },
            },
            system_card_jsonld: JSON.stringify({ '@graph': [{ '@id': 'system' }] }),
        });
        qualifications = [baseCard];
        const updatedView = editableCardView({
            rows: [
                {
                    property: 'hasPurpose',
                    label: 'Purpose',
                    citation: 'Art 3(12); Annex IV 1(a)',
                    nodes: [
                        {
                            id: 'purpose',
                            label: 'Updated referral purpose',
                            cls: 'Purpose',
                            vair: 'AssessingCreditworthiness',
                            fullText: 'Referral to the right service',
                            reviewNote: 'Checked by reviewer',
                            provenance: 'reviewed',
                            termExpected: true,
                        },
                    ],
                },
            ],
        });
        patchResponse = {
            ...baseCard,
            pid: 'd3',
            system_version: {
                ...(baseCard.system_version as Record<string, unknown>),
                pid: 'sv2',
                number: 2,
            },
            system_card: {
                ...(baseCard.system_card as Record<string, unknown>),
                view: updatedView,
                card: { summary: { label: 'Noa v0.1.0' } },
            },
        };
        await renderPage();
        await goToSection('AI card');
        const modeButton = (label: string) =>
            Array.from(
                document.querySelectorAll<HTMLButtonElement>('.assessment-qual-ai-modes button'),
            ).find((b) => (b.textContent ?? '').trim() === label)!;
        await act(async () => {
            modeButton('List').click();
        });
        await act(async () => {});
        const chip = Array.from(
            document.querySelectorAll<HTMLButtonElement>('.assessment-qual-node-chip--editable'),
        ).find((b) => (b.textContent ?? '').includes('Referral to the right service'))!;
        expect(chip).toBeTruthy();
        expect(chip.tagName).toBe('BUTTON');
        expect(chip.textContent).toContain('Edit');
        await act(async () => {
            chip.click();
        });
        await act(async () => {});
        const dialog = document.querySelector('.MuiDialog-root');
        expect(dialog).toBeTruthy();
        expect(dialog?.textContent).toContain('Name');
        expect(dialog?.textContent).toContain('Vocabulary term');
        expect(dialog?.textContent).toContain('Why (recorded on the card)');
        expect(dialog?.textContent).toContain('Currently: ProducingRecommendation');
        expect(fieldInputByLabel('Name').value).toBe('Referral to the right service');
        expect(button('Save correction').disabled).toBe(true);

        // An empty Name cannot be saved.
        await typeInto(fieldInputByLabel('Name'), '');
        expect(button('Save correction').disabled).toBe(true);
        await typeInto(fieldInputByLabel('Name'), 'Updated referral purpose');
        expect(button('Save correction').disabled).toBe(false);
        await typeInto(
            fieldInputByLabel('Why (recorded on the card)'),
            'Checked by reviewer',
        );
        // The vocabulary is loaded for the assessment flow: pick a term of the node's class.
        const select = document.querySelector(
            '.MuiDialog-root .MuiSelect-select',
        ) as HTMLElement | null;
        expect(select).toBeTruthy();
        await act(async () => {
            select!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        });
        await act(async () => {});
        const termOptions = Array.from(document.querySelectorAll('[role="option"]'));
        expect(termOptions.map((o) => (o.textContent ?? '').trim())).toContain(
            'AssessingCreditworthiness',
        );
        await act(async () => {
            (
                termOptions.find((o) =>
                    (o.textContent ?? '').includes('AssessingCreditworthiness'),
                ) as HTMLElement
            ).click();
        });
        await act(async () => {});
        await act(async () => {
            button('Save correction').click();
        });
        await act(async () => {});
        await act(async () => {});
        const put = calls.find(
            (c) =>
                c.method === 'PUT' &&
                c.url.includes('/projects/p1/qualification/d2/nodes/purpose'),
        );
        expect(put).toBeTruthy();
        expect(put?.body).toEqual({
            label: 'Updated referral purpose',
            vair: 'AssessingCreditworthiness',
            note: 'Checked by reviewer',
        });
        expect(document.querySelector('.MuiDialog-root')).toBeNull();
        const listText = document.querySelector('.assessment-qual-onto-list')?.textContent ?? '';
        expect(listText).toContain('Updated referral purpose');
        expect(listText).not.toContain('Referral to the right service');
        expect(listText).toContain('AssessingCreditworthiness');

        await act(async () => {
            modeButton('Graph').click();
        });
        await act(async () => {});
        expect(document.querySelector('.react-flow')).toBeTruthy();
        expect(
            Array.from(document.querySelectorAll('.graph-node-label')).some((el) =>
                (el.textContent ?? '').includes('Updated referral purpose'),
            ),
        ).toBe(true);
    });

    it('keeps the node editor open with an inline error when saving a correction is refused', async () => {
        const view = editableCardView();
        qualifications = [
            savedCard({
                system_card: {
                    format: 'airo-min',
                    provider: 'backend-ontology',
                    nodes: 20,
                    triples: 60,
                    view,
                    card: { summary: { label: 'Noa v0.1.0' } },
                },
                system_card_jsonld: JSON.stringify({ '@graph': [{ '@id': 'system' }] }),
            }),
        ];
        patchErrorStatus = 403;
        await renderPage();
        await goToSection('AI card');
        const modeButton = (label: string) =>
            Array.from(
                document.querySelectorAll<HTMLButtonElement>('.assessment-qual-ai-modes button'),
            ).find((b) => (b.textContent ?? '').trim() === label)!;
        await act(async () => {
            modeButton('List').click();
        });
        await act(async () => {});
        const chip = Array.from(
            document.querySelectorAll<HTMLButtonElement>('.assessment-qual-node-chip--editable'),
        ).find((b) => (b.textContent ?? '').includes('Referral to the right service'))!;
        await act(async () => {
            chip.click();
        });
        await act(async () => {});
        await typeInto(fieldInputByLabel('Name'), 'Refused change');
        await act(async () => {
            button('Save correction').click();
        });
        await act(async () => {});
        await act(async () => {});
        const dialog = document.querySelector('.MuiDialog-root');
        expect(dialog).toBeTruthy();
        expect(dialog?.textContent ?? '').toContain('403');
        // The displayed view is unchanged after the refusal.
        expect(document.querySelector('.assessment-qual-onto-list')?.textContent).toContain(
            'Referral to the right service',
        );
        await act(async () => {
            button('Cancel').click();
        });
        await act(async () => {});
        expect(document.querySelector('.MuiDialog-root')).toBeNull();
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

    it('sends the correction choice and shows the revision in versions and subtitle', async () => {
        const cardV1 = {
            pid: 'd2',
            questionnaire_id: 'annex-iv-default',
            questionnaire_version: 1,
            answers: { 'q:annex-1:1a': 'original' },
            system_card: { view: { summary: { label: 'Noa' }, counts: { nodes: 5 } } },
            system_version: {
                pid: 'sv1',
                project_id: 'p1',
                number: 1,
                revision: 1,
                name: 'Noa',
                version: '0.1.0',
                provider: 'LIST',
                description: '',
                created_at: '2026-11-20T09:45:00Z',
                created_by: 'alice',
            },
            status: 'completed',
        };
        qualifications = [cardV1];
        completeResponse = {
            ...cardV1,
            pid: 'd3',
            system_version: {
                ...cardV1.system_version,
                pid: 'sv2',
                revision: 2,
                created_at: '2026-11-21T10:00:00Z',
            },
            status: 'completed',
        };
        await renderPage();
        expect(document.body.textContent).toContain('latest AI card v1');
        // an existing saved card opens in the readonly view; Update opens the editor
        expect(document.querySelector('.assessment-qual-saved')).toBeTruthy();
        await act(async () => {
            button('Update the answers').click();
        });
        await act(async () => {});
        await act(async () => {});
        expect(document.querySelector('.assessment-qual-form')).toBeTruthy();
        // current card is v1 r1, so a correction is saved as v1 r2
        expect(document.body.textContent).toContain(
            'Correcting the description of Version 1 (saved as Version 1, revision 2)',
        );
        const correction = document.querySelector<HTMLInputElement>(
            'input[type="radio"][name="change"][value="correction"]',
        )!;
        await act(async () => {
            correction.click();
        });
        await act(async () => {});
        const correctButton = button('Correct Version 1');
        expect(correctButton.disabled).toBe(false);
        await act(async () => {
            correctButton.click();
        });
        await act(async () => {});
        await act(async () => {});
        const completeCall = calls.find((c) =>
            c.url.includes('/projects/p1/qualification/d1/complete'),
        );
        expect(completeCall?.url).toContain('?change=correction');
        expect(document.querySelector('.assessment-qual-form')).toBeNull();
        expect(document.querySelector('.assessment-qual-saved')).toBeTruthy();
        expect(document.body.textContent).toContain('latest AI card v1 · r2');
        expect(document.body.textContent).toContain('AI card · Version 1, revision 2');

        await act(async () => {
            button('AI card versions').click();
        });
        await act(async () => {});
        const versionLabels = Array.from(
            document.querySelectorAll('.assessment-qual-version-num'),
        ).map((el) => (el.textContent ?? '').trim());
        // newest revision first; a correction shows its revision
        expect(versionLabels).toEqual(['v1 · r2', 'v1']);
    });
});
