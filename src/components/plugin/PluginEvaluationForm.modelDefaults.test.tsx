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

const endpoint = (overrides: Partial<AIComponent> = {}): AIComponent => ({
    pid: 'ep-1',
    name: 'Endpoint A',
    description: '',
    component_type: 'endpoint',
    data: '',
    file_size: null,
    protocol: 'openai-chat',
    ...overrides,
});

// The last-run template, which the form reads to remember inputs per plugin.
let template: Record<string, Record<string, { component_pid: string; value?: Record<string, unknown> }>> = {};
let listedModels: string[] = [];
let component: AIComponent;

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
                    { name: 'target', label: 'Target', input_type: 'llm', required: true },
                ],
            } as Response;
        }
        if (url.includes('/configs')) {
            return { ok: true, json: async () => [] } as Response;
        }
        if (url.includes('/evaluation-inputs-template')) {
            return { ok: true, json: async () => template } as Response;
        }
        if (url.includes('/components/') && url.includes('/models')) {
            return { ok: true, json: async () => ({ models: listedModels, error: null }) } as Response;
        }
        if (url.endsWith('/endpoints')) {
            return { ok: true, json: async () => [] } as Response;
        }
        if (url.includes('/projects/')) {
            return {
                ok: true,
                json: async () => ({ pid: 'proj-1', name: 'P', plugins: [plugin], components: [component] }),
            } as Response;
        }
        throw new Error(`Unexpected fetch: ${url}`);
    });
}

beforeEach(() => {
    template = {};
    listedModels = [];
    component = endpoint({ adapter_config: { model: 'gpt-4o' } });
    mockFetch();
});

async function renderForm(onSelectionChange = vi.fn(), selections: PluginInputValue[] = []) {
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
                        selections={selections}
                        onToggle={() => {}}
                        onSelectionChange={onSelectionChange}
                    />
                </ProjectProvider>
            </QueryClientProvider>,
        );
    });
    await act(async () => { await new Promise(r => setTimeout(r, 300)); });
    return { container, onSelectionChange };
}

it('prefills the remembered component and its remembered model from the last run', async () => {
    template = { LLMPlugin: { target: { component_pid: 'ep-1', value: { model: 'gpt-4o-mini' } } } };

    const { onSelectionChange } = await renderForm();

    expect(onSelectionChange).toHaveBeenCalledWith(
        { pid: 'ep-1', name: 'target', input_type: 'llm', value: { model: 'gpt-4o-mini' } },
        'target',
    );
});

it('uses the endpoint\'s configured default model when the slot has no model', async () => {
    component = endpoint({ adapter_config: { model: 'gpt-4o' } });

    const { onSelectionChange } = await renderForm(
        vi.fn(),
        [{ pid: 'ep-1', name: 'target', input_type: 'llm', value: {} }],
    );

    expect(onSelectionChange).toHaveBeenCalledWith(
        { pid: 'ep-1', name: 'target', input_type: 'llm', value: { model: 'gpt-4o' } },
        'target',
    );
});

it('auto-selects the endpoint\'s single listed model', async () => {
    component = endpoint({ adapter_config: {} });
    listedModels = ['only-model'];

    const { onSelectionChange } = await renderForm(
        vi.fn(),
        [{ pid: 'ep-1', name: 'target', input_type: 'llm', value: {} }],
    );

    expect(onSelectionChange).toHaveBeenCalledWith(
        { pid: 'ep-1', name: 'target', input_type: 'llm', value: { model: 'only-model' } },
        'target',
    );
});

it('does not override a model the user already picked', async () => {
    component = endpoint({ adapter_config: { model: 'gpt-4o' } });
    listedModels = ['gpt-4o', 'gpt-4o-mini'];

    const { onSelectionChange } = await renderForm(
        vi.fn(),
        [{ pid: 'ep-1', name: 'target', input_type: 'llm', value: { model: 'user-pick' } }],
    );

    expect(onSelectionChange).not.toHaveBeenCalled();
});
