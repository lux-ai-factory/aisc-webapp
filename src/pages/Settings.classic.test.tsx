// @vitest-environment jsdom
// Classic Settings renders the one shared components view: role inventory,
// configurator actions, downloads and plugin compatibility in the app look.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';

import SettingsPage from './Settings';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../context/ProjectContext', () => ({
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

const chatPlugin = { pid: 'pl1', name: 'ChatExample', display_name: 'Chat', enabled: true };
const endpoint = (pid: string, name: string, roles: string[]) => ({
    pid, name, description: '', component_type: 'endpoint', data: '', file_size: null,
    url: `https://${pid}.example/v1`, protocol: 'openai-chat', adapter: 'openai',
    adapter_config: { model: 'm' }, has_secret: true, roles,
});
let components = [
    {
        pid: 'c-ds', name: 'Dataset A', description: '', component_type: 'dataset',
        data: 'ds.csv', file_size: 100, format: 'csv', source: 'upload', roles: ['assessed'],
    },
    endpoint('c-assessed-llm', 'Assessed LLM', ['assessed']),
    endpoint('c-tool', 'Tool LLM', ['tool']),
    endpoint('c-judge', 'Judge LLM', ['judge']),
];
let configs = [{
    pid: 'cfg1', category: 'variables', key: 'ai_assistant', name: 'AI assistant model',
    masked_value: '', json_value: { type: 'string', value: 'c-tool' },
    created_at: '2026-01-01', updated_at: '2026-01-01',
}];
const calls: { url: string; method: string; body: any }[] = [];

const adaptersCatalogue = {
    protocols: [{ id: 'openai-chat', label: 'OpenAI-compatible chat', face: true }],
    packages: {
        'aisc-plugin-interface': {
            '0.10.0': {
                source: 'builtin',
                adapters: [
                    { id: 'openai', label: 'OpenAI-compatible / LLM', kind: 'endpoint', roles: ['endpoint'], speaks: 'openai-chat', serves: ['openai-chat'], inputs: [] },
                    { id: 'csv', label: 'CSV', kind: 'data', roles: ['reader'], reads: ['csv'], produces: ['table', 'records'], inputs: [] },
                ],
            },
        },
    },
};

function json(body: unknown, status = 200) {
    return Promise.resolve({ ok: status < 300, status, json: async () => body });
}

function LocationProbe() {
    return <span data-testid="hash">{useLocation().hash}</span>;
}

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    calls.length = 0;
    components = [
        {
            pid: 'c-ds', name: 'Dataset A', description: '', component_type: 'dataset',
            data: 'ds.csv', file_size: 100, format: 'csv', source: 'upload', roles: ['assessed'],
        },
        endpoint('c-assessed-llm', 'Assessed LLM', ['assessed']),
        endpoint('c-tool', 'Tool LLM', ['tool']),
        endpoint('c-judge', 'Judge LLM', ['judge']),
    ];
    configs = [{
        pid: 'cfg1', category: 'variables', key: 'ai_assistant', name: 'AI assistant model',
        masked_value: '', json_value: { type: 'string', value: 'c-tool' },
        created_at: '2026-01-01', updated_at: '2026-01-01',
    }];
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        const method = init?.method ?? 'GET';
        const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : {};
        calls.push({ url, method, body });
        if (url.endsWith('/adapters')) return json(adaptersCatalogue);
        if (url.endsWith('/projects/p1/qualification')) return json([]);
        if (url.endsWith('/projects/p1/aisystem')) return json({ pid: 's1', name: 'System', description: '' });
        if (url.endsWith('/projects/p1')) return json({ pid: 'p1', name: 'demo', plugins: [chatPlugin], components });
        if (url.endsWith('/project/settings/p1') && method === 'GET') return json(configs);
        if (url.includes('/project/settings/p1/') && method === 'PATCH') {
            const row = configs.find((c) => c.pid === url.split('/project/settings/p1/')[1]);
            if (row && body.json_value) row.json_value = body.json_value;
            return json(row ?? { pid: 'cfg1', json_value: body.json_value });
        }
        if (url.endsWith('/plugins/pl1/input_definitions')) {
            return json([{ name: 'target', label: 'Target', input_type: 'llm', required: true, accepts: ['openai-chat'], roles: ['tool'] }]);
        }
        if (url.includes('/components/') && method === 'PATCH') {
            const pid = url.split('/components/')[1];
            const comp = components.find((c) => c.pid === pid);
            if (!comp) return json({ detail: 'no such component' }, 404);
            if (Array.isArray(body.roles)) comp.roles = body.roles;
            return json({ ...comp });
        }
        return json([]);
    }));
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

async function flush(times = 8) {
    for (let i = 0; i < times; i += 1) {
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    }
}

async function renderClassicSettings() {
    await act(async () => {
        root.render(
            <MemoryRouter initialEntries={['/projects/demo/settings#components']}>
                <LocationProbe />
                <SettingsPage presentation="app" />
            </MemoryRouter>,
        );
    });
    await flush();
}

describe('Classic Settings — shared components view', () => {
    it('offers role inventory, downloads, usable-by, system context and configurator actions while keeping its Assistant models tab', async () => {
        await renderClassicSettings();
        const tabs = Array.from(document.querySelectorAll('[role="tab"]')).map((t) => (t.textContent ?? '').trim());
        expect(tabs).toContain('Assistant models');
        expect(tabs).toContain('AI system');

        const text = document.body.textContent ?? '';
        expect(text).toContain('AI System');
        expect(text).toContain('id: s1');
        expect(text).toContain('Components drive what can be assessed in this project.');
        expect(text).toContain('All components');

        // Raw-role groups, including helper roles, are available in classic.
        expect(document.querySelector('[data-testid="component-role-group-assessed"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="component-role-group-tool"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="component-role-group-judge"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="component-role-row-assessed-c-ds"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="component-role-row-judge-c-judge"]')).toBeTruthy();

        // Classic features preserved in the shared rows.
        expect(document.querySelector('button[aria-label="Download Dataset A"]')).toBeTruthy();
        expect(document.body.textContent ?? '').toContain('Usable by');
        expect(document.body.textContent ?? '').toContain('Chat');

        // Current configurator badge + clear action on the tool row.
        const toolRow = document.querySelector('[data-testid="component-role-row-tool-c-tool"]') as HTMLElement;
        expect(toolRow.querySelector('[data-testid="configurator-badge-c-tool"]')).toBeTruthy();
        expect(Array.from(toolRow.querySelectorAll('button')).some((b) => (b.textContent ?? '').includes('Clear configurator'))).toBe(true);
    });

    it('promotes an assessed-only LLM via Use as configurator and sets ai_assistant', async () => {
        await renderClassicSettings();
        const button = document.querySelector('[data-testid="use-as-configurator-assessed-c-assessed-llm"]') as HTMLButtonElement;
        expect(button).toBeTruthy();
        await act(async () => { button.click(); });
        await flush(12);
        const rolePatch = calls.find((c) => c.method === 'PATCH' && c.url.endsWith('/components/c-assessed-llm'));
        expect(rolePatch?.body).toEqual({ roles: ['assessed', 'tool'] });
        const configPatch = calls.find((c) => c.method === 'PATCH' && c.url.includes('/project/settings/p1/cfg1'));
        expect(configPatch?.body).toEqual({ json_value: { type: 'string', value: 'c-assessed-llm' } });
        expect(document.querySelector('[data-testid="configurator-badge-c-assessed-llm"]')).toBeTruthy();
    });
});
