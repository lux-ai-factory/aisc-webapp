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

const _url = { key: 'url', label: 'URL', target: 'url', widget: 'url', required: true };
const _secret = { key: 'secret', label: 'API key', target: 'secret', widget: 'secret', secret: true };
const _model = { key: 'model', label: 'Model', target: 'config', widget: 'model' };
const adaptersCatalogue = {
    protocols: [
        { id: 'openai-chat', label: 'OpenAI-compatible chat', face: true },
        { id: 'agent', label: 'A2A agent', face: true },
        { id: 'oip-v2', label: 'Open Inference Protocol (KServe v2)', face: false },
        { id: 'rest', label: 'REST API', face: false },
    ],
    packages: {
        'aisc-plugin-interface': {
            '0.10.0': {
                source: 'builtin',
                adapters: [
                    { id: 'openai', label: 'OpenAI-compatible / LLM', kind: 'endpoint', roles: ['endpoint'], speaks: 'openai-chat', serves: ['openai-chat'], inputs: [_model] },
                    { id: 'rest', label: 'REST', kind: 'endpoint', roles: ['endpoint'], speaks: 'rest', serves: ['rest'], inputs: [_model] },
                    { id: 'a2a', label: 'Agent (A2A)', kind: 'endpoint', roles: ['endpoint'], speaks: 'agent', serves: ['openai-chat'], inputs: [_model] },
                    { id: 'oip', label: 'Model API (OIP)', kind: 'endpoint', roles: ['endpoint'], speaks: 'oip-v2', serves: ['openai-chat'], inputs: [_model] },
                    { id: 'plugin-chat', label: 'Plugin chat', kind: 'endpoint', roles: ['endpoint'], speaks: 'openai-chat', serves: ['openai-chat'], inputs: [_model] },
                    { id: 'csv', label: 'CSV', kind: 'data', roles: ['reader'], reads: ['csv'], produces: ['table', 'records'], inputs: [] },
                    { id: 'onnx', label: 'ONNX', kind: 'data', roles: ['reader'], reads: ['onnx'], produces: ['onnx-session'], inputs: [] },
                    { id: 'upload', label: 'Uploaded file', kind: 'source', roles: ['source'], yields: ['bytes'], inputs: [] },
                    { id: 'url', label: 'URL', kind: 'source', roles: ['source'], yields: ['bytes', 'address'], inputs: [_url, _secret] },
                ],
            },
        },
    },
};

class FakeXMLHttpRequest {
    upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
    status = 0;
    responseText = '';
    onload?: () => void;
    onerror?: () => void;
    method = '';
    url = '';
    open(method: string, url: string) {
        this.method = method;
        this.url = url;
    }
    setRequestHeader() {}
    send(body: FormData) {
        calls.push({ url: this.url, method: this.method, body: {}, rawBody: body });
        if (this.url.endsWith('/data')) {
            const componentPid = this.url.split('/components/')[1]?.replace('/data', '');
            const comp = components.find((c) => c.pid === componentPid);
            if (failUpload) {
                this.status = 500;
                this.responseText = JSON.stringify({ detail: 'upload exploded' });
                this.onload?.();
                return;
            }
            const file = body.get('file') as File | null;
            if (comp && file) {
                comp.data = file.name;
                comp.file_size = file.size;
                const dot = file.name.lastIndexOf('.');
                comp.format = dot >= 0 ? file.name.slice(dot + 1).toLowerCase() : '';
            }
            this.status = 200;
            this.responseText = JSON.stringify({
                file_name: file?.name ?? '',
                file_size: file?.size ?? 0,
            });
            this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 1 });
            this.onload?.();
        }
    }
}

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
    roles?: string[];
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
let components: Comp[];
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
let failRolesPatch: boolean;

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
        roles: ['assessed'],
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
            if (url.endsWith('/projects/p1') && method === 'GET') {
                // Return fresh objects so React state observes refreshed roles/mutations.
                return ok({
                    pid: 'p1', name: 'demo', plugins: [],
                    components: components.map((c) => ({
                        ...c,
                        roles: c.roles ? [...c.roles] : c.roles,
                    })),
                });
            }
            if (url.endsWith('/project/settings/p1') && method === 'GET') {
                return ok(configs.map((c) => ({ ...c, json_value: { ...c.json_value } })));
            }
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
                const comp = components.find((c) => c.pid === componentPid);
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
                const roles = Array.isArray(body.roles) ? (body.roles as string[]) : ['assessed'];
                const created: Comp = {
                    pid: `comp-${++seq}`,
                    name: String(body.name ?? ''),
                    description: '',
                    component_type: type,
                    roles,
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
                components = [...components, created];
                return ok(created);
            }
            if (url.includes('/components/') && url.endsWith('/data') && method === 'PUT') {
                const componentPid = url.split('/components/')[1].replace('/data', '');
                const comp = components.find((c) => c.pid === componentPid);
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
                if (body.roles !== undefined && failRolesPatch) {
                    return ok({ detail: 'roles exploded' }, 500);
                }
                const comp = components.find((c) => c.pid === componentPid);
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
                if (Array.isArray(body.roles)) comp.roles = body.roles as string[];
                if (body.secret) {
                    comp.has_secret = true;
                    comp.secret_key = comp.secret_key || `component:${comp.pid}:key`;
                }
                return ok({ ...comp });
            }
            if (url.includes('/components/') && method === 'DELETE') {
                const componentPid = url.split('/components/')[1];
                components = components.filter((c) => c.pid !== componentPid);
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
    failRolesPatch = false;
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
    components = [
        endpoint('comp-existing', 'Existing OpenAI connection', {
            url: 'https://api.openai.com/v1',
            adapter_config: { model: 'gpt-4o' },
        }),
        endpoint('ep-config', 'Configurator LLM', {
            url: 'https://config.example/v1',
            adapter_config: { model: 'cfg-model' },
            roles: ['tool'],
        }),
        endpoint('ep-tool', 'Judge tool LLM', {
            url: 'https://tool.example/v1',
            adapter_config: { model: 'tool-model' },
            roles: ['tool'],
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
    vi.stubGlobal('XMLHttpRequest', FakeXMLHttpRequest);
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

function dialog(title?: string): HTMLElement {
    const all = Array.from(document.querySelectorAll('[role="dialog"]')) as HTMLElement[];
    const el = title ? all.find((d) => (d.textContent ?? '').includes(title)) : all[all.length - 1];
    if (!el) throw new Error('dialog not found');
    return el;
}

function inputByLabel(label: string, scope: ParentNode = document): HTMLInputElement {
    const labels = Array.from(scope.querySelectorAll('label')).filter(
        (el) => (el.textContent ?? '').replace(/\*\s*$/, '').trim() === label,
    );
    for (const labelEl of labels) {
        const id = labelEl.getAttribute('for');
        const input = id ? document.getElementById(id) : null;
        if (input instanceof HTMLInputElement && input.type !== 'hidden') return input;
    }
    throw new Error(`input not found: ${label}`);
}

function setMuiInput(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
    const proto =
        input instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

function comboboxByLabel(label: string, scope: ParentNode = document): HTMLElement {
    const combos = Array.from(scope.querySelectorAll<HTMLElement>('[role="combobox"]')).filter((el) => {
        const root = el.closest('.MuiFormControl-root');
        return (root?.textContent ?? '').includes(label);
    });
    if (!combos[0]) throw new Error(`combobox not found: ${label}`);
    return combos[0];
}

async function openCombobox(label: string, scope: ParentNode = document) {
    const combo = comboboxByLabel(label, scope);
    await act(async () => {
        combo.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });
    await flush(3);
}

async function chooseOption(text: string) {
    const option = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]')).find(
        (el) => (el.textContent ?? '').trim() === text,
    );
    if (!option) throw new Error(`option not found: ${text}`);
    await act(async () => {
        option.click();
    });
    await flush(3);
}

async function clickChip(scope: ParentNode, text: string) {
    const chip = Array.from(scope.querySelectorAll<HTMLElement>('.MuiChip-root')).find(
        (el) => (el.textContent ?? '').trim() === text,
    );
    if (!chip) throw new Error(`chip not found: ${text}`);
    await act(async () => {
        chip.click();
    });
    await flush(3);
}

async function chooseFile(name: string, scope: ParentNode = document) {
    const input = scope.querySelector('input[type="file"]') as HTMLInputElement;
    if (!input) throw new Error('file input not found');
    const file = new File(['a,b\n1,2'], name, { type: 'text/csv' });
    await act(async () => {
        Object.defineProperty(input, 'files', { value: [file], configurable: true });
        input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush(2);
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

function cardRow(key: string): HTMLElement {
    return document.querySelector(`[data-testid="card-component-${key}"]`) as HTMLElement;
}

describe('GuidedComponentsPage', () => {
    it('renders assessed card rows and the role-grouped component inventory without old sections', async () => {
        await renderPage();
        const assessed = document.querySelector('[data-testid="guided-components-assessed"]') as HTMLElement;
        const c1 = assessed.querySelector('[data-testid="card-component-c1"]') as HTMLElement;
        const c2 = assessed.querySelector('[data-testid="card-component-c2"]') as HTMLElement;
        expect(c1.textContent).toContain('Gemma model');
        expect(c1.textContent).toContain('Assessed');
        expect(c1.textContent).toContain('Not connected');
        expect(buttonIn(c1, 'Create connection')).toBeTruthy();
        expect(buttonIn(c1, 'Use existing component')).toBeTruthy();
        expect(c2.textContent).toContain('OpenAI model');
        expect(c2.textContent).toContain('OpenAI-compatible / LLM');
        expect(c2.textContent).toContain('gpt-4o');
        expect(c2.textContent).toContain('key set');
        expect(buttonIn(c2, 'Edit connection')).toBeTruthy();
        expect(buttonIn(c2, 'Delete')).toBeTruthy();
        expect(document.querySelector('[data-testid="other-system-components"]')).toBeNull();
        expect(document.body.textContent ?? '').not.toContain('Other system components');

        // Old separate Configurator/Test tools sections and embedded advanced editor are gone.
        expect(document.querySelector('[data-testid="guided-components-configurator"]')).toBeNull();
        expect(document.querySelector('[data-testid="guided-components-test-tools"]')).toBeNull();
        expect(document.querySelector('[data-testid="guided-components-advanced"]')).toBeNull();
        expect(document.body.textContent ?? '').not.toContain('Add configurator LLM');
        expect(document.body.textContent ?? '').not.toContain('Add test tool LLM');
        expect(document.body.textContent ?? '').not.toContain('Advanced component editor');

        // Single unified Add component action in the header.
        const page = document.querySelector('[data-testid="guided-components-page"]') as HTMLElement;
        expect(buttonIn(page, 'Add component')).toBeTruthy();
        expect(buttonIn(page, 'Refresh')).toBeTruthy();

        // Always-visible grouped inventory uses project.components.
        const list = document.querySelector('[data-testid="guided-components-list"]') as HTMLElement;
        expect(list).toBeTruthy();
        expect(list.textContent).toContain('All components');
        const assessedGroup = document.querySelector('[data-testid="component-role-group-assessed"]') as HTMLElement;
        const toolGroup = document.querySelector('[data-testid="component-role-group-tool"]') as HTMLElement;
        expect(assessedGroup.querySelector('[data-testid="component-role-row-assessed-comp-existing"]')).toBeTruthy();
        expect(toolGroup.querySelector('[data-testid="component-role-row-tool-ep-config"]')).toBeTruthy();
        expect(toolGroup.querySelector('[data-testid="component-role-row-tool-ep-tool"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="configurator-badge-ep-config"]')).toBeTruthy();
    });

    it('creates, edits and deletes an assessed connection through the shared advanced form and links it', async () => {
        await renderPage();
        await click(buttonIn(cardRow('c1'), 'Create connection'));
        let d = dialog('Create connection · Gemma model');
        // Rich shared editor controls are present and the name is prefilled.
        expect(inputByLabel('Name', d).value).toBe('Gemma model');
        expect(d.textContent).toContain('Start from:');
        expect(d.textContent).toContain('LLM / chat endpoint');
        expect(d.textContent).toContain('Dataset');
        expect(d.textContent).toContain('Source');
        expect(d.textContent).toContain('Translator');
        expect(buttonIn(d, 'Test')).toBeTruthy();
        expect(buttonIn(d, 'Refresh models')).toBeTruthy();
        expect(comboboxByLabel('API key', d)).toBeTruthy();

        await act(async () => {
            setMuiInput(inputByLabel('Name', d), 'Gemma connection');
            setMuiInput(inputByLabel('URL', d), 'https://gemma.example/v1');
            setMuiInput(inputByLabel('Model', d), 'gemma-2');
            setMuiInput(d.querySelector('input[type="password"]') as HTMLInputElement, 'sk-live');
        });
        await act(async () => { buttonIn(d, 'Create connection').click(); });
        await flush(12);

        const createCall = calls.find((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components'));
        expect(createCall).toBeTruthy();
        expect(createCall!.body).toMatchObject({
            name: 'Gemma connection',
            roles: ['assessed'],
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
        expect(cardRow('c1').textContent).toContain('Gemma connection');
        expect(cardRow('c1').textContent).toContain('gemma-2');
        expect(cardRow('c1').textContent).toContain('key set');
        expect(
            document.querySelector(`[data-testid="component-role-row-assessed-${createdPid}"]`),
        ).toBeTruthy();

        // Edit through the shared edit form, then relink.
        await click(buttonIn(cardRow('c1'), 'Edit connection'));
        d = dialog('Edit connection · Gemma connection');
        expect(d.textContent ?? '').not.toContain('Start from:');
        await act(async () => {
            setMuiInput(inputByLabel('URL', d), 'https://gemma2.example/v1');
            setMuiInput(inputByLabel('Model', d), 'gemma-3');
        });
        await act(async () => { buttonIn(d, 'Save changes').click(); });
        await flush(12);
        const patchCall = calls.find((c) => c.method === 'PATCH' && c.url.includes(`/components/${createdPid}`));
        expect(patchCall).toBeTruthy();
        expect(patchCall!.body).toMatchObject({
            url: 'https://gemma2.example/v1',
            adapter_config: { model: 'gemma-3' },
        });
        expect(patchCall!.body).not.toHaveProperty('secret');
        const relink = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/card-components/c1/link')).pop();
        expect(relink!.body).toEqual({ engine_component_pid: createdPid });
        expect(cardRow('c1').textContent).toContain('gemma-3');

        // Delete connection.
        await click(buttonIn(cardRow('c1'), 'Delete'));
        const confirm = dialog('Delete component');
        await act(async () => { buttonIn(confirm, 'Delete').click(); });
        await flush(10);
        expect(calls.some((c) => c.method === 'DELETE' && c.url.includes(`/components/${createdPid}`))).toBe(true);
        expect(
            document.querySelector(`[data-testid="component-role-row-assessed-${createdPid}"]`),
        ).toBeNull();
        expect(cardRow('c1').textContent).toContain('Not connected');
        expect(buttonIn(cardRow('c1'), 'Create connection')).toBeTruthy();
    });

    it('links an existing unlinked component without creating one and shows empty state when none are available', async () => {
        await renderPage();
        // Only comp-existing exists and it is already linked to c2.
        await click(buttonIn(cardRow('c1'), 'Use existing component'));
        let d = dialog('Use existing component');
        expect(d.querySelector('[data-testid="link-existing-empty"]')).toBeTruthy();
        await click(buttonIn(d, 'Cancel'));

        // Refreshing the inventory picks up a newly created assessed component.
        components.push({
            pid: 'spare-ds',
            name: 'Spare dataset',
            description: '',
            component_type: 'dataset',
            roles: ['assessed'],
            data: 'spare.csv',
            file_size: 50,
            format: 'csv',
            source: 'upload',
            source_config: {},
        });
        await click(buttonIn(document.querySelector('[data-testid="guided-components-page"]')!, 'Refresh'));
        await flush(8);

        const postsBefore = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).length;
        await click(buttonIn(cardRow('c1'), 'Use existing component'));
        d = dialog('Use existing component');
        expect(d.querySelector('[data-testid="link-existing-spare-ds"]')).toBeTruthy();
        expect(d.querySelector('[data-testid="link-existing-comp-existing"]')).toBeNull();
        await act(async () => { buttonIn(d, 'Link').click(); });
        await flush(10);
        const linkCall = calls.find((c) => c.method === 'POST' && c.url.endsWith('/card-components/c1/link'));
        expect(linkCall).toBeTruthy();
        expect(linkCall!.body).toEqual({ engine_component_pid: 'spare-ds' });
        expect(calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).length).toBe(postsBefore);
        expect(cardRow('c1').textContent).toContain('Spare dataset');
        expect(cardRow('c1').textContent).toContain('Dataset · csv · Uploaded');
    });

    it('creates an uploaded dataset through the shared form, uploads before linking, and surfaces upload errors', async () => {
        links.push(cardLink('c-upload', 'Organisation list', 'other_data'));
        links.push(cardLink('c-upload-fail', 'Backup list', 'other_data'));
        await renderPage();

        await click(buttonIn(cardRow('c-upload'), 'Create connection'));
        let d = dialog('Create connection · Organisation list');
        expect(inputByLabel('Name', d).value).toBe('Organisation list');
        expect(d.textContent).toContain('Dataset');
        await chooseFile('orgs.csv', d);
        await act(async () => { buttonIn(d, 'Create connection').click(); });
        await flush(14);

        const postIdx = calls.findIndex((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components'));
        expect(postIdx).toBeGreaterThanOrEqual(0);
        expect(calls[postIdx].body).toMatchObject({
            name: 'Organisation list',
            component_type: 'dataset',
            source: 'upload',
            roles: ['assessed'],
        });
        const created = components[components.length - 1];
        const putIdx = calls.findIndex((c) => c.method === 'PUT' && c.url.endsWith(`/components/${created.pid}/data`));
        expect(putIdx).toBeGreaterThan(postIdx);
        const putBody = calls[putIdx].rawBody as FormData;
        expect(putBody instanceof FormData).toBe(true);
        expect((putBody.get('file') as File).name).toBe('orgs.csv');
        const linkIdx = calls.findIndex((c) => c.method === 'POST' && c.url.endsWith('/card-components/c-upload/link'));
        expect(linkIdx).toBeGreaterThan(putIdx);
        expect(calls[linkIdx].body).toEqual({ engine_component_pid: created.pid });
        expect(cardRow('c-upload').textContent).toContain('Dataset · csv · Uploaded');

        // Upload failure: component created, no link, error surfaced, row unlinked.
        failUpload = true;
        await click(buttonIn(cardRow('c-upload-fail'), 'Create connection'));
        d = dialog('Create connection · Backup list');
        await chooseFile('broken.csv', d);
        await act(async () => { buttonIn(d, 'Create connection').click(); });
        await flush(14);
        const alert = document.querySelector('.guided-components-error[role="alert"]');
        expect(alert?.textContent ?? '').toContain('file upload failed');
        expect(calls.some((c) => c.url.endsWith('/card-components/c-upload-fail/link'))).toBe(false);
        expect(cardRow('c-upload-fail').textContent).toContain('Not connected');
        expect(document.querySelector('[role="dialog"] input[aria-label="Name"]')).toBeNull();
    });

    it('creates dataset and model URL references through the generic source+reader form', async () => {
        links.push(cardLink('c-ds-url', 'Organisation list', 'other_data'));
        links.push(cardLink('c-model-url', 'Guard model', 'model'));
        await renderPage();

        await click(buttonIn(cardRow('c-ds-url'), 'Create connection'));
        let d = dialog('Create connection · Organisation list');
        await clickChip(d, 'Custom adapter…');
        await clickChip(d, 'Reader');
        await act(async () => {
            setMuiInput(inputByLabel('URL', d), 'https://example.test/orgs.csv');
        });
        await flush(3);
        expect(d.textContent ?? '').toContain('Format: csv');
        await act(async () => { buttonIn(d, 'Create connection').click(); });
        await flush(12);
        let create = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(create!.body).toMatchObject({
            name: 'Organisation list',
            component_type: 'dataset',
            source: 'url',
            source_config: { url: 'https://example.test/orgs.csv' },
            format: 'csv',
            roles: ['assessed'],
        });
        const dsCreated = components[components.length - 1];
        expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/card-components/c-ds-url/link') && (c.body as { engine_component_pid?: string }).engine_component_pid === dsCreated.pid)).toBe(true);
        expect(cardRow('c-ds-url').textContent).toContain('Dataset · csv · URL https://example.test/orgs.csv');

        await click(buttonIn(cardRow('c-model-url'), 'Create connection'));
        d = dialog('Create connection · Guard model');
        expect(inputByLabel('Name', d).value).toBe('Guard model');
        await clickChip(d, 'Custom adapter…');
        await clickChip(d, 'Reader');
        await act(async () => {
            setMuiInput(inputByLabel('URL', d), 'https://example.test/guard.onnx');
        });
        await flush(3);
        expect(d.textContent ?? '').toContain('Component type: model');
        await act(async () => { buttonIn(d, 'Create connection').click(); });
        await flush(12);
        create = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(create!.body).toMatchObject({
            name: 'Guard model',
            component_type: 'model',
            source: 'url',
            source_config: { url: 'https://example.test/guard.onnx' },
            format: 'onnx',
            roles: ['assessed'],
        });
        const modelCreated = components[components.length - 1];
        expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/card-components/c-model-url/link') && (c.body as { engine_component_pid?: string }).engine_component_pid === modelCreated.pid)).toBe(true);
        expect(cardRow('c-model-url').textContent).toContain('Model · onnx · URL https://example.test/guard.onnx');
    });

    it('derives and creates a datashape through the shared form and handles derive errors', async () => {
        components.push({
            pid: 'ds-existing',
            name: 'Org dataset',
            description: '',
            component_type: 'dataset',
            roles: ['assessed'],
            data: 'orgs.csv',
            file_size: 12,
            format: 'csv',
            source: 'upload',
            source_config: {},
        });
        links.push(cardLink('c-shape', 'Organisation shape', 'other'));
        links.push(cardLink('c-shape-fail', 'Broken shape', 'other'));
        await renderPage();

        await click(buttonIn(cardRow('c-shape'), 'Create connection'));
        let d = dialog('Create connection · Organisation shape');
        await clickChip(d, 'DataShape (from a dataset)');
        await openCombobox('Source dataset', d);
        await chooseOption('Org dataset');
        await flush(10);
        expect(calls.some((c) => c.url.includes('/derive-features') && c.url.includes('source_dataset_pid=ds-existing'))).toBe(true);
        expect(d.textContent ?? '').toContain('Extracted features (2)');
        await act(async () => { buttonIn(d, 'Create connection').click(); });
        await flush(12);
        const create = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(create!.body).toMatchObject({
            name: 'Organisation shape',
            component_type: 'datashape',
            source_dataset_pid: 'ds-existing',
            json_value: {
                features: [
                    { name: 'org_name', dtype: 'string' },
                    { name: 'country' },
                ],
            },
            roles: ['assessed'],
        });
        const created = components[components.length - 1];
        expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/card-components/c-shape/link') && (c.body as { engine_component_pid?: string }).engine_component_pid === created.pid)).toBe(true);
        expect(cardRow('c-shape').textContent).toContain('DataShape · from Org dataset');

        // Derive error is shown and blocks create.
        failDerive = true;
        await click(buttonIn(cardRow('c-shape-fail'), 'Create connection'));
        d = dialog('Create connection · Broken shape');
        await clickChip(d, 'DataShape (from a dataset)');
        await openCombobox('Source dataset', d);
        await chooseOption('Org dataset');
        await flush(10);
        expect(d.textContent ?? '').toContain('Could not derive the data shape from this dataset.');
        expect(buttonIn(d, 'Create connection')).toHaveProperty('disabled', true);
    });

    it('creates Agent, REST, Model API and Custom adapter components through the shared form', async () => {
        links.push(cardLink('c-agent', 'Agent row', 'other'));
        links.push(cardLink('c-rest', 'REST row', 'other'));
        links.push(cardLink('c-oip', 'Model API row', 'other'));
        links.push(cardLink('c-custom', 'Custom row', 'other'));
        await renderPage();

        // Agent (A2A)
        await click(buttonIn(cardRow('c-agent'), 'Create connection'));
        let d = dialog('Create connection · Agent row');
        await clickChip(d, 'Agent (A2A)');
        await act(async () => { setMuiInput(inputByLabel('URL', d), 'https://agent.example'); });
        await act(async () => { buttonIn(d, 'Create connection').click(); });
        await flush(12);
        let create = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(create!.body).toMatchObject({
            name: 'Agent row',
            component_type: 'endpoint',
            roles: ['assessed'],
            adapter: 'a2a',
            protocol: 'agent',
            preset: 'agent',
            url: 'https://agent.example',
        });

        // REST API
        await click(buttonIn(cardRow('c-rest'), 'Create connection'));
        d = dialog('Create connection · REST row');
        await clickChip(d, 'REST API');
        await act(async () => { setMuiInput(inputByLabel('URL', d), 'https://rest.example/api'); });
        await act(async () => { buttonIn(d, 'Create connection').click(); });
        await flush(12);
        create = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(create!.body).toMatchObject({
            name: 'REST row',
            component_type: 'endpoint',
            adapter: 'rest',
            protocol: 'rest',
            url: 'https://rest.example/api',
        });
        expect(create!.body).not.toHaveProperty('preset');

        // Model API (OIP) — current backend has no model-api preset.
        await click(buttonIn(cardRow('c-oip'), 'Create connection'));
        d = dialog('Create connection · Model API row');
        await clickChip(d, 'Model API (OIP)');
        await act(async () => {
            setMuiInput(inputByLabel('URL', d), 'https://oip.example');
            setMuiInput(inputByLabel('Model', d), 'oip-model');
        });
        await act(async () => { buttonIn(d, 'Create connection').click(); });
        await flush(12);
        create = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(create!.body).toMatchObject({
            name: 'Model API row',
            component_type: 'endpoint',
            adapter: 'oip',
            protocol: 'oip-v2',
            adapter_config: { model: 'oip-model' },
        });
        expect(create!.body).not.toHaveProperty('preset');

        // Custom adapter (including plugin-shipped endpoint adapters).
        await click(buttonIn(cardRow('c-custom'), 'Create connection'));
        d = dialog('Create connection · Custom row');
        await clickChip(d, 'Custom adapter…');
        await openCombobox('Adapter', d);
        const options = Array.from(document.querySelectorAll('[role="option"]')).map((el) => (el.textContent ?? '').trim());
        expect(options).toEqual(expect.arrayContaining([
            'OpenAI-compatible / LLM (openai)',
            'Plugin chat (plugin-chat)',
        ]));
        await chooseOption('Plugin chat (plugin-chat)');
        await act(async () => {
            setMuiInput(inputByLabel('URL', d), 'https://plugin.example/v1');
            setMuiInput(inputByLabel('Model', d), 'plugin-model');
        });
        await act(async () => { buttonIn(d, 'Create connection').click(); });
        await flush(12);
        create = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(create!.body).toMatchObject({
            name: 'Custom row',
            component_type: 'endpoint',
            adapter: 'plugin-chat',
            protocol: 'openai-chat',
            url: 'https://plugin.example/v1',
            adapter_config: { model: 'plugin-model' },
        });
        expect(create!.body).not.toHaveProperty('preset');
    });

    it('summarises and edits connected dataset, model URL and datashape components with the shared edit form', async () => {
        components.push(
            {
                pid: 'ds-upload',
                name: 'Orgs dataset',
                description: '',
                component_type: 'dataset',
                roles: ['assessed'],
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
                roles: ['assessed'],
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
                roles: ['assessed'],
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

        expect(cardRow('c-ds').textContent).toContain('Dataset · csv · Uploaded');
        expect(cardRow('c-model').textContent).toContain('Model · onnx · URL https://models.example/guard.onnx');
        expect(cardRow('c-shape').textContent).toContain('DataShape · from Orgs dataset');

        // Edit uploaded dataset: shared form with no endpoint fields; replace file via PUT + relink.
        await click(buttonIn(cardRow('c-ds'), 'Edit connection'));
        let d = dialog('Edit connection · Orgs dataset');
        expect(d.querySelector('input[type="password"]')).toBeNull();
        expect(d.textContent ?? '').not.toContain('Translator');
        await chooseFile('orgs-v2.csv', d);
        await act(async () => { buttonIn(d, 'Save changes').click(); });
        await flush(14);
        let patch = calls.filter((c) => c.method === 'PATCH' && c.url.endsWith('/components/ds-upload')).pop();
        expect(patch!.body).toMatchObject({ name: 'Orgs dataset', source: 'upload' });
        expect(calls.some((c) => c.method === 'PUT' && c.url.endsWith('/components/ds-upload/data'))).toBe(true);
        let relink = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/card-components/c-ds/link')).pop();
        expect(relink!.body).toEqual({ engine_component_pid: 'ds-upload' });

        // Edit URL model: URL source input; PATCH source_config/format.
        await click(buttonIn(cardRow('c-model'), 'Edit connection'));
        d = dialog('Edit connection · Guard model');
        expect(d.textContent ?? '').not.toContain('Translator');
        expect(() => comboboxByLabel('Adapter', d)).toThrow();
        const urlInput = inputByLabel('URL', d);
        expect(urlInput.value).toBe('https://models.example/guard.onnx');
        await act(async () => { setMuiInput(urlInput, 'https://models.example/guard-v2.onnx'); });
        await act(async () => { buttonIn(d, 'Save changes').click(); });
        await flush(12);
        patch = calls.filter((c) => c.method === 'PATCH' && c.url.endsWith('/components/m-url')).pop();
        expect(patch!.body).toMatchObject({
            name: 'Guard model',
            source: 'url',
            source_config: { url: 'https://models.example/guard-v2.onnx' },
            format: 'onnx',
        });
        expect(patch!.body).not.toHaveProperty('adapter');
        relink = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/card-components/c-model/link')).pop();
        expect(relink!.body).toEqual({ engine_component_pid: 'm-url' });

        // Edit datashape: rename through shared edit form then relink.
        await click(buttonIn(cardRow('c-shape'), 'Edit connection'));
        d = dialog('Edit connection · Orgs shape');
        expect(d.textContent ?? '').toContain('Source dataset');
        await act(async () => {
            setMuiInput(inputByLabel('Name', d), 'Renamed shape');
        });
        await act(async () => { buttonIn(d, 'Save changes').click(); });
        await flush(12);
        patch = calls.filter((c) => c.method === 'PATCH' && c.url.endsWith('/components/shape-1')).pop();
        expect(patch!.body).toMatchObject({ name: 'Renamed shape', source_dataset_pid: 'ds-upload' });
        relink = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/card-components/c-shape/link')).pop();
        expect(relink!.body).toEqual({ engine_component_pid: 'shape-1' });
        expect(cardRow('c-shape').textContent).toContain('Renamed shape');
    });

    it('groups all components by raw role, including multi-role, custom and unassigned', async () => {
        components.push(
            endpoint('ep-judge', 'Judge helper', { roles: ['judge'] }),
            endpoint('ep-attacker', 'Attacker helper', { roles: ['attacker'] }),
            endpoint('ep-grader', 'Grader helper', { roles: ['grader'] }),
            endpoint('ep-embed', 'Embedder helper', { roles: ['embedder'] }),
            endpoint('ep-gen', 'Generator helper', { roles: ['generator'] }),
            endpoint('ep-multi', 'Multi helper', { roles: ['assessed', 'attacker'] }),
            endpoint('ep-custom', 'Custom helper', { roles: ['zeta', 'reviewer'] }),
            {
                pid: 'c-none', name: 'No roles dataset', description: '',
                component_type: 'dataset', data: 'x.csv', file_size: 1, roles: [],
            },
        );
        await renderPage();

        const groupIds = Array.from(document.querySelectorAll('[data-testid^="component-role-group-"]'))
            .map((el) => el.getAttribute('data-testid'));
        expect(groupIds).toEqual([
            'component-role-group-assessed',
            'component-role-group-tool',
            'component-role-group-judge',
            'component-role-group-attacker',
            'component-role-group-grader',
            'component-role-group-embedder',
            'component-role-group-generator',
            'component-role-group-reviewer',
            'component-role-group-zeta',
            'component-role-group-none',
        ]);

        // A multi-role component appears under every raw role it carries.
        expect(document.querySelector('[data-testid="component-role-row-assessed-ep-multi"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="component-role-row-attacker-ep-multi"]')).toBeTruthy();
        // Helper roles are grouped raw: judge-only appears under judge, not tool.
        const judgeRow = document.querySelector('[data-testid="component-role-row-judge-ep-judge"]') as HTMLElement;
        expect(judgeRow).toBeTruthy();
        expect(judgeRow.querySelector('[data-testid="component-role-judge"]')).toBeTruthy();
        expect(judgeRow.querySelector('[data-testid="component-role-tool"]')).toBeNull();
        expect(document.querySelector('[data-testid="component-role-row-tool-ep-judge"]')).toBeNull();
        // Unassigned components are grouped separately.
        expect(document.querySelector('[data-testid="component-role-row-none-c-none"]')).toBeTruthy();
        // Custom groups are alphabetical and labelled by slug.
        const reviewerGroup = document.querySelector('[data-testid="component-role-group-reviewer"]') as HTMLElement;
        expect(reviewerGroup.textContent).toContain('reviewer');
    });

    it('shows the all-components empty state only when there are no components', async () => {
        components = [];
        await renderPage();
        expect(document.querySelector('[data-testid="all-components-empty"]')).toBeTruthy();
        expect(document.querySelector('[data-testid^="component-role-group-"]')).toBeNull();
    });

    it('adds a component through the bigger Add component modal, then edits roles and deletes from the list', async () => {
        await renderPage();
        const page = document.querySelector('[data-testid="guided-components-page"]') as HTMLElement;
        await click(buttonIn(page, 'Add component'));
        let d = dialog('Add component');
        // Bigger modal (lg width + tall paper) with the full shortcut list.
        expect(d.className).toContain('MuiDialog-paperWidthLg');
        expect(d.className).toContain('MuiDialog-paperFullWidth');
        expect(d.querySelector('[data-testid="role-toggle-assessed"]')?.getAttribute('aria-pressed')).toBe('true');
        for (const role of ['judge', 'attacker', 'grader', 'embedder', 'generator']) {
            expect(d.querySelector(`[data-testid="role-toggle-${role}"]`)).toBeTruthy();
        }
        expect(d.textContent ?? '').toContain('OpenAI-compatible LLM endpoint');

        await clickChip(d, 'LLM / chat endpoint');
        await act(async () => {
            setMuiInput(inputByLabel('Name', d), 'New Judge LLM');
            setMuiInput(inputByLabel('URL', d), 'https://newjudge.example/v1');
            setMuiInput(inputByLabel('Model', d), 'judge-model');
        });
        // Replace the default assessed role with the helper `judge` role.
        await act(async () => { (d.querySelector('[data-testid="role-toggle-assessed"]') as HTMLElement).click(); });
        await act(async () => { (d.querySelector('[data-testid="role-toggle-judge"]') as HTMLElement).click(); });
        await act(async () => { buttonIn(d, 'Add component').click(); });
        await flush(14);

        const createCall = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components')).pop();
        expect(createCall!.body).toMatchObject({
            name: 'New Judge LLM',
            roles: ['judge'],
            component_type: 'endpoint',
            adapter: 'openai',
            protocol: 'openai-chat',
            url: 'https://newjudge.example/v1',
            adapter_config: { model: 'judge-model' },
        });
        const createdPid = `comp-${seq}`;
        expect(document.querySelector(`[data-testid="component-role-row-judge-${createdPid}"]`)).toBeTruthy();
        expect(document.querySelector(`[data-testid="component-role-row-assessed-${createdPid}"]`)).toBeNull();

        // Edit from the list: roles are prefilled, PATCH replaces roles, list regroups.
        const judgeRow = document.querySelector(`[data-testid="component-role-row-judge-${createdPid}"]`) as HTMLElement;
        await click(buttonIn(judgeRow, 'Edit'));
        d = dialog('Edit component · New Judge LLM');
        expect(d.className).toContain('MuiDialog-paperWidthLg');
        expect((d.querySelector('[data-testid="role-toggle-judge"]') as HTMLElement).getAttribute('aria-pressed')).toBe('true');
        await act(async () => { (d.querySelector('[data-testid="role-toggle-judge"]') as HTMLElement).click(); });
        await act(async () => { (d.querySelector('[data-testid="role-toggle-attacker"]') as HTMLElement).click(); });
        await act(async () => { buttonIn(d, 'Save changes').click(); });
        await flush(14);
        const patch = calls.filter((c) => c.method === 'PATCH' && c.url.endsWith(`/components/${createdPid}`)).pop();
        expect(patch!.body).toMatchObject({ roles: ['attacker'] });
        expect(document.querySelector(`[data-testid="component-role-row-attacker-${createdPid}"]`)).toBeTruthy();
        expect(document.querySelector(`[data-testid="component-role-row-judge-${createdPid}"]`)).toBeNull();

        // Delete from the list.
        const attackerRow = document.querySelector(`[data-testid="component-role-row-attacker-${createdPid}"]`) as HTMLElement;
        await click(buttonIn(attackerRow, 'Delete'));
        const confirm = dialog('Delete component');
        await act(async () => { buttonIn(confirm, 'Delete').click(); });
        await flush(12);
        expect(calls.some((c) => c.method === 'DELETE' && c.url.includes(`/components/${createdPid}`))).toBe(true);
        expect(document.querySelector(`[data-testid="component-role-row-attacker-${createdPid}"]`)).toBeNull();
    });

    it('uses an assessed-only LLM as configurator by adding tool while preserving assessed', async () => {
        configs = [];
        await renderPage();
        const button = document.querySelector('[data-testid="use-as-configurator-assessed-comp-existing"]') as HTMLButtonElement;
        expect(button).toBeTruthy();
        await click(button);
        await flush(12);
        const rolePatch = calls.find((c) => c.method === 'PATCH' && c.url.endsWith('/components/comp-existing'));
        expect(rolePatch!.body).toEqual({ roles: ['assessed', 'tool'] });
        expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/projects/p1/components'))).toBe(false);
        const configCreate = calls.find((c) => c.method === 'POST' && c.url.endsWith('/project/settings/p1'));
        expect(configCreate).toBeTruthy();
        expect(configCreate!.body).toMatchObject({
            category: 'variables', key: 'ai_assistant',
            json_value: { type: 'string', value: 'comp-existing' },
        });
        // Now both roles are grouped and both rows show the Configurator badge + clear action.
        expect(components.find((c) => c.pid === 'comp-existing')!.roles).toEqual(['assessed', 'tool']);
        const assessedRow = document.querySelector('[data-testid="component-role-row-assessed-comp-existing"]') as HTMLElement;
        const toolRow = document.querySelector('[data-testid="component-role-row-tool-comp-existing"]') as HTMLElement;
        expect(assessedRow.querySelector('[data-testid="configurator-badge-comp-existing"]')).toBeTruthy();
        expect(toolRow.querySelector('[data-testid="configurator-badge-comp-existing"]')).toBeTruthy();
        expect(buttonIn(assessedRow, 'Clear configurator')).toBeTruthy();

        await click(buttonIn(assessedRow, 'Clear configurator'));
        await flush(10);
        const cleared = calls.filter((c) => c.method === 'PATCH' && c.url.includes('/project/settings/p1/')).pop();
        expect(cleared!.body).toEqual({ json_value: { type: 'string', value: '' } });
        expect(document.querySelector('[data-testid="configurator-badge-comp-existing"]')).toBeNull();
        expect(buttonIn(document.querySelector('[data-testid="component-role-row-assessed-comp-existing"]')!, 'Use as configurator')).toBeTruthy();
    });

    it('uses a helper-role LLM as configurator without adding tool to its stored roles', async () => {
        configs = [];
        components.push(endpoint('ep-judge', 'Judge helper', { roles: ['judge'] }));
        await renderPage();
        const button = document.querySelector('[data-testid="use-as-configurator-judge-ep-judge"]') as HTMLButtonElement;
        expect(button).toBeTruthy();
        await click(button);
        await flush(12);
        expect(calls.some((c) => c.method === 'PATCH' && c.url.endsWith('/components/ep-judge'))).toBe(false);
        const configCreate = calls.find((c) => c.method === 'POST' && c.url.endsWith('/project/settings/p1'));
        expect(configCreate!.body).toMatchObject({
            key: 'ai_assistant', json_value: { type: 'string', value: 'ep-judge' },
        });
        expect(components.find((c) => c.pid === 'ep-judge')!.roles).toEqual(['judge']);
        const judgeRow = document.querySelector('[data-testid="component-role-row-judge-ep-judge"]') as HTMLElement;
        expect(judgeRow.querySelector('[data-testid="configurator-badge-ep-judge"]')).toBeTruthy();
        expect(buttonIn(judgeRow, 'Clear configurator')).toBeTruthy();

        // Deleting the current configurator from the list clears ai_assistant.
        await click(buttonIn(judgeRow, 'Delete'));
        const confirm = dialog('Delete component');
        await act(async () => { buttonIn(confirm, 'Delete').click(); });
        await flush(12);
        expect(calls.some((c) => c.method === 'DELETE' && c.url.includes('/components/ep-judge'))).toBe(true);
        const cleared = calls.filter((c) => c.method === 'PATCH' && c.url.includes('/project/settings/p1/')).pop();
        expect(cleared!.body).toEqual({ json_value: { type: 'string', value: '' } });
        expect(components.some((c) => c.pid === 'ep-judge')).toBe(false);
    });

    it('does not set configurator when the role PATCH fails', async () => {
        configs = [];
        failRolesPatch = true;
        await renderPage();
        const button = document.querySelector('[data-testid="use-as-configurator-assessed-comp-existing"]') as HTMLButtonElement;
        await click(button);
        await flush(10);
        const alert = document.querySelector('.guided-components-error[role="alert"]');
        expect(alert?.textContent ?? '').toContain('roles exploded');
        expect(calls.some((c) => c.url.includes('/project/settings/p1') && c.method !== 'GET')).toBe(false);
        expect(document.querySelector('[data-testid="configurator-badge-comp-existing"]')).toBeNull();
    });
});
