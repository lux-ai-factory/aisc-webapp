// @vitest-environment jsdom
import { it, expect, vi, beforeEach } from 'vitest';
import { useEffect } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import PluginEvaluationForm from './PluginEvaluationForm';
import { ProjectProvider, useProject } from '../../context/ProjectContext';
import { AIComponent, Plugin, PluginInputValue } from '../../models/models';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

function ProjectUUIDSetter({ uuid }: { uuid: string }) {
    const { setProjectUUID } = useProject();
    useEffect(() => { setProjectUUID(uuid); }, [uuid, setProjectUUID]);
    return null;
}

const qc = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

const plugin: Plugin = {
    pid: 'plg-1',
    name: 'LLMPlugin',
    config: {},
    display_icon: 'extension',
    package_name: 'llm-pkg',
    version: '0.1.0',
    display_name: 'LLM',
    plugin_pid: 'plg-1',
    enabled: true,
    status: 'ok',
};

const endpoint = (overrides: Partial<AIComponent>): AIComponent => ({
    pid: 'ep',
    name: 'Endpoint',
    description: '',
    component_type: 'endpoint',
    data: '',
    file_size: null,
    ...overrides,
});

// A bespoke `website` target whose adapter converts to the plugin's face; an
// OpenAI target; a target whose adapter is not installed; and one that leaves
// protocol/adapter open so any endpoint adapter may serve it.
const components: AIComponent[] = [
    endpoint({ pid: 'ep-website', name: 'Website Endpoint', protocol: 'website', adapter: 'website-chat' }),
    endpoint({ pid: 'ep-openai', name: 'OpenAI Endpoint', protocol: 'openai-chat', adapter: 'openai' }),
    endpoint({ pid: 'ep-nofit', name: 'No Fit Endpoint', protocol: 'website', adapter: 'other' }),
    endpoint({ pid: 'ep-any', name: 'Any Endpoint', protocol: '', adapter: '' }),
];

function mockFetch() {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/display_icon')) {
            return { ok: true, json: async () => 'extension' } as Response;
        }
        if (url.includes('/adapters')) {
            return {
                ok: true,
                json: async () => ({
                    packages: {
                        'aisc-plugin-interface': {
                            '1': {
                                adapters: [
                                    { id: 'openai', kind: 'endpoint', label: 'OpenAI', speaks: 'openai-chat', serves: ['openai-chat'] },
                                    { id: 'csv', kind: 'data', label: 'CSV', reads: ['csv'], produces: ['records'] },
                                ],
                            },
                        },
                        'bespoke-pkg': {
                            '0.2.0': {
                                adapters: [
                                    { id: 'website-chat', kind: 'endpoint', label: 'Website chat', speaks: 'website', serves: ['openai-chat'] },
                                ],
                            },
                        },
                    },
                }),
            } as Response;
        }
        if (url.includes('/input_definitions')) {
            return {
                ok: true,
                json: async () => [
                    { name: 'target', label: 'Target', input_type: 'llm', required: true, accepts: ['openai-chat'] },
                ],
            } as Response;
        }
        if (url.includes('/configs')) {
            return { ok: true, json: async () => [] } as Response;
        }
        if (url.includes('/evaluation-inputs-template')) {
            return { ok: true, json: async () => ({}) } as Response;
        }
        if (url.includes('/components/') && url.includes('/models')) {
            return { ok: true, json: async () => ({ models: [], error: null }) } as Response;
        }
        if (url.endsWith('/endpoints')) {
            return { ok: true, json: async () => [] } as Response;
        }
        if (url.includes('/projects/')) {
            return {
                ok: true,
                json: async () => ({ pid: 'proj-1', name: 'P', plugins: [plugin], components }),
            } as Response;
        }
        throw new Error(`Unexpected fetch: ${url}`);
    });
}

beforeEach(() => {
    mockFetch();
});

async function renderForm(onSelectionChange = vi.fn()) {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
        root.render(
            <QueryClientProvider client={qc()}>
                <ProjectProvider>
                    <ProjectUUIDSetter uuid="proj-1" />
                    <PluginEvaluationForm
                        plugin={plugin}
                        isConfigured
                        isActive
                        selections={[]}
                        onToggle={() => {}}
                        onSelectionChange={onSelectionChange}
                    />
                </ProjectProvider>
            </QueryClientProvider>,
        );
    });
    await act(async () => { await new Promise(r => setTimeout(r, 300)); });
    return { container, root };
}

function openSlotSelect() {
    const combo = document.body.querySelector<HTMLElement>('[role="combobox"]');
    if (!combo) throw new Error('slot combobox not found');
    combo.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
}

// A custom-adapter endpoint whose component carries a persisted default model.
const defaultedComponents: AIComponent[] = [
    endpoint({
        pid: 'ep-website', name: 'Website Endpoint', protocol: 'website', adapter: 'website-chat',
        adapter_config: { model: 'deepseek-v4-flash-vllm' },
    }),
];

function mockFetchForDefault(modelResponse: unknown, statusResponse?: unknown) {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/display_icon')) return { ok: true, json: async () => 'extension' } as Response;
        if (url.includes('/adapters')) {
            return { ok: true, json: async () => ({ packages: { 'bespoke-pkg': { '0.2.0': { adapters: [
                { id: 'website-chat', kind: 'endpoint', label: 'Website chat', speaks: 'website', serves: ['openai-chat'] },
            ] } } } }) } as Response;
        }
        if (url.includes('/input_definitions')) {
            return { ok: true, json: async () => [
                { name: 'target', label: 'Target', input_type: 'llm', required: true, accepts: ['openai-chat'] },
            ] } as Response;
        }
        if (url.includes('/configs')) return { ok: true, json: async () => [] } as Response;
        if (url.includes('/evaluation-inputs-template')) return { ok: true, json: async () => ({}) } as Response;
        if (url.includes('/models/status')) return { ok: true, json: async () => statusResponse } as Response;
        if (url.includes('/components/') && url.includes('/models')) return { ok: true, json: async () => modelResponse } as Response;
        if (url.endsWith('/endpoints')) {
            return { ok: true, json: async () => [] } as Response;
        }
        if (url.includes('/projects/')) {
            return { ok: true, json: async () => ({ pid: 'proj-1', name: 'P', plugins: [plugin], components: defaultedComponents }) } as Response;
        }
        throw new Error(`Unexpected fetch: ${url}`);
    });
}

async function renderDefaultedForm(onSelectionChange: (item: PluginInputValue | null, inputName: string) => void) {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
        root.render(
            <QueryClientProvider client={qc()}>
                <ProjectProvider>
                    <ProjectUUIDSetter uuid="proj-1" />
                    <PluginEvaluationForm
                        plugin={plugin}
                        isConfigured
                        isActive
                        selections={[{ name: 'target', pid: 'ep-website', input_type: 'llm', value: {} }]}
                        onToggle={() => {}}
                        onSelectionChange={onSelectionChange}
                    />
                </ProjectProvider>
            </QueryClientProvider>,
        );
    });
    await act(async () => { await new Promise(r => setTimeout(r, 300)); });
    return { container, root };
}

function seededModel(onSelectionChange: ReturnType<typeof vi.fn>): string | undefined {
    const seeded = onSelectionChange.mock.calls
        .map((call) => call[0] as { value?: { model?: string } } | null)
        .find((item) => item?.value?.model);
    return seeded?.value?.model;
}

it('preselects a custom adapter default model on first load', async () => {
    mockFetchForDefault({ status: 'ready', models: ['a', 'b'], error: null, job_id: null });
    const onSelectionChange = vi.fn();
    const { root, container } = await renderDefaultedForm(onSelectionChange as unknown as (item: PluginInputValue | null, inputName: string) => void);
    expect(seededModel(onSelectionChange)).toBe('deepseek-v4-flash-vllm');
    act(() => root.unmount());
    container.remove();
});

it('preselects the default model after a warming listing resolves', async () => {
    mockFetchForDefault(
        { status: 'warming', models: [], error: null, job_id: 'j1' },
        { status: 'ready', models: ['a'], error: null, job_id: 'j1' },
    );
    const onSelectionChange = vi.fn();
    const { root, container } = await renderDefaultedForm(onSelectionChange as unknown as (item: PluginInputValue | null, inputName: string) => void);
    expect(seededModel(onSelectionChange)).toBe('deepseek-v4-flash-vllm');
    act(() => root.unmount());
    container.remove();
});

// The face declares the slot's run-time options (ADR 0010): an `llm` slot (the
// openai-chat face) renders a Model control for the bound endpoint.
function modelControlCount(): number {
    return Array.from(document.body.querySelectorAll('label'))
        .map(el => (el.textContent ?? '').trim())
        .filter(l => l === 'Model').length;
}

it('renders the openai-chat face model option for an llm slot from the face catalogue', async () => {
    mockFetchForDefault({ status: 'ready', models: ['a'], error: null, job_id: null });
    // Serve the face catalogue: the openai-chat face declares `model`.
    const baseFetch = globalThis.fetch as ReturnType<typeof vi.fn>;
    const original = baseFetch.getMockImplementation()! as (input: RequestInfo | URL) => Promise<Response>;
    baseFetch.mockImplementation(async (input: RequestInfo | URL) => {
        if (String(input).includes('/faces')) {
            return { ok: true, json: async () => ({ faces: [
                { id: 'openai-chat', parameters: [{ key: 'model', label: 'Model', widget: 'model' }] },
            ] }) } as Response;
        }
        return original(input);
    });

    const onSelectionChange = vi.fn();
    const { root, container } = await renderDefaultedForm(onSelectionChange as unknown as (item: PluginInputValue | null, inputName: string) => void);
    expect(modelControlCount()).toBe(1);
    act(() => root.unmount());
    container.remove();
});

it('still renders the model option for an llm slot when the face catalogue is unavailable', async () => {
    // The fallback keeps the model select from silently disappearing if GET /faces
    // fails (an older backend, a transient error).
    mockFetchForDefault({ status: 'ready', models: ['a'], error: null, job_id: null });
    const onSelectionChange = vi.fn();
    const { root, container } = await renderDefaultedForm(onSelectionChange as unknown as (item: PluginInputValue | null, inputName: string) => void);
    expect(modelControlCount()).toBe(1);
    act(() => root.unmount());
    container.remove();
});

function optionNames(): string[] {
    return Array.from(document.body.querySelectorAll<HTMLElement>('[role="option"]'))
        .map(el => (el.textContent ?? '').trim());
}

it('offers a bespoke-protocol endpoint whose adapter serves openai-chat to an LLM slot', async () => {
    const { root, container } = await renderForm();

    await act(async () => { openSlotSelect(); });
    await act(async () => {});
    const names = optionNames();

    // The website-chat endpoint is offered by the compatibility rule, not by
    // its raw protocol; so are the openai endpoint and the open one.
    expect(names).toContain('Website Endpoint');
    expect(names).toContain('OpenAI Endpoint');
    expect(names).toContain('Any Endpoint');
    // An endpoint whose named adapter is not installed does not fit.
    expect(names).not.toContain('No Fit Endpoint');

    act(() => root.unmount());
    container.remove();
});

it('does not offer an endpoint whose adapter does not serve the slot face', async () => {
    const { root, container } = await renderForm();

    await act(async () => { openSlotSelect(); });
    await act(async () => {});
    const names = optionNames();

    expect(names).not.toContain('No Fit Endpoint');
    expect(names).not.toContain('No Fit');

    act(() => root.unmount());
    container.remove();
});

it('offers an inline Edit config control next to the Config picker', async () => {
    const { root, container } = await renderForm();

    // With no saved configs the control reads "Add config"; the config form is
    // only mounted when opened (no bounce to a separate page).
    const button = Array.from(document.body.querySelectorAll('button')).find(
        (b) => /Edit config|Add config/.test(b.textContent ?? ''),
    );
    expect(button).toBeTruthy();
    expect(document.body.textContent ?? '').not.toContain('Plugin Configuration');

    act(() => root.unmount());
    container.remove();
});

it('merges project-level test-tool endpoints from /endpoints into llm slot options and selects their pid', async () => {
    const baseFetch = globalThis.fetch as ReturnType<typeof vi.fn>;
    const original = baseFetch.getMockImplementation()! as (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
    const testTool = endpoint({
        pid: 'ep-test-tool', name: 'Test Tool LLM', protocol: 'openai-chat', adapter: 'openai',
    });
    baseFetch.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).endsWith('/projects/proj-1/endpoints')) {
            return { ok: true, json: async () => [testTool] } as Response;
        }
        return original(input, init);
    });
    const onSelectionChange = vi.fn();
    const { root, container } = await renderForm(onSelectionChange);

    await act(async () => { openSlotSelect(); });
    await act(async () => {});
    const names = optionNames();
    expect(names).toContain('Test Tool LLM');
    expect(names).toContain('OpenAI Endpoint');

    const opt = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
        .find((el) => (el.textContent ?? '').trim() === 'Test Tool LLM');
    expect(opt).toBeTruthy();
    await act(async () => { opt!.click(); });
    await act(async () => {});
    expect(onSelectionChange).toHaveBeenCalledWith(
        { pid: 'ep-test-tool', name: 'target', input_type: 'llm', value: {} },
        'target',
    );

    act(() => root.unmount());
    container.remove();
});

it('falls back gracefully when GET /endpoints fails and still offers system components', async () => {
    const baseFetch = globalThis.fetch as ReturnType<typeof vi.fn>;
    const original = baseFetch.getMockImplementation()! as (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
    baseFetch.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).endsWith('/projects/proj-1/endpoints')) {
            return { ok: false, status: 404, json: async () => ({ detail: 'not found' }) } as Response;
        }
        return original(input, init);
    });
    const { root, container } = await renderForm();

    await act(async () => { openSlotSelect(); });
    await act(async () => {});
    const names = optionNames();
    expect(names).toContain('Website Endpoint');
    expect(names).toContain('OpenAI Endpoint');

    act(() => root.unmount());
    container.remove();
});
