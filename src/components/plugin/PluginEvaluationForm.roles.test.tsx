// @vitest-environment jsdom
// Role fit (ADR 0024): a slot's required roles filter the offered components;
// a component with both roles is offered for both; empty roles match any compatible.
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useEffect } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import PluginEvaluationForm from './PluginEvaluationForm';
import { ProjectProvider, useProject } from '../../context/ProjectContext';
import type { AIComponent, Plugin } from '../../models/models';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function ProjectUUIDSetter({ uuid }: { uuid: string }) {
    const { setProjectUUID } = useProject();
    useEffect(() => { setProjectUUID(uuid); }, [uuid, setProjectUUID]);
    return null;
}

const plugin: Plugin = {
    pid: 'plg-1', name: 'RolePlugin', config: {}, display_icon: 'extension',
    package_name: 'role-pkg', version: '0.1.0', display_name: 'Roles',
    plugin_pid: 'plg-1', enabled: true, status: 'ok',
};

const component = (pid: string, name: string, roles: string[]): AIComponent => ({
    pid, name, description: '', component_type: 'endpoint', data: '', file_size: null,
    protocol: 'openai-chat', adapter: 'openai', roles,
});

const components = [
    component('ep-assessed', 'Assessed Endpoint', ['assessed']),
    component('ep-tool', 'Tool Endpoint', ['tool']),
    component('ep-both', 'Both Endpoint', ['assessed', 'tool']),
    component('ep-judge', 'Judge Endpoint', ['judge']),
];

let definitions: Record<string, unknown>[] = [];
let container: HTMLElement;
let root: Root;

function mockFetch() {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/display_icon')) return { ok: true, json: async () => 'extension' } as Response;
        if (url.includes('/adapters')) {
            return { ok: true, json: async () => ({ packages: { 'aisc-plugin-interface': { '1': { adapters: [
                { id: 'openai', kind: 'endpoint', label: 'OpenAI', speaks: 'openai-chat', serves: ['openai-chat'] },
            ] } } } }) } as Response;
        }
        if (url.includes('/input_definitions')) return { ok: true, json: async () => definitions } as Response;
        if (url.includes('/configs')) return { ok: true, json: async () => [] } as Response;
        if (url.includes('/evaluation-inputs-template')) return { ok: true, json: async () => ({}) } as Response;
        if (url.includes('/components/') && url.includes('/models')) return { ok: true, json: async () => ({ models: [], error: null }) } as Response;
        if (url.endsWith('/endpoints')) return { ok: true, json: async () => [] } as Response;
        if (url.includes('/projects/')) return { ok: true, json: async () => ({ pid: 'proj-1', name: 'P', plugins: [plugin], components }) } as Response;
        throw new Error(`Unexpected fetch: ${url}`);
    });
}

beforeEach(() => {
    definitions = [{ name: 'target', label: 'Target', input_type: 'llm', required: true, accepts: ['openai-chat'], roles: ['assessed'] }];
    mockFetch();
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

async function renderForm(selections: { pid: string; name: string; input_type: string; value: Record<string, unknown> }[] = []) {
    await act(async () => {
        root.render(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <ProjectProvider>
                    <ProjectUUIDSetter uuid="proj-1" />
                    <PluginEvaluationForm
                        plugin={plugin} isConfigured isActive selections={selections}
                        onToggle={() => {}} onSelectionChange={vi.fn()}
                    />
                </ProjectProvider>
            </QueryClientProvider>,
        );
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 250)); });
}

function openSlotSelect() {
    const combo = document.body.querySelector<HTMLElement>('[role="combobox"]');
    if (!combo) throw new Error('slot combobox not found');
    combo.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
}

function optionTexts(): string[] {
    return Array.from(document.body.querySelectorAll<HTMLElement>('[role="option"]'))
        .map((el) => (el.textContent ?? '').trim());
}

it('offers only components carrying the required role and shows the hint + role chips', async () => {
    await renderForm();
    expect(document.body.textContent ?? '').toContain('Needs role: Assessed');
    await act(async () => { openSlotSelect(); });
    await act(async () => {});
    const names = optionTexts();
    expect(names.some((n) => n.startsWith('Assessed Endpoint'))).toBe(true);
    expect(names.some((n) => n.startsWith('Both Endpoint'))).toBe(true);
    expect(names.some((n) => n.startsWith('Tool Endpoint'))).toBe(false);
    expect(names.some((n) => n.includes('Assessed Endpoint') && n.includes('Assessed'))).toBe(true);
});

it('filters to tool-role components when the slot requires tool', async () => {
    definitions = [{ name: 'judge', label: 'Judge', input_type: 'llm', required: true, accepts: ['openai-chat'], roles: ['tool'] }];
    mockFetch();
    await renderForm();
    expect(document.body.textContent ?? '').toContain('Needs role: Tool');
    await act(async () => { openSlotSelect(); });
    await act(async () => {});
    const names = optionTexts();
    expect(names.some((n) => n.startsWith('Tool Endpoint'))).toBe(true);
    expect(names.some((n) => n.startsWith('Both Endpoint'))).toBe(true);
    // A helper role effectively carries `tool` for matching.
    expect(names.some((n) => n.startsWith('Judge Endpoint'))).toBe(true);
    expect(names.some((n) => n.startsWith('Assessed Endpoint'))).toBe(false);
});

it('requires the helper role itself: tool alone does not satisfy required judge', async () => {
    definitions = [{ name: 'judge', label: 'Judge', input_type: 'llm', required: true, accepts: ['openai-chat'], roles: ['judge'] }];
    mockFetch();
    await renderForm();
    await act(async () => { openSlotSelect(); });
    await act(async () => {});
    const names = optionTexts();
    expect(names.some((n) => n.startsWith('Judge Endpoint'))).toBe(true);
    expect(names.some((n) => n.startsWith('Both Endpoint'))).toBe(false);
    expect(names.some((n) => n.startsWith('Tool Endpoint'))).toBe(false);
    expect(names.some((n) => n.startsWith('Assessed Endpoint'))).toBe(false);
});

it('matches a component helper role for required tool + that helper role', async () => {
    definitions = [{ name: 'judge', label: 'Judge', input_type: 'llm', required: true, accepts: ['openai-chat'], roles: ['tool', 'judge'] }];
    mockFetch();
    await renderForm();
    await act(async () => { openSlotSelect(); });
    await act(async () => {});
    const names = optionTexts();
    expect(names.some((n) => n.startsWith('Judge Endpoint'))).toBe(true);
    expect(names.some((n) => n.startsWith('Both Endpoint'))).toBe(false);
    expect(names.some((n) => n.startsWith('Tool Endpoint'))).toBe(false);
});

it('offers every compatible component when the slot requires no roles', async () => {
    definitions = [{ name: 'any', label: 'Any', input_type: 'llm', required: true, accepts: ['openai-chat'], roles: [] }];
    mockFetch();
    await renderForm();
    expect(document.body.textContent ?? '').not.toContain('Needs role');
    await act(async () => { openSlotSelect(); });
    await act(async () => {});
    const names = optionTexts();
    for (const name of ['Assessed Endpoint', 'Tool Endpoint', 'Both Endpoint', 'Judge Endpoint']) {
        expect(names.some((n) => n.startsWith(name))).toBe(true);
    }
});

it('keeps the selected component name visible when it carries roles', async () => {
    await renderForm([{ pid: 'ep-both', name: 'target', input_type: 'llm', value: {} }]);
    const text = document.body.textContent ?? '';
    expect(text).toContain('Both Endpoint');
    expect(text).toContain('Needs role: Assessed');
});
