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
let calls: { url: string; method: string; body: Record<string, unknown> }[];
let seq: number;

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
            calls.push({ url, method, body });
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
            if (url.endsWith('/projects/p1/components') && method === 'POST') {
                const adapterId = String(body.adapter ?? 'openai');
                const created: Comp = {
                    pid: `comp-${++seq}`,
                    name: String(body.name ?? ''),
                    description: '',
                    component_type: String(body.component_type ?? 'endpoint'),
                    data: '',
                    file_size: null,
                    url: String(body.url ?? ''),
                    protocol: String(body.protocol ?? ''),
                    adapter: adapterId,
                    adapter_config: (body.adapter_config as Record<string, unknown>) ?? {},
                    preset: String(body.preset ?? ''),
                    has_secret: Boolean(body.secret),
                    secret_key: body.secret ? `component:${seq}:key` : '',
                    source: String(body.source ?? 'url'),
                    source_config: (body.source_config as Record<string, unknown>) ?? {},
                };
                if (body.scope === 'configurator' || body.scope === 'test_tool') {
                    endpoints = [...endpoints, created];
                } else {
                    systemComponents = [...systemComponents, created];
                }
                return ok(created);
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
});
