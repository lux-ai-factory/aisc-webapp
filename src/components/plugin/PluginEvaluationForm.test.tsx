// @vitest-environment jsdom
import { it, expect, vi, beforeEach } from 'vitest';
import { useEffect } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import PluginEvaluationForm from './PluginEvaluationForm';
import { ProjectProvider, useProject } from '../../context/ProjectContext';
import { Plugin } from '../../models/models';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

function ProjectUUIDSetter({ uuid }: { uuid: string }) {
    const { setProjectUUID } = useProject();
    useEffect(() => { setProjectUUID(uuid); }, [uuid, setProjectUUID]);
    return null;
}

function createContainer() {
    const container = document.createElement('div');
    document.body.appendChild(container);
    return container;
}

const qc = () => new QueryClient({
    defaultOptions: { queries: { retry: false } },
});

const plugin: Plugin = {
    pid: 'plg-1',
    name: 'DemoPlugin',
    config: {},
    display_icon: 'extension',
    package_name: 'demo-pkg',
    version: '0.1.0',
    display_name: 'Demo',
    plugin_pid: 'plg-1',
    enabled: true,
    status: 'ok',
};

// the plugin's saved configurations, as GET /plugins/{pid}/configs answers them
let savedConfigs: object[] = [];

beforeEach(() => {
    savedConfigs = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/display_icon')) {
            return { ok: true, json: async () => 'extension' } as Response;
        }
        if (url.includes('/adapters')) {
            return { ok: true, json: async () => ({ packages: {} }) } as Response;
        }
        if (url.includes('/input_definitions')) {
            return {
                ok: true,
                json: async () => [
                    { name: 'dataset', label: 'Dataset', input_type: 'dataset', required: true },
                    { name: 'model', label: 'Model', input_type: 'model', required: true },
                ],
            } as Response;
        }
        if (url.includes('/configs')) {
            return { ok: true, json: async () => savedConfigs } as Response;
        }
        if (url.includes('/evaluation-inputs-template')) {
            return {
                ok: true,
                json: async () => ({
                    DemoPlugin: {
                        dataset: { component_pid: 'comp-dataset', value: {} },
                        model: { component_pid: 'comp-model', value: {} },
                    },
                }),
            } as Response;
        }
        if (url.endsWith('/endpoints')) {
            return { ok: true, json: async () => [] } as Response;
        }
        if (url.includes('/projects/')) {
            return {
                ok: true,
                json: async () => ({
                    pid: 'proj-1',
                    name: 'P',
                    plugins: [plugin],
                    components: [
                        { pid: 'comp-dataset', name: 'Dataset A', component_type: 'dataset', data: {} },
                        { pid: 'comp-model', name: 'Model A', component_type: 'model', data: {} },
                    ],
                }),
            } as Response;
        }
        throw new Error(`Unexpected fetch: ${url}`);
    });
});

it('prefills empty slots from the last run (component and remembered model)', async () => {
    const container = createContainer();
    const onSelectionChange = vi.fn();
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

    // Allow the react-query fetch + effect to settle.
    await act(async () => {
        await new Promise(r => setTimeout(r, 400));
    });

    // The last run's dataset and model come back, with the remembered model.
    expect(onSelectionChange).toHaveBeenCalledWith(
        { pid: 'comp-dataset', name: 'dataset', input_type: 'dataset', value: {} },
        'dataset',
    );
    expect(onSelectionChange).toHaveBeenCalledWith(
        { pid: 'comp-model', name: 'model', input_type: 'model', value: {} },
        'model',
    );

    container.remove();
});

it('offers a reference model (no file) for a model slot', async () => {
    // A reference model has no uploaded file: its origin is a non-upload source
    // (`source`) and its descriptor is in `json_value`/`source_config` (ADR 0014/0018).
    // It must still be offered for (and prefilled into) a model slot (ADR 0009).
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/display_icon')) {
            return { ok: true, json: async () => 'extension' } as Response;
        }
        if (url.includes('/adapters')) {
            return { ok: true, json: async () => ({ packages: {} }) } as Response;
        }
        if (url.includes('/input_definitions')) {
            return {
                ok: true,
                json: async () => [
                    { name: 'model', label: 'Model', input_type: 'model', required: true },
                ],
            } as Response;
        }
        if (url.includes('/configs')) {
            return { ok: true, json: async () => [] } as Response;
        }
        if (url.includes('/evaluation-inputs-template')) {
            return {
                ok: true,
                json: async () => ({ DemoPlugin: { model: { component_pid: 'comp-ref', value: {} } } }),
            } as Response;
        }
        if (url.endsWith('/endpoints')) {
            return { ok: true, json: async () => [] } as Response;
        }
        if (url.includes('/projects/')) {
            return {
                ok: true,
                json: async () => ({
                    pid: 'proj-1',
                    name: 'P',
                    plugins: [plugin],
                    components: [
                        {
                            pid: 'comp-ref',
                            name: 'HF model',
                            component_type: 'model',
                            data: '',
                            source: 'huggingface',
                            source_config: { repo_id: 'acme/onnx', filename: 'model.onnx' },
                            json_value: { repo_id: 'acme/onnx', filename: 'model.onnx' },
                        },
                    ],
                }),
            } as Response;
        }
        throw new Error(`Unexpected fetch: ${url}`);
    });

    const container = createContainer();
    const onSelectionChange = vi.fn();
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
    await act(async () => {
        await new Promise(r => setTimeout(r, 400));
    });

    expect(onSelectionChange).toHaveBeenCalledWith(
        { pid: 'comp-ref', name: 'model', input_type: 'model', value: {} },
        'model',
    );
    act(() => root.unmount());
    container.remove();
});

it('does not prefill a slot the user has already filled this session', async () => {
    const container = createContainer();
    const onSelectionChange = vi.fn();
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
                        selections={[{ pid: 'comp-dataset', name: 'dataset', input_type: 'dataset', value: { chosen: true } }]}
                        onToggle={() => {}}
                        onSelectionChange={onSelectionChange}
                    />
                </ProjectProvider>
            </QueryClientProvider>,
        );
    });

    await act(async () => {
        await new Promise(r => setTimeout(r, 400));
    });

    // The filled slot is left alone; the empty one is still prefilled.
    expect(onSelectionChange).not.toHaveBeenCalledWith(
        expect.objectContaining({ name: 'dataset' }),
        'dataset',
    );
    expect(onSelectionChange).toHaveBeenCalledWith(
        { pid: 'comp-model', name: 'model', input_type: 'model', value: {} },
        'model',
    );

    container.remove();
});

it('defaults the run form to the configuration the plugin last ran with, shown by name', async () => {
    savedConfigs = [
        { id: 2, name: '', config: {}, created_at: '2026-10-28T16:03:01Z', last_used_at: null },
        { id: 3, name: 'debts pilot, 3 reps', config: {}, created_at: '2026-11-02T15:06:36Z', last_used_at: null },
        { id: 4, name: 'older run', config: {}, created_at: '2026-11-01T15:06:36Z', last_used_at: '2026-11-05T10:00:00Z' },
    ];
    const container = createContainer();
    const root = createRoot(container);
    const onConfigChange = vi.fn();
    await act(async () => {
        root.render(
            <QueryClientProvider client={qc()}>
                <ProjectProvider>
                    <ProjectUUIDSetter uuid="proj-1" />
                    <PluginEvaluationForm plugin={plugin} isConfigured isActive selections={[]}
                                          onToggle={() => {}} onSelectionChange={vi.fn()}
                                          onConfigChange={onConfigChange} />
                </ProjectProvider>
            </QueryClientProvider>,
        );
    });
    for (let i = 0; i < 40 && !/older run/.test(container.textContent ?? ''); i++) {
        await act(async () => { await new Promise(r => setTimeout(r, 10)); });
    }
    // the last-used config (id 4) wins over the newest (id 3), and is shown by its name
    expect(container.textContent).toContain('older run');
    expect(container.textContent).not.toContain('debts pilot, 3 reps');
    // and the default is propagated, so an untouched form runs that config
    expect(onConfigChange).toHaveBeenCalledWith(4);
    act(() => root.unmount());
    container.remove();
});

it('defaults the run form to the newest configuration when none has been used', async () => {
    savedConfigs = [
        { id: 2, name: 'first', config: {}, created_at: '2026-10-28T16:03:01Z', last_used_at: null },
        { id: 3, name: 'newest', config: {}, created_at: '2026-11-02T15:06:36Z', last_used_at: null },
    ];
    const container = createContainer();
    const root = createRoot(container);
    const onConfigChange = vi.fn();
    await act(async () => {
        root.render(
            <QueryClientProvider client={qc()}>
                <ProjectProvider>
                    <ProjectUUIDSetter uuid="proj-1" />
                    <PluginEvaluationForm plugin={plugin} isConfigured isActive selections={[]}
                                          onToggle={() => {}} onSelectionChange={vi.fn()}
                                          onConfigChange={onConfigChange} />
                </ProjectProvider>
            </QueryClientProvider>,
        );
    });
    for (let i = 0; i < 40 && !/newest/.test(container.textContent ?? ''); i++) {
        await act(async () => { await new Promise(r => setTimeout(r, 10)); });
    }
    expect(container.textContent).toContain('newest');
    expect(container.textContent).not.toContain('first');
    expect(onConfigChange).toHaveBeenCalledWith(3);
    act(() => root.unmount());
    container.remove();
});

it('prefers a configuration created after the plugin last ran', async () => {
    savedConfigs = [
        { id: 4, name: 'last run', config: {}, created_at: '2026-11-01T15:06:36Z', last_used_at: '2026-11-05T10:00:00Z' },
        { id: 5, name: 'brand new', config: {}, created_at: '2026-11-06T09:00:00Z', last_used_at: null },
    ];
    const container = createContainer();
    const root = createRoot(container);
    const onConfigChange = vi.fn();
    await act(async () => {
        root.render(
            <QueryClientProvider client={qc()}>
                <ProjectProvider>
                    <ProjectUUIDSetter uuid="proj-1" />
                    <PluginEvaluationForm plugin={plugin} isConfigured isActive selections={[]}
                                          onToggle={() => {}} onSelectionChange={vi.fn()}
                                          onConfigChange={onConfigChange} />
                </ProjectProvider>
            </QueryClientProvider>,
        );
    });
    for (let i = 0; i < 40 && !/brand new/.test(container.textContent ?? ''); i++) {
        await act(async () => { await new Promise(r => setTimeout(r, 10)); });
    }
    // a config created after the last run (id 5, 2026-11-06) beats the last-used one (id 4)
    expect(container.textContent).toContain('brand new');
    expect(container.textContent).not.toContain('last run');
    expect(onConfigChange).toHaveBeenCalledWith(5);
    act(() => root.unmount());
    container.remove();
});
