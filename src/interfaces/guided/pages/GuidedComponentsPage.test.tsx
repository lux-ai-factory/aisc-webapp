// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import GuidedComponentsPage from './GuidedComponentsPage';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../../../context/ProjectContext', () => ({
    useProject: () => ({
        projectUUID: 'p1',
        projectName: 'demo',
        setProjectUUID: () => {},
        setProjectName: () => {},
        fileUploadingPids: new Set<string>(),
        addFileUploadingPid: () => {},
        removeFileUploadingPid: () => {},
    }),
}));

vi.mock('../../../components/AISystemSettings', () => ({
    default: ({ presentation = 'app' }: { presentation?: string }) => (
        <div data-testid="advanced-aisystem" data-presentation={presentation} />
    ),
}));

const adaptersCatalogue = {
    packages: {
        'aisc-plugin-interface': {
            '0.10.0': {
                source: 'builtin',
                adapters: [
                    { id: 'openai', label: 'OpenAI-compatible / LLM', kind: 'endpoint', roles: ['endpoint'], speaks: 'openai-chat', serves: ['openai-chat'], inputs: [] },
                    { id: 'rest', label: 'REST', kind: 'endpoint', roles: ['endpoint'], speaks: 'rest', serves: ['rest'], inputs: [] },
                    { id: 'a2a', label: 'Agent (A2A)', kind: 'endpoint', roles: ['endpoint'], speaks: 'agent', serves: ['openai-chat'], inputs: [] },
                    { id: 'oip', label: 'Model API (OIP)', kind: 'endpoint', roles: ['endpoint'], speaks: 'oip-v2', serves: ['openai-chat'], inputs: [] },
                    { id: 'plugin-chat', label: 'Plugin chat', kind: 'endpoint', roles: ['endpoint'], speaks: 'openai-chat', serves: ['openai-chat'], inputs: [] },
                ],
            },
        },
    },
};

interface Link {
    component_key: string;
    name: string;
    component_type: string;
    role: string;
    engine_component_pid: string;
    snapshot: Record<string, unknown>;
    changed: boolean;
    missing: boolean;
    captured_at: string;
}
interface Comp {
    pid: string;
    name: string;
    description: string;
    component_type: string;
    data: string;
    file_size: number | null;
    url?: string;
    protocol?: string;
    adapter?: string;
    adapter_config?: Record<string, unknown>;
    preset?: string;
    has_secret?: boolean;
    secret_key?: string;
    source?: string;
    source_config?: Record<string, unknown>;
    format?: string;
    source_dataset_pid?: string | null;
    json_value?: Record<string, unknown>;
}
interface Config {
    pid: string;
    category: string;
    key: string;
    name: string;
    masked_value: string;
    json_value: Record<string, unknown>;
    created_at: string;
    updated_at: string;
}

const qualifying = {
    pid: 'q1',
    questionnaire_id: 'qn1',
    answers: {},
    system_card: {},
    status: 'completed',
    system_version: { pid: 'v1', project_id: 'p1', number: 2, revision: 1, name: 'v2', version: '', provider: 'aisc', description: '', created_at: '2026-01-01', created_by: '' },
};

let links: Link[];
let systemComponents: Comp[];
let endpoints: Comp[];
let configs: Config[];
let calls: {
    url: string;
    method: string;
    body: Record<string, unknown>;
    rawBody?: BodyInit | null;
}[];
let seq: number;
let failUpload: boolean;
let failDerive: boolean;

function jsonBody(init?: RequestInit): Record<string, unknown> {
    return init?.body && typeof init.body === 'string'
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : {};
}
function ok(payload: unknown, status = 200) {
    return Promise.resolve({ ok: status < 300, status, json: async () => payload });
}

function endpoint(pid: string, name: string, extra: Partial<Comp> = {}): Comp {
    return {
        pid,
        name,
        description: '',
        component_type: 'endpoint',
        data: '',
        file_size: null,
        url: `https://${pid}.example/v1`,
        protocol: 'openai-chat',
        adapter: 'openai',
        adapter_config: { model: `${pid}-model` },
        preset: 'llm',
        has_secret: true,
        secret_key: 'key',
        source: 'url',
        source_config: { url: `https://${pid}.example/v1` },
        ...extra,
    };
}

function installFetch() {
    vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string, init?: RequestInit) => {
            const method = init?.method ?? 'GET';
            const body = jsonBody(init);
            calls.push({ url, method, body, rawBody: init?.body ?? null });
            if (url.endsWith('/adapters')) return ok(adaptersCatalogue);
            if (url.endsWith('/projects/p1/qualification')) return ok([qualifying]);
            if (url.endsWith('/projects/p1/aisystem')) {
                return ok({ pid: 'sys', name: 'sys', description: '', components: systemComponents });
            }
            if (url.endsWith('/projects/p1/endpoints')) return ok(endpoints);
            if (url.endsWith('/project/settings/p1') && method === 'GET') return ok(configs);
            if (url.endsWith('/project/settings/p1') && method === 'POST') {
                const created: Config = {
                    pid: `cfg-${++seq}`,
                    category: String(body.category ?? 'variables'),
                    key: String(body.key ?? ''),
                    name: String(body.name ?? ''),
                    masked_value: '',
                    json_value: (body.json_value as Record<string, unknown>) ?? {},
                    created_at: '2026-01-01',
                    updated_at: '2026-01-01',
                };
                configs = [...configs, created];
                return ok(created);
            }
            if (url.includes('/project/settings/p1/') && method === 'PATCH') {
                const settingPid = url.split('/project/settings/p1/')[1];
                const row = configs.find((c) => c.pid === settingPid);
                if (row) {
                    if (body.json_value) row.json_value = body.json_value as Record<string, unknown>;
                    if (body.name) row.name = String(body.name);
                }
                return ok(row ?? { pid: settingPid, json_value: body.json_value });
            }
            const cardLinkMatch = url.match(/\/card-components\/([^/]+)\/link$/);
            if (cardLinkMatch && method === 'POST') {
                const key = decodeURIComponent(cardLinkMatch[1]);
                const link = links.find((l) => l.component_key === key);
                if (!link) return ok({ detail: 'no such card component' }, 404);
                const componentPid = String(body.engine_component_pid ?? '');
                const comp = systemComponents.find((c) => c.pid === componentPid);
                link.engine_component_pid = comp ? comp.pid : '';
                link.missing = !comp;
                link.changed = false;
                link.snapshot = comp ? { pid: comp.pid, name: comp.name } : {};
                return ok({ ...link });
            }
            if (url.endsWith('/card-components') && method === 'GET') {
                return ok(links.map((l) => ({ ...l })));
            }
            if (url.includes('/project/settings/p1/derive-features') && method === 'POST') {
                if (failDerive) return ok({ detail: 'derive exploded' }, 500);
                return ok({ features: [{ name: 'org_name', dtype: 'string' }, { name: 'country' }] });
            }
            if (url.endsWith('/projects/p1/components') && method === 'POST') {
                const type = String(body.component_type ?? 'endpoint');
                const adapterId = type === 'endpoint' ? String(body.adapter ?? 'openai') : '';
                const created: Comp = {
                    pid: `comp-${++seq}`,
                    name: String(body.name ?? ''),
                    description: '',
                    component_type: type,
                    data: '',
                    file_size: null,
                    url: String(body.url ?? ''),
                    protocol: type === 'endpoint' ? String(body.protocol ?? '') : '',
                    adapter: adapterId,
                    adapter_config: (body.adapter_config as Record<string, unknown>) ?? {},
                    preset: String(body.preset ?? ''),
                    has_secret: Boolean(body.secret),
                    secret_key: body.secret ? `component:${seq}:key` : '',
                    source: String(body.source ?? (type === 'endpoint' ? 'url' : 'upload')),
                    source_config: (body.source_config as Record<string, unknown>) ?? {},
                    format: body.format ? String(body.format) : undefined,
                    source_dataset_pid: body.source_dataset_pid
                        ? String(body.source_dataset_pid)
                        : null,
                    json_value: (body.json_value as Record<string, unknown>) ?? {},
                };
                if (body.scope === 'configurator' || body.scope === 'test_tool') {
                    endpoints = [...endpoints, created];
                } else {
                    systemComponents = [...systemComponents, created];
                }
                return ok(created);
            }
            if (url.includes('/components/') && url.endsWith('/data') && method === 'PUT') {
                const componentPid = url.split('/components/')[1].replace('/data', '');
                const comp =
                    systemComponents.find((c) => c.pid === componentPid) ??
                    endpoints.find((c) => c.pid === componentPid);
                if (!comp) return ok({ detail: 'no such component' }, 404);
                if (failUpload) return ok({ detail: 'upload exploded' }, 500);
                const form = init?.body as FormData;
                const file = form.get('file') as File | null;
                if (!file) return ok({ detail: 'Invalid file' }, 500);
                comp.data = file.name;
                comp.file_size = file.size;
                const dot = file.name.lastIndexOf('.');
                comp.format = dot >= 0 ? file.name.slice(dot + 1).toLowerCase() : '';
                return ok({ file_name: file.name, file_size: file.size });
            }
            if (url.includes('/components/') && method === 'PATCH') {
                const componentPid = url.split('/components/')[1];
                const comp =
                    systemComponents.find((c) => c.pid === componentPid) ??
                    endpoints.find((c) => c.pid === componentPid);
                if (!comp) return ok({ detail: 'no such component' }, 404);
                if (body.name !== undefined) comp.name = String(body.name);
                if (body.url !== undefined) comp.url = String(body.url);
                if (body.adapter !== undefined) comp.adapter = String(body.adapter);
                if (body.protocol !== undefined) comp.protocol = String(body.protocol);
                if (body.source !== undefined) comp.source = String(body.source);
                if (body.source_config !== undefined) {
                    comp.source_config = body.source_config as Record<string, unknown>;
                }
                if (body.format !== undefined) comp.format = String(body.format);
                if (body.json_value !== undefined) {
                    comp.json_value = body.json_value as Record<string, unknown>;
                }
                if (body.adapter_config !== undefined) {
                    comp.adapter_config = body.adapter_config as Record<string, unknown>;
                }
                if (body.secret) {
                    comp.has_secret = true;
                    comp.secret_key = comp.secret_key || `component:${comp.pid}:key`;
                }
                return ok({ ...comp });
            }
            if (url.includes('/components/') && method === 'DELETE') {
                const componentPid = url.split('/components/')[1];
                systemComponents = systemComponents.filter((c) => c.pid !== componentPid);
                endpoints = endpoints.filter((c) => c.pid !== componentPid);
                for (const link of links) {
                    if (link.engine_component_pid === componentPid) {
                        link.engine_component_pid = '';
                        link.missing = true;
                        link.snapshot = {};
                    }
                }
                return Promise.resolve({ ok: true, status: 204, json: async () => undefined });
            }
            return ok([]);
        }),
    );
}

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    seq = 0;
    failUpload = false;
    failDerive = false;
    calls = [];
    links = [
        {
            component_key: 'c1',
            name: 'Gemma model',
            component_type: 'llm',
            role: 'assessed model',
            engine_component_pid: '',
            snapshot: {},
            changed: false,
            missing: true,
            captured_at: '2026-01-01',
        },
        {
            component_key: 'c2',
            name: 'OpenAI model',
            component_type: 'llm',
            role: 'assessed model',
            engine_component_pid: 'comp-existing',
            snapshot: {},
            changed: false,
            missing: false,
            captured_at: '2026-01-01',
        },
    ];
    systemComponents = [
        endpoint('comp-existing', 'Existing OpenAI connection', {
            url: 'https://api.openai.com/v1',
            adapter_config: { model: 'gpt-4o' },
        }),
    ];
    endpoints = [
        endpoint('ep-config', 'Configurator LLM', {
            url: 'https://config.example/v1',
            adapter_config: { model: 'cfg-model' },
        }),
        endpoint('ep-tool', 'Judge tool LLM', {
            url: 'https://tool.example/v1',
            adapter_config: { model: 'tool-model' },
        }),
    ];
    configs = [
        {
            pid: 'cfg1',
            category: 'variables',
            key: 'ai_assistant',
            name: 'AI assistant model',
            masked_value: '',
            json_value: { type: 'string', value: 'ep-config' },
            created_at: '2026-01-01',
            updated_at: '2026-01-01',
        },
    ];
    installFetch();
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

async function flush(times = 6) {
    for (let i = 0; i < times; i += 1) {
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
    }
}

async function renderPage() {
    await act(async () => {
        root.render(<GuidedComponentsPage />);
    });
    await flush();
}

function buttonIn(el: ParentNode, text: string): HTMLElement {
    const found = Array.from(el.querySelectorAll('button')).find((b) =>
        (b.textContent ?? '').trim().includes(text),
    );
    if (!found) throw new Error(`button not found: ${text}`);
    return found as HTMLElement;
}

async function click(el: Element | null | undefined) {
    expect(el, 'element to click').toBeTruthy();
    await act(async () => {
        (el as HTMLElement).click();
    });
    await flush();
}

function setValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
    const proto =
        el instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : el instanceof HTMLSelectElement
              ? HTMLSelectElement.prototype
              : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    if (!(el instanceof HTMLSelectElement)) el.dispatchEvent(new Event('change', { bubbles: true }));
}

function setFileInput(el: HTMLInputElement, file: File) {
    Object.defineProperty(el, 'files', { value: [file], configurable: true });
    el.dispatchEvent(new Event('change', { bubbles: true }));
}

function cardLink(key: string, name: string, componentType = 'other_data'): Link {
    return {
        component_key: key,
        name,
        component_type: componentType,
        role: 'assessed',
        engine_component_pid: '',
        snapshot: {},
        changed: false,
        missing: true,
        captured_at: '2026-01-01',
    };
}

function dialog(title?: string): HTMLElement {
    const all = Array.from(document.querySelectorAll('[role="dialog"]')) as HTMLElement[];
    const el = title ? all.find((d) => (d.textContent ?? '').includes(title)) : all[all.length - 1];
    if (!el) throw new Error('dialog not found');
    return el;
}

describe('GuidedComponentsPage', () => {
    it('renders assessed card components, configurator and test tools with categories and advanced editor', async () => {
        await renderPage();
        const assessed = document.querySelector('[data-testid="guided-components-assessed"]') as HTMLElement;
        const c1 = assessed.querySelector('[data-testid="card-component-c1"]') as HTMLElement;
        const c2 = assessed.querySelector('[data-testid="card-component-c2"]') as HTMLElement;
        expect(c1.textContent).toContain('Gemma model');
        expect(c1.textContent).toContain('Assessed');
        expect(c1.textContent).toContain('Not connected');
        expect(buttonIn(c1, 'Create connection')).toBeTruthy();
        expect(c2.textContent).toContain('OpenAI model');
        expect(c2.textContent).toContain('OpenAI-compatible / LLM');
        expect(c2.textContent).toContain('gpt-4o');
        expect(c2.textContent).toContain('key set');
        expect(buttonIn(c2, 'Edit connection')).toBeTruthy();
        expect(buttonIn(c2, 'Delete')).toBeTruthy();

        const cfgSection = document.querySelector('[data-testid="guided-components-configurator"]') as HTMLElement;
        expect(cfgSection.querySelector('[data-testid="configurator-ep-config"]')).toBeTruthy();
        expect(cfgSection.textContent).toContain('Configurator LLM');
        expect(cfgSection.textContent).toContain('Configurator');

        const toolSection = document.querySelector('[data-testid="guided-components-test-tools"]') as HTMLElement;
        expect(toolSection.querySelector('[data-testid="test-tool-ep-tool"]')).toBeTruthy();
        expect(toolSection.textContent).toContain('Judge tool LLM');
        expect(toolSection.textContent).not.toContain('Configurator LLM');

        const advanced = document.querySelector('[data-testid="guided-components-advanced"]') as HTMLElement;
        expect(advanced.textContent).toContain('Advanced component editor');
        expect(advanced.querySelector('[data-testid="advanced-aisystem"]')?.getAttribute('data-presentation')).toBe('assessment');
    });

    it('creates, edits and deletes an assessed connection and links it to the card component', async () => {
        await renderPage();
        const row = () => document.querySelector('[data-testid="card-component-c1"]') as HTMLElement;
        await click(buttonIn(row(), 'Create connection'));
        const d = dialog();
        expect(d.textContent).toContain('Create connection');
        setValue(d.querySelector('input[aria-label="Name"]') as HTMLInputElement, 'Gemma connection');
        setValue(d.querySelector('input[aria-label="Base URL"]') as HTMLInputElement, 'https://gemma.example/v1');
        setValue(d.querySelector('input[aria-label="Model"]') as HTMLInputElement, 'gemma-2');
        setValue(d.querySelector('input[aria-label="API key"]') as HTMLInputElement, 'sk-live');
        await act(async () => {
            buttonIn(d, 'Create connection').click();
        });
        await flush(8);

        const createCall = calls.find((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components'));
        expect(createCall).toBeTruthy();
        expect(createCall!.body).toMatchObject({
            name: 'Gemma connection',
            scope: 'assessed',
            component_type: 'endpoint',
            source: 'url',
            source_config: { url: 'https://gemma.example/v1' },
            url: 'https://gemma.example/v1',
            adapter: 'openai',
            protocol: 'openai-chat',
            preset: 'llm',
            adapter_config: { model: 'gemma-2' },
            secret: 'sk-live',
        });
        const createdPid = `comp-${seq}`;
        const linkCall = calls.find((c) => c.method === 'POST' && c.url.endsWith('/card-components/c1/link'));
        expect(linkCall).toBeTruthy();
        expect(linkCall!.body).toEqual({ engine_component_pid: createdPid });

        expect(row().textContent).toContain('Gemma connection');
        expect(row().textContent).toContain('gemma-2');
        expect(row().textContent).toContain('key set');

        // Edit: PATCH then relink; empty key is not sent.
        await click(buttonIn(row(), 'Edit connection'));
        const d2 = dialog();
        setValue(d2.querySelector('input[aria-label="Model"]') as HTMLInputElement, 'gemma-3');
        setValue(d2.querySelector('input[aria-label="Base URL"]') as HTMLInputElement, 'https://gemma2.example/v1');
        await act(async () => {
            buttonIn(d2, 'Save changes').click();
        });
        await flush(8);
        const patchCall = calls.find((c) => c.method === 'PATCH' && c.url.includes(`/components/${createdPid}`));
        expect(patchCall).toBeTruthy();
        expect(patchCall!.body).toMatchObject({
            url: 'https://gemma2.example/v1',
            adapter_config: { model: 'gemma-3' },
        });
        expect(patchCall!.body).not.toHaveProperty('secret');
        const relinkCall = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/card-components/c1/link')).pop();
        expect(relinkCall).toBeTruthy();
        expect(row().textContent).toContain('gemma-3');

        // Delete connection: deletes component; row returns to not connected.
        await click(buttonIn(row(), 'Delete'));
        const confirm = dialog('Delete connection');
        await act(async () => {
            buttonIn(confirm, 'Delete').click();
        });
        await flush(8);
        expect(calls.some((c) => c.method === 'DELETE' && c.url.includes(`/components/${createdPid}`))).toBe(true);
        expect(row().textContent).toContain('Not connected');
        expect(buttonIn(row(), 'Create connection')).toBeTruthy();
    });

    it('adds configurator and test-tool LLMs, switches configurator, clears it, and deletes configurator clearing config', async () => {
        await renderPage();
        const cfgSection = () => document.querySelector('[data-testid="guided-components-configurator"]') as HTMLElement;
        const toolSection = () => document.querySelector('[data-testid="guided-components-test-tools"]') as HTMLElement;

        // Configurator LLM: LLM-only payload, then sets ai_assistant.
        await click(buttonIn(cfgSection(), 'Add configurator LLM'));
        const d = dialog();
        expect(d.querySelector('select[aria-label="Adapter"]')).toBeNull();
        setValue(d.querySelector('input[aria-label="Name"]') as HTMLInputElement, 'New configurator');
        setValue(d.querySelector('input[aria-label="Base URL"]') as HTMLInputElement, 'https://newcfg.example/v1');
        setValue(d.querySelector('input[aria-label="Model"]') as HTMLInputElement, 'cfg-model-2');
        setValue(d.querySelector('input[aria-label="API key"]') as HTMLInputElement, 'sk-cfg');
        await act(async () => {
            buttonIn(d, 'Add configurator LLM').click();
        });
        await flush(8);
        const cfgCreate = calls.find((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components'));
        expect(cfgCreate!.body).toMatchObject({
            name: 'New configurator',
            scope: 'configurator',
            component_type: 'endpoint',
            adapter: 'openai',
            protocol: 'openai-chat',
            preset: 'llm',
            adapter_config: { model: 'cfg-model-2' },
            secret: 'sk-cfg',
        });
        const newCfgPid = `comp-${seq}`;
        const cfgSet = calls.find((c) => c.method === 'PATCH' && c.url.includes('/project/settings/p1/cfg1'));
        expect(cfgSet!.body).toEqual({ json_value: { type: 'string', value: newCfgPid } });
        expect(cfgSection().querySelector(`[data-testid="configurator-${newCfgPid}"]`)).toBeTruthy();
        // previous configurator is now a non-selected project-level LLM -> test tools
        expect(toolSection().querySelector('[data-testid="test-tool-ep-config"]')).toBeTruthy();

        // Test tool LLM: scope test_tool and does NOT touch ai_assistant config.
        const configCallsBefore = calls.filter((c) => c.url.includes('/project/settings/p1') && c.method !== 'GET').length;
        await click(buttonIn(toolSection(), 'Add test tool LLM'));
        const d2 = dialog();
        setValue(d2.querySelector('input[aria-label="Name"]') as HTMLInputElement, 'Judge model');
        setValue(d2.querySelector('input[aria-label="Base URL"]') as HTMLInputElement, 'https://judge.example/v1');
        setValue(d2.querySelector('input[aria-label="Model"]') as HTMLInputElement, 'judge-1');
        await act(async () => {
            buttonIn(d2, 'Add test tool LLM').click();
        });
        await flush(8);
        const toolCreate = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(toolCreate!.body).toMatchObject({
            name: 'Judge model',
            scope: 'test_tool',
            adapter: 'openai',
            protocol: 'openai-chat',
            adapter_config: { model: 'judge-1' },
        });
        expect(toolCreate!.body).not.toHaveProperty('secret');
        const configCallsAfter = calls.filter((c) => c.url.includes('/project/settings/p1') && c.method !== 'GET').length;
        expect(configCallsAfter).toBe(configCallsBefore);
        const judgePid = `comp-${seq}`;
        expect(toolSection().querySelector(`[data-testid="test-tool-${judgePid}"]`)).toBeTruthy();

        // Use as configurator updates ai_assistant and moves it into configurator.
        await click(buttonIn(toolSection().querySelector('[data-testid="test-tool-ep-tool"]')!, 'Use as configurator'));
        const switchCall = calls.filter((c) => c.method === 'PATCH' && c.url.includes('/project/settings/p1/cfg1')).pop();
        expect(switchCall!.body).toEqual({ json_value: { type: 'string', value: 'ep-tool' } });
        expect(cfgSection().querySelector('[data-testid="configurator-ep-tool"]')).toBeTruthy();
        expect(toolSection().querySelector('[data-testid="test-tool-ep-tool"]')).toBeNull();

        // Clear configurator sets value "" and shows empty state.
        await click(buttonIn(cfgSection(), 'Clear configurator'));
        const clearCall = calls.filter((c) => c.method === 'PATCH' && c.url.includes('/project/settings/p1/cfg1')).pop();
        expect(clearCall!.body).toEqual({ json_value: { type: 'string', value: '' } });
        expect(cfgSection().querySelector('[data-testid="configurator-empty"]')).toBeTruthy();

        // Delete configurator clears the config value and deletes the component.
        await click(buttonIn(toolSection().querySelector('[data-testid="test-tool-ep-tool"]')!, 'Use as configurator'));
        await click(buttonIn(cfgSection().querySelector('[data-testid="configurator-ep-tool"]')!, 'Delete'));
        const confirm = dialog('Delete connection');
        await act(async () => {
            buttonIn(confirm, 'Delete').click();
        });
        await flush(8);
        expect(calls.some((c) => c.method === 'DELETE' && c.url.includes('/components/ep-tool'))).toBe(true);
        const deleteClear = calls.filter((c) => c.method === 'PATCH' && c.url.includes('/project/settings/p1/cfg1')).pop();
        expect(deleteClear!.body).toEqual({ json_value: { type: 'string', value: '' } });
    });

    it('offers every component kind for assessed create and keeps configurator/test tool LLM-only', async () => {
        await renderPage();
        const c1 = document.querySelector('[data-testid="card-component-c1"]') as HTMLElement;
        await click(buttonIn(c1, 'Create connection'));
        const d = dialog();
        const typeSelect = d.querySelector('select[aria-label="Component type"]') as HTMLSelectElement;
        expect(typeSelect).toBeTruthy();
        expect(typeSelect.value).toBe('llm');
        expect(Array.from(typeSelect.options).map((o) => (o.textContent ?? '').trim())).toEqual([
            'Dataset',
            'Model',
            'DataShape (from a dataset)',
            'LLM / chat endpoint',
            'Agent (A2A)',
            'Model API (OIP)',
            'REST API',
            'Custom adapter…',
        ]);
        await click(buttonIn(d, 'Cancel'));

        const cfgSection = document.querySelector('[data-testid="guided-components-configurator"]') as HTMLElement;
        await click(buttonIn(cfgSection, 'Add configurator LLM'));
        const dc = dialog();
        expect(dc.querySelector('select[aria-label="Component type"]')).toBeNull();
        expect(dc.querySelector('select[aria-label="Adapter"]')).toBeNull();
        await click(buttonIn(dc, 'Cancel'));

        const toolSection = document.querySelector('[data-testid="guided-components-test-tools"]') as HTMLElement;
        await click(buttonIn(toolSection, 'Add test tool LLM'));
        const dt = dialog();
        expect(dt.querySelector('select[aria-label="Component type"]')).toBeNull();
        expect(dt.querySelector('select[aria-label="Adapter"]')).toBeNull();
    });

    it('defaults the assessed component kind from the card component type', async () => {
        links.push(cardLink('c-other', 'Organisation list', 'other_data'));
        links.push(cardLink('c-model', 'Guard model', 'model'));
        links.push(cardLink('c-llm', 'Chat model', 'llm'));
        await renderPage();

        for (const [key, expected] of [
            ['c-other', 'dataset'],
            ['c-model', 'model'],
            ['c-llm', 'llm'],
        ] as const) {
            const row = document.querySelector(`[data-testid="card-component-${key}"]`) as HTMLElement;
            await click(buttonIn(row, 'Create connection'));
            const d = dialog();
            expect((d.querySelector('select[aria-label="Component type"]') as HTMLSelectElement).value).toBe(expected);
            await click(buttonIn(d, 'Cancel'));
        }
    });

    it('creates an uploaded dataset, uploads the file before linking, and surfaces upload errors', async () => {
        links.push(cardLink('c-upload', 'Organisation list', 'other_data'));
        links.push(cardLink('c-upload-fail', 'Backup list', 'other_data'));
        await renderPage();

        const uploadRow = document.querySelector('[data-testid="card-component-c-upload"]') as HTMLElement;
        await click(buttonIn(uploadRow, 'Create connection'));
        const d = dialog();
        expect((d.querySelector('select[aria-label="Component type"]') as HTMLSelectElement).value).toBe('dataset');
        expect((d.querySelector('select[aria-label="Source"]') as HTMLSelectElement).value).toBe('upload');
        const fileInput = d.querySelector('input[aria-label="File"]') as HTMLInputElement;
        await act(async () => {
            setFileInput(fileInput, new File(['org,country\nACME,FR'], 'orgs.csv', { type: 'text/csv' }));
        });
        await act(async () => {
            buttonIn(d, 'Create connection').click();
        });
        await flush(10);

        const postIdx = calls.findIndex((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components'));
        expect(postIdx).toBeGreaterThanOrEqual(0);
        expect(calls[postIdx].body).toEqual({
            name: 'Organisation list',
            component_type: 'dataset',
            source: 'upload',
            scope: 'assessed',
        });
        const created = systemComponents[systemComponents.length - 1];
        expect(created.component_type).toBe('dataset');
        const putIdx = calls.findIndex((c) => c.method === 'PUT' && c.url.endsWith(`/components/${created.pid}/data`));
        expect(putIdx).toBeGreaterThan(postIdx);
        const putBody = calls[putIdx].rawBody as FormData;
        expect(putBody instanceof FormData).toBe(true);
        expect((putBody.get('file') as File).name).toBe('orgs.csv');
        const linkIdx = calls.findIndex((c) => c.method === 'POST' && c.url.endsWith('/card-components/c-upload/link'));
        expect(linkIdx).toBeGreaterThan(putIdx);
        expect(calls[linkIdx].body).toEqual({ engine_component_pid: created.pid });

        const linkedRow = () => document.querySelector('[data-testid="card-component-c-upload"]') as HTMLElement;
        expect(linkedRow().textContent).toContain('Dataset · csv · Uploaded');

        // Upload failure: component exists, no link, clear error, dialog closes.
        failUpload = true;
        const failRow = document.querySelector('[data-testid="card-component-c-upload-fail"]') as HTMLElement;
        await click(buttonIn(failRow, 'Create connection'));
        const d2 = dialog();
        const fileInput2 = d2.querySelector('input[aria-label="File"]') as HTMLInputElement;
        await act(async () => {
            setFileInput(fileInput2, new File(['x'], 'broken.csv', { type: 'text/csv' }));
        });
        await act(async () => {
            buttonIn(d2, 'Create connection').click();
        });
        await flush(10);
        const alert = document.querySelector('.guided-components-error[role="alert"]');
        expect(alert?.textContent ?? '').toContain('file upload failed');
        expect(alert?.textContent ?? '').toContain('upload exploded');
        expect(calls.some((c) => c.url.endsWith('/card-components/c-upload-fail/link'))).toBe(false);
        const failRowAfter = document.querySelector('[data-testid="card-component-c-upload-fail"]') as HTMLElement;
        expect(failRowAfter.textContent).toContain('Not connected');
        expect(document.querySelector('[role="dialog"] input[aria-label="Name"]')).toBeNull();
    });

    it('creates dataset and model URL references with derived format', async () => {
        links.push(cardLink('c-ds-url', 'Organisation list', 'other_data'));
        links.push(cardLink('c-model-url', 'Guard model', 'model'));
        await renderPage();

        const dsRow = document.querySelector('[data-testid="card-component-c-ds-url"]') as HTMLElement;
        await click(buttonIn(dsRow, 'Create connection'));
        const d = dialog();
        setValue(d.querySelector('select[aria-label="Source"]') as HTMLSelectElement, 'url');
        setValue(d.querySelector('input[aria-label="URL"]') as HTMLInputElement, 'https://example.test/orgs.csv');
        await act(async () => {
            buttonIn(d, 'Create connection').click();
        });
        await flush(8);
        let create = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(create!.body).toEqual({
            name: 'Organisation list',
            component_type: 'dataset',
            source: 'url',
            source_config: { url: 'https://example.test/orgs.csv' },
            format: 'csv',
            scope: 'assessed',
        });
        const dsCreated = systemComponents[systemComponents.length - 1];
        expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/card-components/c-ds-url/link') && (c.body as { engine_component_pid?: string }).engine_component_pid === dsCreated.pid)).toBe(true);
        expect((document.querySelector('[data-testid="card-component-c-ds-url"]') as HTMLElement).textContent).toContain('Dataset · csv · URL https://example.test/orgs.csv');

        const modelRow = document.querySelector('[data-testid="card-component-c-model-url"]') as HTMLElement;
        await click(buttonIn(modelRow, 'Create connection'));
        const d2 = dialog();
        expect((d2.querySelector('select[aria-label="Component type"]') as HTMLSelectElement).value).toBe('model');
        setValue(d2.querySelector('select[aria-label="Source"]') as HTMLSelectElement, 'url');
        setValue(d2.querySelector('input[aria-label="URL"]') as HTMLInputElement, 'https://example.test/guard.onnx');
        await act(async () => {
            buttonIn(d2, 'Create connection').click();
        });
        await flush(8);
        create = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(create!.body).toEqual({
            name: 'Guard model',
            component_type: 'model',
            source: 'url',
            source_config: { url: 'https://example.test/guard.onnx' },
            format: 'onnx',
            scope: 'assessed',
        });
        const modelCreated = systemComponents[systemComponents.length - 1];
        expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/card-components/c-model-url/link') && (c.body as { engine_component_pid?: string }).engine_component_pid === modelCreated.pid)).toBe(true);
        expect((document.querySelector('[data-testid="card-component-c-model-url"]') as HTMLElement).textContent).toContain('Model · onnx · URL https://example.test/guard.onnx');
    });

    it('derives a datashape from a chosen dataset, links it, and disables create when no dataset exists', async () => {
        links.push(cardLink('c-shape-no-ds', 'No dataset shape', 'other'));
        await renderPage();
        const noDsRow = document.querySelector('[data-testid="card-component-c-shape-no-ds"]') as HTMLElement;
        await click(buttonIn(noDsRow, 'Create connection'));
        const noDsDialog = dialog();
        setValue(noDsDialog.querySelector('select[aria-label="Component type"]') as HTMLSelectElement, 'datashape');
        expect(noDsDialog.querySelector('[data-testid="datashape-no-datasets"]')).toBeTruthy();
        expect(buttonIn(noDsDialog, 'Create connection')).toHaveProperty('disabled', true);
        await click(buttonIn(noDsDialog, 'Cancel'));

        // Add a dataset and a fresh card row, then derive and create.
        systemComponents.push({
            pid: 'ds-existing',
            name: 'Org dataset',
            description: '',
            component_type: 'dataset',
            data: 'orgs.csv',
            file_size: 12,
            format: 'csv',
            source: 'upload',
            source_config: {},
        });
        links.push(cardLink('c-shape', 'Organisation shape', 'other'));
        await click(buttonIn(document.querySelector('[data-testid="guided-components-section"]') ?? document.body, 'Refresh'));
        await flush(8);
        const row = document.querySelector('[data-testid="card-component-c-shape"]') as HTMLElement;
        await click(buttonIn(row, 'Create connection'));
        const d = dialog();
        setValue(d.querySelector('select[aria-label="Component type"]') as HTMLSelectElement, 'datashape');
        const sourceSelect = d.querySelector('select[aria-label="Source dataset"]') as HTMLSelectElement;
        expect(Array.from(sourceSelect.options).map((o) => o.value)).toContain('ds-existing');
        setValue(sourceSelect, 'ds-existing');
        await flush(8);
        expect(calls.some((c) => c.url.includes('/derive-features') && c.url.includes('source_dataset_pid=ds-existing'))).toBe(true);
        expect(d.querySelector('[data-testid="datashape-derived-hint"]')?.textContent ?? '').toContain('Derived 2 features from Org dataset.');
        await act(async () => {
            buttonIn(d, 'Create connection').click();
        });
        await flush(8);
        const create = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(create!.body).toEqual({
            name: 'Organisation shape',
            component_type: 'datashape',
            source_dataset_pid: 'ds-existing',
            json_value: {
                features: [
                    { name: 'org_name', dtype: 'string' },
                    { name: 'country' },
                ],
            },
            scope: 'assessed',
        });
        const created = systemComponents[systemComponents.length - 1];
        expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/card-components/c-shape/link') && (c.body as { engine_component_pid?: string }).engine_component_pid === created.pid)).toBe(true);
        expect((document.querySelector('[data-testid="card-component-c-shape"]') as HTMLElement).textContent).toContain('DataShape · from Org dataset');
    });

    it('creates Agent, REST, Model API and Custom adapter endpoint payloads', async () => {
        links.push(cardLink('c-agent', 'Agent row', 'other'));
        links.push(cardLink('c-rest', 'REST row', 'other'));
        links.push(cardLink('c-oip', 'Model API row', 'other'));
        links.push(cardLink('c-custom', 'Custom row', 'other'));
        await renderPage();

        // Agent (A2A)
        await click(buttonIn(document.querySelector('[data-testid="card-component-c-agent"]') as HTMLElement, 'Create connection'));
        let d = dialog();
        setValue(d.querySelector('select[aria-label="Component type"]') as HTMLSelectElement, 'agent');
        expect(d.querySelector('select[aria-label="Adapter"]')).toBeNull();
        setValue(d.querySelector('input[aria-label="Base URL"]') as HTMLInputElement, 'https://agent.example');
        await act(async () => { buttonIn(d, 'Create connection').click(); });
        await flush(8);
        let create = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(create!.body).toMatchObject({
            name: 'Agent row',
            component_type: 'endpoint',
            scope: 'assessed',
            adapter: 'a2a',
            protocol: 'agent',
            preset: 'agent',
            url: 'https://agent.example',
        });

        // REST API
        await click(buttonIn(document.querySelector('[data-testid="card-component-c-rest"]') as HTMLElement, 'Create connection'));
        d = dialog();
        setValue(d.querySelector('select[aria-label="Component type"]') as HTMLSelectElement, 'rest');
        setValue(d.querySelector('input[aria-label="Base URL"]') as HTMLInputElement, 'https://rest.example/api');
        await act(async () => { buttonIn(d, 'Create connection').click(); });
        await flush(8);
        create = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(create!.body).toMatchObject({
            name: 'REST row',
            component_type: 'endpoint',
            adapter: 'rest',
            protocol: 'rest',
            url: 'https://rest.example/api',
        });
        expect(create!.body).not.toHaveProperty('preset');

        // Model API (OIP) — backend removed the preset; adapter + spoken protocol are sent.
        await click(buttonIn(document.querySelector('[data-testid="card-component-c-oip"]') as HTMLElement, 'Create connection'));
        d = dialog();
        setValue(d.querySelector('select[aria-label="Component type"]') as HTMLSelectElement, 'model_api');
        expect(d.querySelector('input[aria-label="Model"]')).toBeTruthy();
        setValue(d.querySelector('input[aria-label="Base URL"]') as HTMLInputElement, 'https://oip.example');
        setValue(d.querySelector('input[aria-label="Model"]') as HTMLInputElement, 'oip-model');
        await act(async () => { buttonIn(d, 'Create connection').click(); });
        await flush(8);
        create = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(create!.body).toMatchObject({
            name: 'Model API row',
            component_type: 'endpoint',
            adapter: 'oip',
            protocol: 'oip-v2',
            adapter_config: { model: 'oip-model' },
        });
        expect(create!.body).not.toHaveProperty('preset');

        // Custom adapter (including plugin-shipped endpoint adapters) + config JSON.
        await click(buttonIn(document.querySelector('[data-testid="card-component-c-custom"]') as HTMLElement, 'Create connection'));
        d = dialog();
        setValue(d.querySelector('select[aria-label="Component type"]') as HTMLSelectElement, 'custom');
        const adapterSelect = d.querySelector('select[aria-label="Adapter"]') as HTMLSelectElement;
        expect(adapterSelect).toBeTruthy();
        expect(Array.from(adapterSelect.options).map((o) => o.value)).toEqual(
            expect.arrayContaining(['openai', 'a2a', 'oip', 'rest', 'plugin-chat']),
        );
        setValue(adapterSelect, 'plugin-chat');
        setValue(d.querySelector('input[aria-label="Base URL"]') as HTMLInputElement, 'https://plugin.example/v1');
        setValue(d.querySelector('input[aria-label="Model"]') as HTMLInputElement, 'plugin-model');
        setValue(d.querySelector('textarea[aria-label="Adapter config (JSON)"]') as HTMLTextAreaElement, '{"path":"/v1"}');
        await act(async () => { buttonIn(d, 'Create connection').click(); });
        await flush(8);
        create = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(create!.body).toMatchObject({
            name: 'Custom row',
            component_type: 'endpoint',
            adapter: 'plugin-chat',
            protocol: 'openai-chat',
            url: 'https://plugin.example/v1',
            adapter_config: { path: '/v1', model: 'plugin-model' },
        });
        expect(create!.body).not.toHaveProperty('preset');
    });

    it('summarises and edits connected dataset, model URL and datashape components without endpoint fields', async () => {
        systemComponents.push(
            {
                pid: 'ds-upload',
                name: 'Orgs dataset',
                description: '',
                component_type: 'dataset',
                data: 'orgs.csv',
                file_size: 100,
                format: 'csv',
                source: 'upload',
                source_config: {},
            },
            {
                pid: 'm-url',
                name: 'Guard model',
                description: '',
                component_type: 'model',
                data: '',
                file_size: null,
                format: 'onnx',
                source: 'url',
                source_config: { url: 'https://models.example/guard.onnx' },
            },
            {
                pid: 'shape-1',
                name: 'Orgs shape',
                description: '',
                component_type: 'datashape',
                data: '',
                file_size: null,
                source_dataset_pid: 'ds-upload',
                json_value: { features: [] },
            },
        );
        links.push(
            { ...cardLink('c-ds', 'Organisation list', 'other_data'), engine_component_pid: 'ds-upload', missing: false },
            { ...cardLink('c-model', 'Guard model row', 'model'), engine_component_pid: 'm-url', missing: false },
            { ...cardLink('c-shape', 'Org shape', 'other'), engine_component_pid: 'shape-1', missing: false },
        );
        await renderPage();

        const row = (key: string) => document.querySelector(`[data-testid="card-component-${key}"]`) as HTMLElement;
        expect(row('c-ds').textContent).toContain('Dataset · csv · Uploaded');
        expect(row('c-model').textContent).toContain('Model · onnx · URL https://models.example/guard.onnx');
        expect(row('c-shape').textContent).toContain('DataShape · from Orgs dataset');

        // Edit uploaded dataset: no endpoint fields; replace file via PUT + relink.
        await click(buttonIn(row('c-ds'), 'Edit connection'));
        let d = dialog();
        expect(d.querySelector('select[aria-label="Adapter"]')).toBeNull();
        expect(d.querySelector('input[aria-label="Base URL"]')).toBeNull();
        expect(d.querySelector('input[aria-label="API key"]')).toBeNull();
        expect(d.querySelector('input[aria-label="Model"]')).toBeNull();
        expect((d.querySelector('select[aria-label="Source"]') as HTMLSelectElement).value).toBe('upload');
        const fileInput = d.querySelector('input[aria-label="File"]') as HTMLInputElement;
        await act(async () => {
            setFileInput(fileInput, new File(['a,b\n1,2'], 'orgs-v2.csv', { type: 'text/csv' }));
        });
        await act(async () => { buttonIn(d, 'Save changes').click(); });
        await flush(10);
        let patch = calls.filter((c) => c.method === 'PATCH' && c.url.endsWith('/components/ds-upload')).pop();
        expect(patch!.body).toEqual({ name: 'Orgs dataset', source: 'upload' });
        expect(calls.some((c) => c.method === 'PUT' && c.url.endsWith('/components/ds-upload/data'))).toBe(true);
        let relink = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/card-components/c-ds/link')).pop();
        expect(relink!.body).toEqual({ engine_component_pid: 'ds-upload' });

        // Edit URL model: URL source select + URL input; PATCH source_config/format.
        await click(buttonIn(row('c-model'), 'Edit connection'));
        d = dialog();
        expect(d.querySelector('select[aria-label="Adapter"]')).toBeNull();
        expect(d.querySelector('input[aria-label="Base URL"]')).toBeNull();
        expect((d.querySelector('select[aria-label="Source"]') as HTMLSelectElement).value).toBe('url');
        const urlInput = d.querySelector('input[aria-label="URL"]') as HTMLInputElement;
        expect(urlInput.value).toBe('https://models.example/guard.onnx');
        setValue(urlInput, 'https://models.example/guard-v2.onnx');
        await act(async () => { buttonIn(d, 'Save changes').click(); });
        await flush(8);
        patch = calls.filter((c) => c.method === 'PATCH' && c.url.endsWith('/components/m-url')).pop();
        expect(patch!.body).toEqual({
            name: 'Guard model',
            source: 'url',
            source_config: { url: 'https://models.example/guard-v2.onnx' },
            format: 'onnx',
        });
        expect(patch!.body).not.toHaveProperty('adapter');
        relink = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/card-components/c-model/link')).pop();
        expect(relink!.body).toEqual({ engine_component_pid: 'm-url' });

        // Edit datashape: source summary + rename only, then relink.
        await click(buttonIn(row('c-shape'), 'Edit connection'));
        d = dialog();
        expect(d.textContent).toContain('Orgs dataset');
        expect(d.querySelector('select[aria-label="Source dataset"]')).toBeNull();
        setValue(d.querySelector('input[aria-label="Name"]') as HTMLInputElement, 'Renamed shape');
        await act(async () => { buttonIn(d, 'Save changes').click(); });
        await flush(8);
        patch = calls.filter((c) => c.method === 'PATCH' && c.url.endsWith('/components/shape-1')).pop();
        expect(patch!.body).toEqual({ name: 'Renamed shape' });
        relink = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/card-components/c-shape/link')).pop();
        expect(relink!.body).toEqual({ engine_component_pid: 'shape-1' });
        expect(row('c-shape').textContent).toContain('Renamed shape');
    });
});
