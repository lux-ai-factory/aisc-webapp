// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import AISystemSettings from './AISystemSettings';
import type { ProjectConfig } from '../models/models';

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

const components = [
    {
        pid: 'c1',
        name: 'Model A',
        description: '',
        component_type: 'model',
        data: 'model.bin',
        file_size: 10,
    },
];

const secretRow = (overrides: Partial<ProjectConfig> = {}): ProjectConfig => ({
    pid: 's1',
    category: 'secrets',
    key: 'openai_key',
    name: 'OpenAI key',
    masked_value: '••••',
    json_value: {},
    created_at: '',
    updated_at: '',
    ...overrides,
});

interface MockOptions {
    deleted?: { value: boolean };
    secrets?: ProjectConfig[];
    listing?: { models: string[]; error: string | null };
    warming?: { models: string[]; error: string | null };
    catalogue?: unknown;
    sourceValidation?: { exists: boolean; status: number | null; format: string | null; error: string | null };
    components?: unknown[];
    plugins?: unknown[];
    inputDefinitions?: Record<string, unknown[]>;
}

function json(body: unknown, status = 200) {
    return Promise.resolve({
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
    });
}

// The endpoint adapters a real manifest reports (ADR 0010): each declares its
// inputs, so the component form is generated from them.
const _url = { key: 'url', label: 'URL', target: 'url', widget: 'url', required: true };
const _secret = { key: 'secret', label: 'API key', target: 'secret', widget: 'secret', secret: true };
const _model = { key: 'model', label: 'Model', target: 'config', widget: 'model' };
const _headers = { key: 'headers', label: 'Headers', target: 'config', widget: 'json' };
// The single **URL** source (ADR 0018): a URL + optional credential. It yields
// both bytes (a reader fetches them) and an address (a translator connects).
const _URL_SOURCE = { id: 'url', kind: 'source', label: 'URL', class: 'UrlSourceAdapter', yields: ['bytes', 'address'], inputs: [_url, _secret] };
const DEFAULT_CATALOGUE = {
    protocols: [
        { id: 'openai-chat', label: 'OpenAI-compatible chat', face: true },
        { id: 'agent', label: 'A2A agent', face: true },
        { id: 'oip-v2', label: 'Open Inference Protocol (KServe v2)', face: false },
        { id: 'rest', label: 'REST API', face: false },
    ],
    packages: {
        'aisc-plugin-interface': {
            '2': {
                source: 'builtin',
                adapters: [
                    // Endpoint adapters declare only config (no url/secret, ADR 0017).
                    { id: 'openai', kind: 'endpoint', label: 'OpenAI-compatible', speaks: 'openai-chat', serves: ['openai-chat'], inputs: [_model, _headers] },
                    { id: 'oip', kind: 'endpoint', label: 'Open Inference Protocol', speaks: 'oip-v2', serves: ['openai-chat'], inputs: [_model] },
                    { id: 'a2a', kind: 'endpoint', label: 'A2A agent', speaks: 'agent', serves: ['openai-chat'], inputs: [_model] },
                    { id: 'rest', kind: 'endpoint', label: 'REST API', speaks: 'rest', serves: ['openai-chat', 'agent'], inputs: [_model] },
                    { id: 'csv', kind: 'data', label: 'CSV', class: 'CsvDataAdapter', reads: ['csv'], produces: ['table', 'records'], inputs: [] },
                    { id: 'parquet', kind: 'data', label: 'Parquet', reads: ['parquet'], produces: ['table', 'records'], inputs: [] },
                    { id: 'onnx', kind: 'data', label: 'ONNX', reads: ['onnx'], produces: ['onnx-session'], inputs: [] },
                    { id: 'long-csv', kind: 'data', label: 'Long CSV', class: 'LongCsvAdapter', reads: ['csv'], produces: ['table'], inputs: [
                        { key: 'id_column', label: 'Id column', target: 'config', widget: 'text' },
                    ] },
                    { id: 'upload', kind: 'source', label: 'Uploaded file', inputs: [] },
                    // The single URL source (ADR 0018): yields bytes and an address.
                    { id: 'url', kind: 'source', label: 'URL', class: 'UrlSourceAdapter', yields: ['bytes', 'address'], inputs: [_url, _secret] },
                ],
            },
        },
        'aisc-plugin-example': {
            '0.3.1': {
                source: 'local',
                adapters: [
                    // The translator declares no url/secret (its source does, ADR 0017).
                    { id: 'dev-targets-chat', kind: 'endpoint', label: 'dev-targets chat', speaks: 'website', serves: ['openai-chat'], inputs: [_model] },
                    // A plugin-shipped DATA reader (a custom reader, ADR 0019).
                    { id: 'llm-eval-predictions', kind: 'data', label: 'LLM eval predictions', class: 'LlmEvalPredictionsAdapter', reads: ['csv'], produces: ['records', 'table'], inputs: [
                        { key: 'label_column', label: 'Label column', target: 'config', widget: 'text' },
                    ] },
                ],
            },
        },
    },
};

function mockFetch(options: MockOptions = {}) {
    const deleted = options.deleted ?? { value: false };
    const secrets = options.secrets ?? [];
    const listing = options.listing ?? { models: ['gpt-4o-mini', 'gpt-4o'], error: null };
    return vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.includes('/components/list-models/status')) {
            const ready = options.warming ?? { models: [], error: null };
            return json({ status: 'ready', models: ready.models, error: ready.error, job_id: 'j1' });
        }
        if (url.includes('/components/list-models')) {
            if (options.warming) {
                return json({ status: 'warming', models: [], error: null, job_id: 'j1' }, 202);
            }
            return json(listing);
        }
        if (url.includes('/sources/validate')) {
            return json(options.sourceValidation ?? { exists: true, status: 200, format: null, kind: 'unknown', error: null });
        }
        if (url.includes('/project/settings/')) {
            if (init?.method === 'POST') {
                const body = JSON.parse(String(init.body)) as Record<string, string>;
                const created = secretRow({
                    pid: 's-new',
                    category: 'secrets',
                    key: body.key,
                    name: body.name,
                    masked_value: '••••',
                });
                secrets.push(created);
                return json(created);
            }
            return json(secrets);
        }
        if (url.includes('/components') && init?.method === 'POST') {
            const body = JSON.parse(String(init.body)) as Record<string, unknown>;
            return json({ pid: 'c-new', name: body.name, ...body, component_type: 'endpoint' });
        }
        if (url.includes('/components/') && init?.method === 'PATCH') {
            const body = JSON.parse(String(init.body)) as Record<string, unknown>;
            return json({ pid: url.split('/components/')[1], ...body });
        }
        if (init?.method === 'DELETE') {
            deleted.value = true;
            return Promise.resolve({ ok: true, status: 204, json: async () => undefined });
        }
        if (url.includes('/aisystem')) {
            return json({
                pid: 's1',
                name: 'System',
                components: deleted.value ? [] : (options.components ?? components),
            });
        }
        if (/\/plugins\/[^/]+\/input_definitions$/.test(url)) {
            const pid = url.split('/').slice(-2)[0];
            return json((options.inputDefinitions ?? {})[pid] ?? []);
        }
        // The project (all components with roles + plugins, for the shared components view).
        if (/\/projects\/[^/]+$/.test(url) && !url.includes('/aisystem')) {
            return json({
                pid: 'p1', name: 'P', plugins: options.plugins ?? [],
                components: deleted.value ? [] : (options.components ?? components),
            });
        }
        if (url.includes('/adapters')) {
            return json(options.catalogue ?? DEFAULT_CATALOGUE);
        }
        return json([]);
    });
}

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch());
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

async function renderSettings(props: {
    presentation?: 'app' | 'assessment';
    refreshToken?: number;
    onChanged?: () => void;
} = {}) {
    await act(async () => {
        root.render(<AISystemSettings {...props} />);
    });
    await act(async () => {});
}

function buttonByText(text: string): HTMLButtonElement {
    const dialog = document.querySelector('[role="dialog"]');
    const scope: ParentNode = dialog ?? document.body;
    const button = Array.from(scope.querySelectorAll('button')).find(
        (b) => (b.textContent ?? '').trim() === text,
    );
    if (!button) throw new Error(`button not found: ${text}`);
    return button as HTMLButtonElement;
}

function comboboxByLabel(label: string): HTMLElement {
    const combo = Array.from(document.body.querySelectorAll<HTMLElement>('[role="combobox"]')).find(
        (el) => (el.closest('.MuiFormControl-root')?.textContent ?? '').includes(label),
    );
    if (!combo) throw new Error(`combobox not found: ${label}`);
    return combo;
}

function optionByText(text: string): HTMLElement {
    const option = Array.from(document.body.querySelectorAll<HTMLElement>('[role="option"]')).find(
        (el) => (el.textContent ?? '').trim() === text,
    );
    if (!option) throw new Error(`option not found: ${text}`);
    return option;
}

function openCombobox(label: string) {
    const combo = comboboxByLabel(label);
    combo.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
}

function inputByLabel(label: string): HTMLInputElement {
    const labelEl = Array.from(document.body.querySelectorAll('label')).find(
        (el) => (el.textContent ?? '').replace(/\s*\*$/, '').trim() === label,
    );
    const id = labelEl?.getAttribute('for');
    const input = id ? document.getElementById(id) : null;
    if (!(input instanceof HTMLInputElement)) throw new Error(`input not found: ${label}`);
    return input;
}

function setInputValue(input: HTMLInputElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

function passwordInput(): HTMLInputElement {
    const input = document.body.querySelector('input[type="password"]');
    if (!(input instanceof HTMLInputElement)) throw new Error('password input not found');
    return input;
}

function fieldByLabel(label: string): HTMLInputElement | HTMLTextAreaElement {
    const labelEl = Array.from(document.body.querySelectorAll('label')).find(
        (el) => (el.textContent ?? '').replace(/\s*\*$/, '').trim() === label,
    );
    const id = labelEl?.getAttribute('for');
    const el = id ? document.getElementById(id) : null;
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return el;
    throw new Error(`field not found: ${label}`);
}

function setFieldValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
    const proto = el instanceof HTMLTextAreaElement
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')!.set!;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Blur a field (React's onBlur listens for the native `focusout`). */
function blurField(el: HTMLElement) {
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
}

/** Attach a file to the dialog's hidden file input. */
function chooseFile(name: string) {
    const input = document.body.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['a,b\n1,2'], name, { type: 'text/csv' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

/** A shortcut chip (ADR 0016) by its label. */
function chipByText(text: string): HTMLElement {
    const chip = Array.from(document.querySelectorAll('.MuiChip-root')).find(
        (c) => (c.textContent ?? '').trim() === text,
    );
    if (!chip) throw new Error(`chip not found: ${text}`);
    return chip as HTMLElement;
}

async function openShortcutDialog(label: string) {
    await act(async () => {
        buttonByText('Add component').click();
    });
    await act(async () => {});
    await act(async () => {
        chipByText(label).click();
    });
    await act(async () => {});
}

async function openEndpointDialog(typeLabel: string) {
    await openShortcutDialog(typeLabel);
}

async function openLlmDialog() {
    // "LLM / chat endpoint" is a standard choice: the openai adapter is derived
    // and hidden; only URL / API key / Model are shown (ADR 0011).
    await openEndpointDialog('LLM / chat endpoint');
}

describe('AISystemSettings component cards', () => {
    it('deletes a component only after confirmation', async () => {
        const deleted = { value: false };
        const fetch = mockFetch({ deleted });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();

        const del = document.body.querySelector(
            'button[aria-label="Delete Model A"]',
        ) as HTMLButtonElement | null;
        expect(del).toBeTruthy();
        await act(async () => {
            del!.click();
        });
        expect(document.body.textContent ?? '').toContain('Delete component');
        expect(document.body.textContent ?? '').toContain('cannot be undone');
        expect(deleted.value).toBe(false);

        const dialog = document.querySelector('[role="dialog"]') as HTMLElement | null;
        const confirm = Array.from((dialog ?? document.body).querySelectorAll('button')).find(
            (b) => (b.textContent ?? '').trim() === 'Delete',
        );
        expect(confirm).toBeTruthy();
        await act(async () => {
            confirm!.click();
        });
        await act(async () => {});

        const call = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([, init]) => init?.method === 'DELETE',
        );
        expect(call?.[0]).toContain('/components/c1');
        expect(document.body.textContent ?? '').not.toContain('Model A');
    });
});

describe('AISystemSettings component roles edit (ADR 0024)', () => {
    it('prefills the existing roles and PATCHes the replaced role set', async () => {
        const endpoint = {
            pid: 'e1', name: 'Role endpoint', description: '', component_type: 'endpoint',
            data: '', file_size: null, url: 'https://x.example/v1', protocol: 'openai-chat',
            adapter: 'openai', roles: ['assessed', 'tool'],
        };
        const fetchMock = mockFetch({ components: [endpoint] });
        vi.stubGlobal('fetch', fetchMock);
        await renderSettings();
        const edit = document.body.querySelector('button[aria-label="Edit Role endpoint"]') as HTMLButtonElement;
        expect(edit).toBeTruthy();
        await act(async () => { edit.click(); });
        await act(async () => {});
        expect((document.querySelector('[data-testid="role-toggle-assessed"]') as HTMLElement).getAttribute('aria-pressed')).toBe('true');
        expect((document.querySelector('[data-testid="role-toggle-tool"]') as HTMLElement).getAttribute('aria-pressed')).toBe('true');
        await act(async () => { chipByText('Judge').click(); });
        await act(async () => { buttonByText('Save').click(); });
        await act(async () => {});
        const call = (fetchMock.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.endsWith('/components/e1') && init?.method === 'PATCH',
        );
        expect(call).toBeTruthy();
        const body = JSON.parse(String(call?.[1]?.body)) as Record<string, unknown>;
        expect(body.roles).toEqual(['assessed', 'tool', 'judge']);
    });
});

describe('AISystemSettings LLM endpoint form', () => {
    it('keeps "Save as secret" disabled until the name and key are set', async () => {
        await renderSettings();
        await openLlmDialog();

        const save = buttonByText('Save as secret');
        expect(save.disabled).toBe(true);

        await act(async () => {
            setInputValue(inputByLabel('Name'), 'My LLM');
        });
        expect(buttonByText('Save as secret').disabled).toBe(true);

        await act(async () => {
            setInputValue(passwordInput(), 'sk-test');
        });
        expect(buttonByText('Save as secret').disabled).toBe(false);
    });

    it('lists models with a stored secret key after selecting a secret', async () => {
        const fetch = mockFetch({
            secrets: [secretRow({ masked_value: 'abcd...wxyz' })],
            listing: { models: ['gpt-4o-mini', 'gpt-4o'], error: null },
        });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openLlmDialog();

        await act(async () => {
            setInputValue(inputByLabel('URL'), 'https://api.test/v1');
        });
        await act(async () => {
            openCombobox('API key');
        });
        await act(async () => {});
        expect(optionByText('OpenAI key · abcd...wxyz')).toBeTruthy();
        await act(async () => {
            optionByText('OpenAI key · abcd...wxyz').click();
        });
        await act(async () => {});
        await act(async () => {
            buttonByText('Refresh models').click();
        });
        await act(async () => {});

        const calls = (fetch.mock.calls as [string, RequestInit?][]).filter(
            ([url]) => url.includes('/components/list-models'),
        );
        expect(calls.length).toBeGreaterThan(0);
        const bodies = calls.map(([, init]) => JSON.parse(String(init?.body)) as Record<string, string>);
        expect(bodies.some((body) => body.secret_key === 'openai_key' && !body.secret)).toBe(true);
        expect(document.body.textContent ?? '').toContain('2 models loaded');
    });

    it('lists models with a typed key', async () => {
        const fetch = mockFetch({ listing: { models: ['gpt-4o-mini'], error: null } });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openLlmDialog();

        await act(async () => {
            setInputValue(inputByLabel('URL'), 'https://api.test/v1');
        });
        await act(async () => {
            setInputValue(passwordInput(), 'sk-test');
        });
        await act(async () => {
            buttonByText('Refresh models').click();
        });
        await act(async () => {});

        const calls = (fetch.mock.calls as [string, RequestInit?][]).filter(
            ([url]) => url.includes('/components/list-models'),
        );
        const bodies = calls.map(([, init]) => JSON.parse(String(init?.body)) as Record<string, string>);
        expect(bodies.some((body) => body.secret === 'sk-test' && !body.secret_key)).toBe(true);
        expect(document.body.textContent ?? '').toContain('1 model loaded');
    });

    it('auto-loads models when the key field loses focus', async () => {
        const fetch = mockFetch({ listing: { models: ['gpt-4o-mini'], error: null } });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openLlmDialog();

        await act(async () => {
            setInputValue(inputByLabel('URL'), 'https://api.test/v1');
        });
        await act(async () => {
            setInputValue(passwordInput(), 'sk-test');
        });
        await act(async () => {
            const key = passwordInput();
            key.focus();
            key.blur();
        });
        await act(async () => {});

        const calls = (fetch.mock.calls as [string, RequestInit?][]).filter(
            ([url]) => url.includes('/components/list-models'),
        );
        expect(calls.length).toBeGreaterThan(0);
        const bodies = calls.map(([, init]) => JSON.parse(String(init?.body)));
        expect(bodies.some((body) => body.secret === 'sk-test')).toBe(true);
    });

    it('forces a fresh worker listing on Refresh, but not on auto-load', async () => {
        const fetch = mockFetch({ listing: { models: ['gpt-4o-mini'], error: null } });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openLlmDialog();

        await act(async () => {
            setInputValue(inputByLabel('URL'), 'https://api.test/v1');
        });
        await act(async () => {
            setInputValue(passwordInput(), 'sk-test');
        });
        await act(async () => {
            const key = passwordInput();
            key.focus();
            key.blur();
        });
        await act(async () => {});
        await act(async () => {
            buttonByText('Refresh models').click();
        });
        await act(async () => {});

        const bodies = (fetch.mock.calls as [string, RequestInit?][])
            .filter(([url]) => url.includes('/components/list-models'))
            .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
        // The automatic (blur) load takes the cache; the button forces a refresh.
        expect(bodies.some((body) => body.refresh !== true)).toBe(true);
        expect(bodies.some((body) => body.refresh === true)).toBe(true);
    });

    it('polls a warming listing until it is ready', async () => {
        const fetch = mockFetch({ warming: { models: ['dom-1', 'dom-2'], error: null } });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openLlmDialog();

        await act(async () => {
            setInputValue(inputByLabel('URL'), 'https://api.test/v1');
        });
        await act(async () => {
            setInputValue(passwordInput(), 'sk-test');
        });
        await act(async () => {
            buttonByText('Refresh models').click();
        });
        await act(async () => {});

        // The cold listing returned 'warming'; the status route was polled and
        // the dropdown populated with the ready list.
        const statusCalls = (fetch.mock.calls as [string, RequestInit?][]).filter(
            ([url]) => url.includes('/components/list-models/status'),
        );
        expect(statusCalls.length).toBeGreaterThan(0);
        expect(document.body.textContent ?? '').toContain('2 models loaded');
    });

    it('leaves a usable free-text model field when listing fails', async () => {
        const fetch = mockFetch({
            listing: { models: [], error: 'Blocked host' },
        });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openLlmDialog();

        await act(async () => {
            setInputValue(inputByLabel('Name'), 'Error LLM');
        });
        await act(async () => {
            setInputValue(inputByLabel('URL'), 'https://api.test/v1');
        });
        await act(async () => {
            setInputValue(passwordInput(), 'sk-test');
        });
        await act(async () => {
            buttonByText('Refresh models').click();
        });
        await act(async () => {});

        expect(document.body.textContent ?? '').toContain('Blocked host');
        const modelInput = inputByLabel('Model');
        expect(modelInput).toBeTruthy();
        await act(async () => {
            setInputValue(modelInput, 'custom-model');
        });
        await act(async () => {
            buttonByText('Add component').click();
        });
        await act(async () => {});

        const call = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.endsWith('/components') && init?.method === 'POST',
        );
        expect(call).toBeTruthy();
        const body = JSON.parse(String(call?.[1]?.body)) as {
            preset?: string;
            adapter?: string;
            adapter_config?: { model?: string };
        };
        // "LLM / chat endpoint" derives the `openai` adapter and keeps the friendly
        // `llm` preset label; it submits the adapter + the declared model input.
        expect(body.preset).toBe('llm');
        expect(body.adapter).toBe('openai');
        expect(body.adapter_config?.model).toBe('custom-model');
    });

    it('defaults the custom endpoint protocol to the chosen adapter\'s "speaks"', async () => {
        const fetch = mockFetch({
            catalogue: {
                packages: {
                    'bespoke-pkg': {
                        '0.2.0': {
                            adapters: [
                                { id: 'website-chat', kind: 'endpoint', label: 'Website chat', speaks: 'website', serves: ['openai-chat'] },
                            ],
                        },
                    },
                },
            },
        });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();

        await openShortcutDialog('Custom adapter…');
        await act(async () => { openCombobox('Adapter'); });
        await act(async () => {});
        await act(async () => { optionByText('Website chat (website-chat)').click(); });
        await act(async () => {});

        // The protocol is derived from the adapter's `speaks` and shown as text.
        expect(() => inputByLabel('Protocol')).toThrow();
        expect(document.body.textContent ?? '').toContain('Protocol: website');
    });

    it('saves a typed key as a project secret and selects it', async () => {
        const secrets: ProjectConfig[] = [];
        const fetch = mockFetch({ secrets });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openLlmDialog();

        await act(async () => {
            setInputValue(inputByLabel('Name'), 'My LLM');
        });
        await act(async () => {
            setInputValue(passwordInput(), 'sk-test');
        });
        await act(async () => {
            buttonByText('Save as secret').click();
        });
        await act(async () => {});

        const createCall = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.includes('/project/settings/p1') && init?.method === 'POST',
        );
        expect(createCall).toBeTruthy();
        const body = JSON.parse(String(createCall?.[1]?.body)) as Record<string, string>;
        expect(body.category).toBe('secrets');
        expect(body.name).toBe('My LLM');
        expect(body.key).toBe('my_llm');
        expect(body.value).toBe('sk-test');
        expect(secrets).toHaveLength(1);
        // The typed key is replaced by the saved secret's key.
        expect(comboboxByLabel('API key').textContent ?? '').toContain('My LLM');
    });
});

describe('AISystemSettings shared endpoint secret picker', () => {
    it('offers the picker for a non-LLM kind and sends the stored secret key', async () => {
        const secrets: ProjectConfig[] = [];
        const fetch = mockFetch({ secrets });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openEndpointDialog('Agent (A2A)');

        // The picker (not just a bare password box) is present for the agent kind.
        expect(comboboxByLabel('API key')).toBeTruthy();

        await act(async () => {
            setInputValue(inputByLabel('Name'), 'My Agent');
        });
        await act(async () => {
            setInputValue(inputByLabel('URL'), 'https://agent.test');
        });
        await act(async () => {
            setInputValue(passwordInput(), 'sk-agent');
        });
        await act(async () => {
            buttonByText('Save as secret').click();
        });
        await act(async () => {});

        const createCall = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.includes('/project/settings/p1') && init?.method === 'POST',
        );
        expect(createCall).toBeTruthy();
        const created = JSON.parse(String(createCall?.[1]?.body)) as Record<string, string>;
        expect(created.key).toBe('my_agent');
        expect(created.value).toBe('sk-agent');
        expect(secrets).toHaveLength(1);

        // Adding the component references the saved secret by key.
        await act(async () => {
            buttonByText('Add component').click();
        });
        await act(async () => {});
        const call = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.endsWith('/components') && init?.method === 'POST',
        );
        const body = JSON.parse(String(call?.[1]?.body)) as Record<string, unknown>;
        expect(body.preset).toBe('agent');
        expect(body.secret_key).toBe('my_agent');
    });

    it('saves a reader-column secret for a data component', async () => {
        const secrets: ProjectConfig[] = [];
        const catalogue = {
            packages: {
                'pkg': {
                    '1': {
                        source: 'local',
                        adapters: [
                            { id: 'upload', kind: 'source', label: 'Uploaded file', inputs: [] },
                            { id: 'url', kind: 'source', label: 'URL', class: 'UrlSourceAdapter', yields: ['bytes', 'address'], inputs: [_url, _secret] },
                            { id: 'csv', kind: 'data', label: 'CSV', reads: ['csv'], produces: ['table', 'records'], inputs: [] },
                            { id: 'secretly', kind: 'data', label: 'Secret reader', class: 'SecretReader', reads: ['csv'], produces: ['records'], inputs: [
                                { key: 'token', label: 'Reader token', target: 'secret', widget: 'secret', secret: true },
                            ] },
                        ],
                    },
                },
            },
        };
        const fetch = mockFetch({ secrets, catalogue });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openShortcutDialog('Dataset');
        await act(async () => { setInputValue(inputByLabel('Name'), 'My data'); });
        await act(async () => { chooseFile('data.csv'); });
        await act(async () => {});
        // Choose the reader that declares a secret input.
        await act(async () => { openCombobox('Data adapter'); });
        await act(async () => {});
        await act(async () => { optionByText('Secret reader (secretly)').click(); });
        await act(async () => {});
        // The secret input is under the reader's Advanced.
        await act(async () => { buttonByText('Advanced').click(); });
        await act(async () => {});
        await act(async () => { setInputValue(passwordInput(), 'reader-tok'); });
        await act(async () => { buttonByText('Save as secret').click(); });
        await act(async () => {});

        const createCall = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.includes('/project/settings/p1') && init?.method === 'POST',
        );
        expect(createCall).toBeTruthy();
        const body = JSON.parse(String(createCall?.[1]?.body)) as Record<string, string>;
        expect(body.category).toBe('secrets');
        expect(body.key).toBe('my_data');
    });
});

describe('AISystemSettings source reachability + guardrails (ADR 0019)', () => {
    function sourceValidation(partial: Partial<{ exists: boolean; status: number | null; format: string | null; kind: 'file' | 'endpoint' | 'unknown'; error: string | null }>) {
        return { exists: true, status: 200, format: null, kind: 'unknown' as const, error: null, ...partial };
    }

    it('runs the reachability test for a translator URL and reports Reachable', async () => {
        const fetch = mockFetch({ sourceValidation: sourceValidation({ kind: 'endpoint' }) });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openLlmDialog();
        await act(async () => { setInputValue(inputByLabel('URL'), 'https://api.test/v1'); });
        await act(async () => {});
        await act(async () => { buttonByText('Test').click(); });
        await act(async () => {});
        const text = document.body.textContent ?? '';
        expect(text).toContain('Reachable');
        // A translator gets the neutral wording.
        expect(text).not.toContain('File found');
    });

    it('does not validate or show Reachable for an empty URL, and disables Test', async () => {
        const fetch = mockFetch({});
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openLlmDialog();
        const testButton = buttonByText('Test') as HTMLButtonElement;
        expect(testButton.disabled).toBe(true);
        await act(async () => { blurField(inputByLabel('URL')); });
        await act(async () => {});
        expect((fetch.mock.calls as [string, RequestInit?][]).some(
            ([url]) => url.includes('/sources/validate'),
        )).toBe(false);
        const text = document.body.textContent ?? '';
        expect(text).not.toContain('Reachable');
        expect(text).not.toContain('Not reachable');
    });

    it('reports a pathless endpoint with HTTP 404 as Reachable (not Not reachable)', async () => {
        const fetch = mockFetch({
            sourceValidation: sourceValidation({
                exists: true, status: 404, format: null, kind: 'endpoint', error: null,
            }),
        });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openLlmDialog();
        await act(async () => { setInputValue(inputByLabel('Name'), 'api'); });
        await act(async () => { setInputValue(inputByLabel('URL'), 'https://api.test/v1'); });
        await act(async () => { setInputValue(passwordInput(), 'sk-key'); });
        await act(async () => { buttonByText('Test').click(); });
        await act(async () => {});
        const text = document.body.textContent ?? '';
        expect(text).toContain('Reachable · HTTP 404');
        expect(text).not.toContain('Not reachable');
    });

    it('reports Not reachable for a translator URL', async () => {
        const fetch = mockFetch({ sourceValidation: sourceValidation({ exists: false, status: null, error: 'Could not reach the URL' }) });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openLlmDialog();
        await act(async () => { setInputValue(inputByLabel('URL'), 'https://api.test/v1'); });
        await act(async () => { buttonByText('Test').click(); });
        await act(async () => {});
        expect(document.body.textContent ?? '').toContain('Not reachable');
    });

    it('blocks a translator whose address looks like a file', async () => {
        const fetch = mockFetch({ sourceValidation: sourceValidation({ format: 'csv', kind: 'file' }) });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openLlmDialog();
        await act(async () => { setInputValue(inputByLabel('Name'), 'oops'); });
        await act(async () => { setInputValue(inputByLabel('URL'), 'https://x/data.csv'); });
        await act(async () => { buttonByText('Test').click(); });
        await act(async () => {});
        expect(document.body.textContent ?? '').toContain('translator expects a live service');
        expect(buttonByText('Add component').disabled).toBe(true);
    });

    it('blocks a format reader whose address looks like a live endpoint', async () => {
        const fetch = mockFetch({ sourceValidation: sourceValidation({ kind: 'endpoint' }) });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openShortcutDialog('Custom adapter…');
        await act(async () => { chipByText('Reader').click(); });
        await act(async () => {});
        await act(async () => { setInputValue(inputByLabel('Name'), 'oops'); });
        await act(async () => { setInputValue(inputByLabel('URL'), 'https://api.test/v1'); });
        await act(async () => {});
        // A chosen, explicit reader makes the mismatch definite (block).
        await act(async () => { openCombobox('Data adapter'); });
        await act(async () => {});
        await act(async () => { optionByText('CSV (csv)').click(); });
        await act(async () => {});
        await act(async () => { buttonByText('Test').click(); });
        await act(async () => {});
        expect(document.body.textContent ?? '').toContain('did you mean an endpoint');
        expect(buttonByText('Add component').disabled).toBe(true);
    });

    it('has an explicit Test button for a URL source, but not for the upload source', async () => {
        vi.stubGlobal('fetch', mockFetch({}));
        await renderSettings();
        await openLlmDialog();
        expect(buttonByText('Test')).toBeTruthy();
        await act(async () => { buttonByText('Cancel').click(); });
        await act(async () => {});
        await openShortcutDialog('Dataset');
        // The upload source has no URL field, so no Test button.
        expect(() => buttonByText('Test')).toThrow();
    });

    it('marks a short-URL typo before Add', async () => {
        const fetch = mockFetch({});
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openLlmDialog();
        await act(async () => { setInputValue(inputByLabel('Name'), 'typo'); });
        await act(async () => { setInputValue(inputByLabel('URL'), 'api.test/v1'); });
        await act(async () => {});
        expect(document.body.textContent ?? '').toContain('Enter a full http(s):// URL');
        expect(buttonByText('Add component').disabled).toBe(true);
    });
});

describe('AISystemSettings data origins', () => {
    async function openDataDialog(label: string) {
        await openShortcutDialog(label);
    }

    it('creates a model from the URL source via the generic form, auto-picking the reader', async () => {
        const fetch = mockFetch();
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        // Only "Custom adapter…" is generic: it can pair the URL source with a
        // reader (a remote dataset/model, ADR 0019).
        await openShortcutDialog('Custom adapter…');
        await act(async () => { chipByText('Reader').click(); });
        await act(async () => {});

        await act(async () => { setInputValue(inputByLabel('Name'), 'remote model'); });
        // The source's declared Inputs render (URL + token).
        await act(async () => { setInputValue(inputByLabel('URL'), 'https://example.test/model.onnx'); });
        await act(async () => {});
        // The format is derived (read-only); the single reader control defaults to
        // the auto-picked adapter. There is no manual Format select.
        expect(() => comboboxByLabel('Format')).toThrow();
        expect((comboboxByLabel('Data adapter').textContent ?? '')).toContain('ONNX');
        expect(document.body.textContent ?? '').toContain('Format: onnx');
        await act(async () => { buttonByText('Add component').click(); });
        await act(async () => {});

        const call = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.endsWith('/components') && init?.method === 'POST',
        );
        expect(call).toBeTruthy();
        const body = JSON.parse(String(call?.[1]?.body)) as Record<string, unknown>;
        expect(body.component_type).toBe('model');
        expect(body.source).toBe('url');
        expect(body.source_config).toMatchObject({ url: 'https://example.test/model.onnx' });
        expect(body.format).toBe('onnx');
        expect(body.data).toBeUndefined();
        expect(body.url).toBeUndefined();
        // The reader is auto-picked by format (no explicit override).
        expect(body.adapter).toBeUndefined();
        expect((fetch.mock.calls as [string, RequestInit?][]).some(
            ([url]) => url.includes('/data'),
        )).toBe(false);
    });

    it('blocks a dataset file whose format has no reader (standard shortcut)', async () => {
        const fetch = mockFetch();
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openDataDialog('Dataset');
        await act(async () => { setInputValue(inputByLabel('Name'), 'bad'); });
        await act(async () => { chooseFile('data.unknownext'); });
        await act(async () => {});

        // A standard shortcut restricts the reader to the format's readers: none
        // fits, so the control is not shown and Add is blocked.
        expect(document.body.textContent ?? '').toContain('No adapter exists for this filetype');
        expect(() => comboboxByLabel('Data adapter')).toThrow();
        expect(buttonByText('Add component').disabled).toBe(true);
    });

    it('checks a remote source on blur and shows the result (generic form)', async () => {
        const fetch = mockFetch({
            sourceValidation: { exists: true, status: 200, format: 'csv', error: null },
        });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openShortcutDialog('Custom adapter…');
        await act(async () => { chipByText('Reader').click(); });
        await act(async () => {});
        await act(async () => { setInputValue(inputByLabel('Name'), 'My dataset'); });
        await act(async () => { setInputValue(inputByLabel('URL'), 'https://example.test/data.csv'); });
        await act(async () => {});
        await act(async () => { blurField(inputByLabel('URL')); });
        await act(async () => {});

        expect((fetch.mock.calls as [string, RequestInit?][]).some(
            ([url]) => url.includes('/sources/validate'),
        )).toBe(true);
        expect(document.body.textContent ?? '').toContain('File found');
    });

    it('creates a dataset from the upload source (the default)', async () => {
        const fetch = mockFetch({});
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openDataDialog('Dataset');

        await act(async () => { setInputValue(inputByLabel('Name'), 'My dataset'); });
        await act(async () => { chooseFile('data.csv'); });
        await act(async () => {});
        // The format is derived from the file suffix; the reader is auto-picked.
        expect(document.body.textContent ?? '').toContain('Format: csv');
        expect((comboboxByLabel('Data adapter').textContent ?? '')).toContain('CSV');
        await act(async () => { buttonByText('Add component').click(); });
        await act(async () => {});

        const call = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.endsWith('/components') && init?.method === 'POST',
        );
        const body = JSON.parse(String(call?.[1]?.body)) as Record<string, unknown>;
        expect(body.component_type).toBe('dataset');
        expect(body.source).toBe('upload');
        expect(body.data).toBeUndefined();
    });
});

describe('AISystemSettings custom endpoint adapter config', () => {
    const catalogue = {
        packages: {
            'bespoke-pkg': {
                '0.2.0': {
                    adapters: [
                        {
                            id: 'website-chat',
                            kind: 'endpoint',
                            label: 'Website chat',
                            speaks: 'website',
                            serves: ['openai-chat'],
                            inputs: [
                                { key: 'model', label: 'Model', target: 'config', widget: 'model' },
                                { key: 'path', label: 'JSON-RPC path', target: 'config', widget: 'text' },
                            ],
                            config_schema: {
                                type: 'object',
                                title: 'Website chat config',
                                properties: {
                                    path: { type: 'string', title: 'JSON-RPC path' },
                                },
                            },
                        },
                        _URL_SOURCE,
                    ],
                },
            },
        },
    };

    const catalogueWithModel = {
        packages: {
            'bespoke-pkg': {
                '0.2.0': {
                    adapters: [
                        {
                            id: 'website-chat',
                            kind: 'endpoint',
                            label: 'Website chat',
                            speaks: 'website',
                            serves: ['openai-chat'],
                            inputs: [
                                { key: 'model', label: 'Model', target: 'config', widget: 'model' },
                                { key: 'timeout_ms', label: 'Timeout ms', target: 'config', widget: 'number' },
                            ],
                            config_schema: {
                                type: 'object',
                                properties: {
                                    timeout_ms: { type: 'integer', title: 'Timeout ms' },
                                    model: { type: 'string', title: 'Model' },
                                },
                            },
                        },
                        _URL_SOURCE,
                    ],
                },
            },
        },
    };

    it('renders fields from the selected adapter config_schema', async () => {
        vi.stubGlobal('fetch', mockFetch({ catalogue }));
        await renderSettings();
        await openEndpointDialog('Custom adapter…');

        await act(async () => { openCombobox('Adapter'); });
        await act(async () => {});
        await act(async () => { optionByText('Website chat (website-chat)').click(); });
        await act(async () => {});

        expect(inputByLabel('JSON-RPC path')).toBeTruthy();
    });

    it('submits adapter_config as an object shaped by the form', async () => {
        const fetch = mockFetch({ catalogue });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openEndpointDialog('Custom adapter…');

        await act(async () => { setInputValue(inputByLabel('Name'), 'My endpoint'); });
        await act(async () => { openCombobox('Adapter'); });
        await act(async () => {});
        await act(async () => { optionByText('Website chat (website-chat)').click(); });
        await act(async () => {});
        // The form is generated from the adapter's declaration (ADR 0010), so the
        // url/secret/config controls only appear once an adapter is chosen.
        await act(async () => { setInputValue(inputByLabel('URL'), 'https://custom.test'); });
        await act(async () => { setInputValue(inputByLabel('JSON-RPC path'), '/rpc'); });
        await act(async () => { buttonByText('Add component').click(); });
        await act(async () => {});

        const call = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.endsWith('/components') && init?.method === 'POST',
        );
        expect(call).toBeTruthy();
        const body = JSON.parse(String(call?.[1]?.body)) as { adapter_config?: unknown };
        expect(body.adapter_config).toEqual({ path: '/rpc' });
    });

    it('shows a Model field for a custom adapter that declares model, and submits it', async () => {
        const fetch = mockFetch({ catalogue: catalogueWithModel });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openEndpointDialog('Custom adapter…');

        await act(async () => { setInputValue(inputByLabel('Name'), 'My endpoint'); });
        await act(async () => { openCombobox('Adapter'); });
        await act(async () => {});
        await act(async () => { optionByText('Website chat (website-chat)').click(); });
        await act(async () => {});
        await act(async () => { setInputValue(inputByLabel('URL'), 'https://custom.test'); });
        // The declared model input writes adapter_config.model (ADR 0010).
        await act(async () => { setInputValue(inputByLabel('Model'), 'deepseek-v4-flash-vllm'); });
        await act(async () => { buttonByText('Add component').click(); });
        await act(async () => {});

        const call = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.endsWith('/components') && init?.method === 'POST',
        );
        expect(call).toBeTruthy();
        const body = JSON.parse(String(call?.[1]?.body)) as { adapter_config?: Record<string, unknown> };
        expect(body.adapter_config?.model).toBe('deepseek-v4-flash-vllm');
    });

    it('renders exactly one model control for a custom adapter that declares model', async () => {
        // Regression: the declared model input and the generic config form both
        // wrote adapter_config.model, showing two dropdowns.
        vi.stubGlobal('fetch', mockFetch({ catalogue: catalogueWithModel }));
        await renderSettings();
        await openEndpointDialog('Custom adapter…');

        await act(async () => { openCombobox('Adapter'); });
        await act(async () => {});
        await act(async () => { optionByText('Website chat (website-chat)').click(); });
        await act(async () => {});

        const labels = Array.from(document.body.querySelectorAll('label'))
            .map((el) => (el.textContent ?? '').trim());
        expect(labels.filter((l) => l === 'Model').length).toBe(1);
        expect(labels.filter((l) => l === 'Default model').length).toBe(0);
    });

    it('shows a message when the adapter takes no configuration', async () => {
        vi.stubGlobal('fetch', mockFetch({ catalogue: { packages: {} } }));
        await renderSettings();
        await openEndpointDialog('Custom adapter…');

        expect(document.body.textContent ?? '').toContain('This adapter takes no configuration.');
    });

    it('refreshes models through the selected adapter and shows the list', async () => {
        const fetch = mockFetch({
            catalogue: { packages: { 'bespoke-pkg': { '0.2.0': { adapters: [
                { id: 'website-chat', kind: 'endpoint', label: 'Website chat', speaks: 'website', serves: ['openai-chat'], inputs: [
                    { key: 'model', label: 'Model', target: 'config', widget: 'model' },
                ] },
                _URL_SOURCE,
            ] } } } },
            listing: { models: ['alpha', 'beta'], error: null },
        });
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openEndpointDialog('Custom adapter…');

        await act(async () => { openCombobox('Adapter'); });
        await act(async () => {});
        await act(async () => { optionByText('Website chat (website-chat)').click(); });
        await act(async () => {});
        await act(async () => { setInputValue(inputByLabel('URL'), 'https://bespoke.test'); });
        // A static-model adapter lists with no key.
        await act(async () => { buttonByText('Refresh models').click(); });
        await act(async () => {});

        const calls = (fetch.mock.calls as [string, RequestInit?][]).filter(
            ([url]) => url.includes('/components/list-models'),
        );
        expect(calls.length).toBeGreaterThan(0);
        const bodies = calls.map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);
        expect(bodies.some((body) => body.adapter === 'website-chat')).toBe(true);
        expect(document.body.textContent ?? '').toContain('2 models loaded');
    });
});

describe('AISystemSettings endpoint form (ADR 0010/0011)', () => {
    it('shows the fixed translator (openai) for the LLM shortcut, with a read-only protocol', async () => {
        await renderSettings();
        await openLlmDialog();  // the openai translator is pre-filled and fixed

        // The shortcut fixes its translator: no Adapter picker (ADR 0019); the
        // protocol is derived, never a control.
        expect(() => comboboxByLabel('Adapter')).toThrow();
        expect(() => comboboxByLabel('Protocol')).toThrow();
        expect(document.body.textContent ?? '').toContain('Protocol: OpenAI-compatible chat');
        // The source column shows the address + key; the translator its config.
        expect(inputByLabel('URL')).toBeTruthy();
        expect(comboboxByLabel('API key')).toBeTruthy();
        expect(inputByLabel('Model')).toBeTruthy();
        // The inferred Headers / Secret Header are under Advanced, not shown yet.
        expect(() => fieldByLabel('Headers')).toThrow();
        expect(buttonByText('Advanced')).toBeTruthy();
    });

    it('reveals the extra fields under Advanced', async () => {
        await renderSettings();
        await openLlmDialog();
        // The inferred Headers / Secret Header are hidden until Advanced.
        expect(() => fieldByLabel('Headers')).toThrow();
        await act(async () => { buttonByText('Advanced').click(); });
        await act(async () => {});
        expect(fieldByLabel('Headers')).toBeTruthy();
    });

    it('shows the protocol as read-only text (not a select) for Custom', async () => {
        await renderSettings();
        await openEndpointDialog('Custom adapter…');
        // No Protocol control before an adapter is chosen; a hint explains it.
        expect(() => comboboxByLabel('Protocol')).toThrow();
        expect(document.body.textContent ?? '').toContain('Protocol: chosen automatically from the adapter');
        await act(async () => { openCombobox('Adapter'); });
        await act(async () => {});
        await act(async () => { optionByText('dev-targets chat (dev-targets-chat)').click(); });
        await act(async () => {});
        // The adapter's protocol is now shown as plain text, never a control.
        expect(() => comboboxByLabel('Protocol')).toThrow();
        expect(document.body.textContent ?? '').toContain('Protocol: website');
    });

    it('offers every translator adapter in the two-column form', async () => {
        await renderSettings();
        await openEndpointDialog('Custom adapter…');
        await act(async () => { openCombobox('Adapter'); });
        await act(async () => {});
        const options = Array.from(document.body.querySelectorAll('[role="option"]'))
            .map((el) => (el.textContent ?? '').trim());
        // The translator is the facet: the user may pick any installed adapter.
        expect(options).toContain('dev-targets chat (dev-targets-chat)');
        expect(options).toContain('OpenAI-compatible (openai)');
        expect(options).toContain('REST API (rest)');
    });

    it('does not offer a protocol dropdown when no adapter is selected', async () => {
        await renderSettings();
        await openEndpointDialog('Custom adapter…');
        expect(() => comboboxByLabel('Protocol')).toThrow();
        expect(document.body.textContent ?? '').toContain('Protocol: chosen automatically from the adapter');
    });

    it('stretches the API-key secret picker across the form', async () => {
        await renderSettings();
        await openLlmDialog();
        const combo = comboboxByLabel('API key');
        const formControl = combo.closest('.MuiFormControl-root');
        expect(formControl?.className ?? '').toContain('MuiFormControl-fullWidth');
    });

    it('presents the two-column source + facet model with shortcuts', async () => {
        await renderSettings();
        await openShortcutDialog('Dataset');
        const text = document.body.textContent ?? '';
        // Two columns: a Source and a Reader/Translator facet.
        expect(text).toContain('Source');
        expect(text).toContain('Reader');
        expect(text).toContain('A component is a');
        // The shortcuts pre-fill both columns (the legacy Type select is gone).
        expect(chipByText('Dataset')).toBeTruthy();
        expect(chipByText('LLM / chat endpoint')).toBeTruthy();
        expect(chipByText('Custom adapter…')).toBeTruthy();
        expect(() => comboboxByLabel('Type')).toThrow();
    });

    it('shows an inline error for invalid JSON and clears it when valid', async () => {
        await renderSettings();
        await openLlmDialog();  // openai declares `headers` (json, under Advanced)
        await act(async () => { buttonByText('Advanced').click(); });
        await act(async () => {});
        const headers = fieldByLabel('Headers');
        await act(async () => { setFieldValue(headers, '{ not json'); });
        expect(document.body.textContent ?? '').toContain('Invalid JSON');
        await act(async () => { setFieldValue(headers, '{"X-Test": "1"}'); });
        expect(document.body.textContent ?? '').not.toContain('Invalid JSON');
    });
});

describe('AISystemSettings data adapters (ADR 0009/0010)', () => {
    async function openDatasetDialog() {
        await openShortcutDialog('Dataset');
    }

    async function openAdvanced() {
        await act(async () => { buttonByText('Advanced').click(); });
        await act(async () => {});
    }

    it('auto-picks the data adapter from the file format, and lets you override it', async () => {
        await renderSettings();
        await openDatasetDialog();
        await act(async () => { chooseFile('data.csv'); });
        await act(async () => {});

        // The format is derived, read-only info; the single reader control defaults
        // to the auto-picked adapter (no manual Format select).
        expect(() => comboboxByLabel('Format')).toThrow();
        expect(document.body.textContent ?? '').toContain('Format: csv');
        expect((comboboxByLabel('Data adapter').textContent ?? '')).toContain('CSV');
        // The outline label is shrunk, so it never overlaps the rendered value.
        const dataAdapterLabel = Array.from(document.body.querySelectorAll('label')).find(
            (el) => (el.textContent ?? '').trim() === 'Data adapter',
        );
        expect(dataAdapterLabel?.className ?? '').toContain('MuiInputLabel-shrink');
        await act(async () => { openCombobox('Data adapter'); });
        await act(async () => {});
        expect(optionByText('Long CSV (long-csv)')).toBeTruthy();
        // The standard shortcut restricts the reader to the format's readers, so a
        // parquet-only reader is not offered for a csv file (ADR 0019).
        expect(() => optionByText('Parquet (parquet)')).toThrow();
    });

    it('renders a chosen data adapter\'s declared inputs (the shared registry)', async () => {
        await renderSettings();
        await openDatasetDialog();
        await act(async () => { chooseFile('data.csv'); });
        await act(async () => {});
        // The single reader control is visible; choose the other csv reader.
        await act(async () => { openCombobox('Data adapter'); });
        await act(async () => {});
        await act(async () => { optionByText('Long CSV (long-csv)').click(); });
        await act(async () => {});
        // `long-csv` declares an `id_column` config input; it renders under the
        // reader's own Advanced.
        await openAdvanced();
        expect(inputByLabel('Id column')).toBeTruthy();
    });

    it('persists the data-adapter override and its config', async () => {
        const fetch = mockFetch({});
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openDatasetDialog();
        await act(async () => { setInputValue(inputByLabel('Name'), 'My dataset'); });
        await act(async () => { chooseFile('data.csv'); });
        await act(async () => {});
        await act(async () => { openCombobox('Data adapter'); });
        await act(async () => {});
        await act(async () => { optionByText('Long CSV (long-csv)').click(); });
        await act(async () => {});
        await openAdvanced();
        await act(async () => { setInputValue(inputByLabel('Id column'), 'record_id'); });
        await act(async () => { buttonByText('Add component').click(); });
        await act(async () => {});

        const call = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.endsWith('/components') && init?.method === 'POST',
        );
        expect(call).toBeTruthy();
        const body = JSON.parse(String(call?.[1]?.body)) as {
            component_type?: string;
            adapter?: string;
            adapter_config?: Record<string, unknown>;
        };
        expect(body.component_type).toBe('dataset');
        expect(body.adapter).toBe('long-csv');
        expect(body.adapter_config).toEqual({ id_column: 'record_id' });
    });
});

describe('AISystemSettings two-column model (ADR 0016)', () => {
    it('derives the reader and the type from the uploaded file (dataset)', async () => {
        const fetch = mockFetch({});
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openShortcutDialog('Dataset');
        await act(async () => { setInputValue(inputByLabel('Name'), 'Iris'); });
        await act(async () => { chooseFile('data.csv'); });
        await act(async () => {});

        // The Reader column shows the derived reader; the type is derived from it.
        expect(document.body.textContent ?? '').toContain('Component type: dataset');
        expect((comboboxByLabel('Data adapter').textContent ?? '')).toContain('CSV');
        await act(async () => { buttonByText('Add component').click(); });
        await act(async () => {});

        const call = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.endsWith('/components') && init?.method === 'POST',
        );
        const body = JSON.parse(String(call?.[1]?.body)) as Record<string, unknown>;
        expect(body.component_type).toBe('dataset');
        expect(body.source).toBe('upload');
        // The reader is auto-picked by format (no explicit override).
        expect(body.adapter).toBeUndefined();
    });

    it('derives a model from an onnx reader', async () => {
        const fetch = mockFetch({});
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openShortcutDialog('Dataset');
        await act(async () => { setInputValue(inputByLabel('Name'), 'Net'); });
        await act(async () => { chooseFile('model.onnx'); });
        await act(async () => {});

        expect(document.body.textContent ?? '').toContain('Component type: model');
        await act(async () => { buttonByText('Add component').click(); });
        await act(async () => {});

        const call = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.endsWith('/components') && init?.method === 'POST',
        );
        const body = JSON.parse(String(call?.[1]?.body)) as Record<string, unknown>;
        // The type is derived from the reader (an onnx reader produces a
        // model-session); the format itself is derived server-side from the file.
        expect(body.component_type).toBe('model');
        expect(body.source).toBe('upload');
    });

    it('composes an endpoint from a source + a translator', async () => {
        const fetch = mockFetch({});
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openShortcutDialog('LLM / chat endpoint');
        await act(async () => { setInputValue(inputByLabel('Name'), 'gpt'); });
        await act(async () => { setInputValue(inputByLabel('URL'), 'https://api.test/v1'); });
        await act(async () => {});

        // The Translator column is the facet; the type is the endpoint.
        expect(document.body.textContent ?? '').toContain('Translator');
        expect(document.body.textContent ?? '').toContain('Component type: endpoint');
        await act(async () => { buttonByText('Add component').click(); });
        await act(async () => {});

        const call = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.endsWith('/components') && init?.method === 'POST',
        );
        const body = JSON.parse(String(call?.[1]?.body)) as Record<string, unknown>;
        expect(body.component_type).toBe('endpoint');
        // An endpoint is an address SOURCE + a translator (ADR 0017).
        expect(body.source).toBe('url');
        expect(body.source_config).toEqual({ url: 'https://api.test/v1' });
        expect(body.adapter).toBe('openai');
        expect(body.url).toBe('https://api.test/v1');
    });

    it('shows the package · class · version of the source and the reader', async () => {
        const fetch = mockFetch({});
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openShortcutDialog('Custom adapter…');
        await act(async () => { chipByText('Reader').click(); });
        await act(async () => {});
        await act(async () => { setInputValue(inputByLabel('Name'), 'Iris'); });
        await act(async () => { setInputValue(inputByLabel('URL'), 'https://example.test/data.csv'); });
        await act(async () => {});

        const text = document.body.textContent ?? '';
        // Both pickers show where the adapter comes from (visible, not Advanced).
        expect(text).toContain('aisc-plugin-interface · UrlSourceAdapter · 2');
        expect(text).toContain('aisc-plugin-interface · CsvDataAdapter · 2');
    });
});

describe('AISystemSettings usable-by (ADR 0009)', () => {
    const chatPlugin = { pid: 'pl1', name: 'ChatExample', display_name: 'Chat', enabled: true };
    const tablePlugin = { pid: 'pl2', name: 'TableExample', display_name: 'Table', enabled: true };

    async function renderAndSettle() {
        await renderSettings();
        for (let i = 0; i < 10; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    }

    it('shows the plugin whose endpoint slot accepts the component adapter face', async () => {
        vi.stubGlobal('fetch', mockFetch({
            components: [{ pid: 'e1', name: 'My LLM', description: '', component_type: 'endpoint', data: '', file_size: null, adapter: 'openai', protocol: 'openai-chat', url: 'https://x' }],
            plugins: [chatPlugin],
            inputDefinitions: { pl1: [{ name: 'target', label: 'Target', input_type: 'llm', required: true, accepts: ['openai-chat'] }] },
        }));
        await renderAndSettle();
        const text = document.body.textContent ?? '';
        expect(text).toContain('Usable by');
        expect(text).toContain('Chat');
        // No reason / "Why?" control is shown.
        expect(text).not.toContain('Why?');
    });

    it('shows the plugin whose data slot accepts the reader produces', async () => {
        vi.stubGlobal('fetch', mockFetch({
            components: [{ pid: 'd1', name: 'Iris', description: '', component_type: 'dataset', data: 'iris.csv', file_size: 100, format: 'csv', data_adapter: 'csv' }],
            plugins: [tablePlugin],
            inputDefinitions: { pl2: [{ name: 'dataset', label: 'Dataset', input_type: 'dataset', required: true, accepts: ['records', 'table'] }] },
        }));
        await renderAndSettle();
        expect(document.body.textContent ?? '').toContain('Table');
        expect(document.body.textContent ?? '').not.toContain('Why?');
    });

    it('applies slot role fit (ADR 0024) in addition to adapter compatibility', async () => {
        const toolComponent = {
            pid: 'e2', name: 'Tool LLM', description: '', component_type: 'endpoint',
            data: '', file_size: null, adapter: 'openai', protocol: 'openai-chat',
            url: 'https://x', roles: ['tool'],
        };
        vi.stubGlobal('fetch', mockFetch({
            components: [toolComponent],
            plugins: [chatPlugin],
            inputDefinitions: { pl1: [{ name: 'target', label: 'Target', input_type: 'llm', required: true, accepts: ['openai-chat'], roles: ['assessed'] }] },
        }));
        await renderAndSettle();
        expect(document.body.textContent ?? '').toContain('No installed plugin can use this component yet');

        await act(async () => root.unmount());
        container.remove();
        container = document.createElement('div');
        document.body.appendChild(container);
        root = createRoot(container);
        vi.stubGlobal('fetch', mockFetch({
            components: [toolComponent],
            plugins: [chatPlugin],
            inputDefinitions: { pl1: [{ name: 'target', label: 'Target', input_type: 'llm', required: true, accepts: ['openai-chat'], roles: ['tool'] }] },
        }));
        await renderAndSettle();
        expect(document.body.textContent ?? '').toContain('Chat');
    });

    it('says so when no installed plugin can use the component', async () => {
        vi.stubGlobal('fetch', mockFetch({
            components: [{ pid: 'm1', name: 'Lonely', description: '', component_type: 'model', data: 'x.bin', file_size: 5, format: 'onnx', data_adapter: 'onnx' }],
            plugins: [chatPlugin],
            inputDefinitions: { pl1: [{ name: 'target', label: 'Target', input_type: 'llm', required: true, accepts: ['openai-chat'] }] },
        }));
        await renderAndSettle();
        expect(document.body.textContent ?? '').toContain('No installed plugin can use this component yet');
    });
});

describe('AISystemSettings add-form (ADR 0016)', () => {
    /** The two columns of the add dialog (left = source, right = facet). */
    function dialogColumns(): HTMLElement[] {
        const container = document.querySelector('[role="dialog"] .MuiGrid2-container');
        return container ? (Array.from(container.children) as HTMLElement[]) : [];
    }

    it('creates components with the selected roles and a custom role slug', async () => {
        vi.stubGlobal('fetch', mockFetch({}));
        await renderSettings();
        await openLlmDialog();
        const assessed = document.querySelector('[data-testid="role-toggle-assessed"]') as HTMLElement;
        expect(assessed.getAttribute('aria-pressed')).toBe('true');
        await act(async () => { chipByText('Judge').click(); });
        await act(async () => { setInputValue(inputByLabel('Add custom role'), 'Reviewer'); });
        await act(async () => { buttonByText('Add role').click(); });
        await act(async () => {
            setInputValue(inputByLabel('Name'), 'Role LLM');
            setInputValue(inputByLabel('URL'), 'https://roles.example/v1');
        });
        await act(async () => { buttonByText('Add component').click(); });
        await act(async () => {});
        const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
        const call = (fetchMock.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.endsWith('/components') && init?.method === 'POST',
        );
        const body = JSON.parse(String(call?.[1]?.body)) as Record<string, unknown>;
        expect(body.roles).toEqual(['assessed', 'judge', 'reviewer']);
    });

    it('defaults the shortcut to the first item in the list', async () => {
        vi.stubGlobal('fetch', mockFetch({}));
        await renderSettings();
        await act(async () => { buttonByText('Add component').click(); });
        await act(async () => {});
        // The first shortcut (Dataset) is selected; the next (Model) is not.
        expect(chipByText('Dataset').className).toContain('MuiChip-filled');
        expect(chipByText('Model').className).toContain('MuiChip-outlined');
    });

    it('renders the endpoint address source on the left, with provenance', async () => {
        vi.stubGlobal('fetch', mockFetch({}));
        await renderSettings();
        await openShortcutDialog('LLM / chat endpoint');
        const [left, right] = dialogColumns();
        // The left column is the address SOURCE (the `url` source) + its inputs,
        // with its own package/class/version provenance (ADR 0017).
        expect(left.textContent).toContain('Source');
        expect(left.textContent).toContain('URL');
        expect(left.textContent).toContain('API key');
        expect(left.textContent).toContain('UrlSourceAdapter');
        // The right column is the TRANSLATOR (adapter picker + protocol + config).
        expect(right.textContent).toContain('Translator');
        expect(right.textContent).toContain('OpenAI-compatible');
        expect(right.textContent).toContain('Protocol');
        expect(right.textContent).toContain('Model');
    });

    it('renders the chosen translator on the right (dev-targets-chat)', async () => {
        vi.stubGlobal('fetch', mockFetch({}));
        await renderSettings();
        await openShortcutDialog('Custom adapter…');
        await act(async () => { openCombobox('Adapter'); });
        await act(async () => {});
        await act(async () => { optionByText('dev-targets chat (dev-targets-chat)').click(); });
        await act(async () => {});
        const [left, right] = dialogColumns();
        // The source stays the address source; the right column is the translator.
        expect(left.textContent).toContain('URL');
        expect(right.textContent).toContain('dev-targets chat');
        expect(right.textContent).toContain('aisc-plugin-example');
    });

    it('shows the endpoint source as read-only info, not a dropdown (ADR 0019)', async () => {
        vi.stubGlobal('fetch', mockFetch({}));
        await renderSettings();
        await openShortcutDialog('LLM / chat endpoint');
        // An endpoint's source is always the URL source: shown as text, not a select.
        const readonly = document.querySelector('[data-testid="source-readonly"]');
        expect(readonly?.textContent ?? '').toContain('URL (url)');
        expect(() => openCombobox('Source')).toThrow();
    });

    it('labels the source yields and the reader consumes (ADR 0019)', async () => {
        vi.stubGlobal('fetch', mockFetch({}));
        await renderSettings();
        await openShortcutDialog('Dataset');
        const [left, right] = dialogColumns();
        expect(left.textContent).toContain('Yields: bytes');
        expect(right.textContent).toContain('Consumes: bytes');
    });

    it('labels the address source and the translator consumes (ADR 0019)', async () => {
        vi.stubGlobal('fetch', mockFetch({}));
        await renderSettings();
        await openShortcutDialog('LLM / chat endpoint');
        const [left, right] = dialogColumns();
        // The URL source yields both bytes and an address; the translator consumes
        // the address.
        expect(left.textContent).toContain('Yields: bytes, address');
        expect(right.textContent).toContain('Consumes: address');
    });

    it('restricts the standard shortcuts: fixed source, no toggle (ADR 0019)', async () => {
        vi.stubGlobal('fetch', mockFetch({}));
        await renderSettings();
        // Dataset: a fixed upload source (read-only) + reader, no toggle.
        await openShortcutDialog('Dataset');
        expect(() => chipByText('Translator')).toThrow();
        expect(() => openCombobox('Source')).toThrow();
        await act(async () => { buttonByText('Cancel').click(); });
        await act(async () => {});
        // LLM: a fixed url source (read-only) + translator, no toggle.
        await openShortcutDialog('LLM / chat endpoint');
        expect(() => chipByText('Reader')).toThrow();
        expect(() => openCombobox('Source')).toThrow();
    });

    it('composes a reader from the URL source and derives the type (generic form, ADR 0019)', async () => {
        vi.stubGlobal('fetch', mockFetch({}));
        await renderSettings();
        await openShortcutDialog('Custom adapter…');
        // The URL source yields both bytes and an address: a Reader/Translator
        // toggle lets either facet be chosen.
        expect(chipByText('Reader')).toBeTruthy();
        expect(chipByText('Translator')).toBeTruthy();
        await act(async () => { chipByText('Reader').click(); });
        await act(async () => {});
        expect(document.body.textContent ?? '').toContain('Component type: dataset');
        expect(comboboxByLabel('Data adapter')).toBeTruthy();
        expect(document.body.textContent ?? '').toContain('Consumes: bytes');
    });

    it('lets a custom data reader be chosen from the generic form (ADR 0019)', async () => {
        const fetch = mockFetch({});
        vi.stubGlobal('fetch', fetch);
        await renderSettings();
        await openShortcutDialog('Custom adapter…');
        await act(async () => { chipByText('Reader').click(); });
        await act(async () => {});
        await act(async () => { setInputValue(inputByLabel('Name'), 'predictions'); });
        await act(async () => { setInputValue(inputByLabel('URL'), 'https://example.test/data.csv'); });
        await act(async () => { openCombobox('Data adapter'); });
        await act(async () => {});
        await act(async () => { optionByText('LLM eval predictions (llm-eval-predictions)').click(); });
        await act(async () => {});
        await act(async () => { buttonByText('Add component').click(); });
        await act(async () => {});

        const call = (fetch.mock.calls as [string, RequestInit?][]).find(
            ([url, init]) => url.endsWith('/components') && init?.method === 'POST',
        );
        const body = JSON.parse(String(call?.[1]?.body)) as Record<string, unknown>;
        expect(body.component_type).toBe('dataset');
        expect(body.adapter).toBe('llm-eval-predictions');
    });

    it('omits the compliance banner and system details card in the assessment presentation', async () => {
        await renderSettings({ presentation: 'assessment' });
        const text = document.body.textContent ?? '';
        expect(document.querySelector('[data-testid="compliance-components-banner"]')).toBeNull();
        expect(text).not.toContain('In compliance mode, components are declared from the AI card');
        expect(text).not.toContain('Components drive what can be assessed in this project.');
        expect(text).not.toContain('id: s1');
        expect(text).toContain('System and components');
        expect(text).toContain('Model A');
    });

    it('keeps the compliance banner absent and shows the system details card for classic presentation', async () => {
        await renderSettings({ presentation: 'app' });
        const text = document.body.textContent ?? '';
        expect(document.querySelector('[data-testid="compliance-components-banner"]')).toBeNull();
        expect(text).toContain('System');
        expect(text).toContain('id: s1');
        expect(text).toContain('Components drive what can be assessed in this project.');
        expect(text).toContain('AI System');
    });

    it('refetches when refreshToken changes and reports external changes via onChanged', async () => {
        const options: MockOptions = { components: [...components] };
        vi.stubGlobal('fetch', mockFetch(options));
        const onChanged = vi.fn();
        await renderSettings({ refreshToken: 0, onChanged });
        expect(document.body.textContent ?? '').toContain('Model A');

        // A component created elsewhere (e.g. a guided card row) appears on refresh.
        options.components = [
            ...components,
            {
                pid: 'c-guided',
                name: 'Guided connection',
                description: '',
                component_type: 'endpoint',
                data: '',
                file_size: null,
                url: 'https://guided.example/v1',
                adapter: 'openai',
                protocol: 'openai-chat',
            },
        ];
        await act(async () => {
            root.render(<AISystemSettings refreshToken={1} onChanged={onChanged} />);
        });
        await act(async () => {});
        expect(document.body.textContent ?? '').toContain('Guided connection');

        // An edit/delete done here notifies the guided page.
        const deleteIcon = document.querySelector('button[aria-label="Delete Model A"]') as HTMLButtonElement;
        expect(deleteIcon).toBeTruthy();
        await act(async () => {
            deleteIcon.click();
        });
        await act(async () => {});
        const deleteButtons = Array.from(document.querySelectorAll('button')).filter(
            (b) => (b.textContent ?? '').trim() === 'Delete',
        );
        expect(deleteButtons.length).toBeGreaterThan(0);
        await act(async () => { (deleteButtons[deleteButtons.length - 1] as HTMLButtonElement).click(); });
        await act(async () => {});
        expect(onChanged).toHaveBeenCalled();
    });
});
