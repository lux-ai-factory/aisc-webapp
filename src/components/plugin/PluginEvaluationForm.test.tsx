// @vitest-environment jsdom
import { it, expect, vi, beforeEach } from 'vitest';
import { useEffect, useState } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import PluginEvaluationForm from './PluginEvaluationForm';
import { ProjectProvider, useProject } from '../../context/ProjectContext';
import { Plugin, PluginInputValue } from '../../models/models';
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

beforeEach(() => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/display_icon')) {
            return { ok: true, json: async () => 'extension' } as Response;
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
            return { ok: true, json: async () => [] } as Response;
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
        if (url.includes('/projects/')) {
            return {
                ok: true,
                json: async () => ({
                    pid: 'proj-1',
                    name: 'P',
                    plugins: [plugin],
                    components: [
                        { pid: 'comp-dataset', name: 'Dataset A', component_type: 'dataset' },
                        { pid: 'comp-model', name: 'Model A', component_type: 'model' },
                    ],
                }),
            } as Response;
        }
        throw new Error(`Unexpected fetch: ${url}`);
    });
});

it('leaves selection dropdowns empty on activation (no auto-prefill)', async () => {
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

    // The template endpoint is not used for prefill anymore: dropdowns must
    // stay empty until the user explicitly picks a value.
    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain('Dataset A');
    expect(container.textContent).not.toContain('Model A');

    container.remove();
});

it('LLM model input only commits on confirmation and can be cleared', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/display_icon')) {
            return { ok: true, json: async () => 'extension' } as Response;
        }
        if (url.includes('/input_definitions')) {
            return {
                ok: true,
                json: async () => [
                    { name: 'llm', label: 'LLM', input_type: 'llm', required: true },
                ],
            } as Response;
        }
        if (url.includes('/configs')) {
            return { ok: true, json: async () => [] } as Response;
        }
        if (url.includes('/models')) {
            return { ok: true, json: async () => ({ models: ['gpt-4o', 'gpt-3.5-turbo'], error: null }) } as Response;
        }
        if (url.includes('/projects/')) {
            return {
                ok: true,
                json: async () => ({
                    pid: 'proj-1',
                    name: 'P',
                    plugins: [plugin],
                    components: [{ pid: 'comp-llm', name: 'LLM A', component_type: 'llm' }],
                }),
            } as Response;
        }
        throw new Error(`Unexpected fetch: ${url}`);
    });

    const container = createContainer();
    const commitCalls: Array<{ item: PluginInputValue | null; name: string }> = [];
    const validCalls: boolean[] = [];
    const root = createRoot(container);

    // Mirror PluginStartEvaluation state so confirming a model re-renders the card.
    function Harness() {
        const [selections, setSelections] = useState<PluginInputValue[]>([
            { pid: 'comp-llm', name: 'llm', input_type: 'llm', value: {} },
        ]);
        return (
            <PluginEvaluationForm
                plugin={plugin}
                isConfigured
                isActive
                selections={selections}
                onToggle={() => {}}
                onSelectionChange={(item, name) => {
                    setSelections(item
                        ? [...selections.filter(s => s.name !== name), item]
                        : selections.filter(s => s.name !== name));
                    commitCalls.push({ item, name });
                }}
                onValidationChange={(valid) => validCalls.push(valid)}
            />
        );
    }

    await act(async () => {
        root.render(
            <QueryClientProvider client={qc()}>
                <ProjectProvider>
                    <ProjectUUIDSetter uuid="proj-1" />
                    <Harness />
                </ProjectProvider>
            </QueryClientProvider>,
        );
    });

    // Allow the react-query fetch + models fetch to settle.
    await act(async () => {
        await new Promise(r => setTimeout(r, 400));
    });

    const input = container.querySelector('.MuiAutocomplete-input') as HTMLInputElement;
    expect(input).toBeTruthy();

    // The card must not become ready until a model is actually confirmed.
    expect(validCalls[validCalls.length - 1]).toBe(false);

    const setValue = (value: string) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
        setter.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
    };

    // A single typed character must not commit a model.
    await act(async () => { setValue('g'); });
    expect(commitCalls).toHaveLength(0);

    // Picking a model from the suggestions confirms it.
    await act(async () => {
        const option = document.querySelector('[role="option"]') as HTMLElement | null;
        expect(option, 'expected model suggestions to be listed').toBeTruthy();
        option!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        option!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(commitCalls).toHaveLength(1);
    expect(commitCalls[0].item?.value?.model).toBe('gpt-4o');
    expect(validCalls[validCalls.length - 1]).toBe(true);

    // Editing the field then pressing Enter commits the typed name as-is.
    await act(async () => { setValue('gpt'); });
    await act(async () => {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
    expect(commitCalls).toHaveLength(2);
    expect(commitCalls[1].item?.value?.model).toBe('gpt');

    // Typing a custom name then leaving the field commits it without Enter.
    await act(async () => { setValue('my-model'); });
    await act(async () => {
        input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });
    expect(commitCalls).toHaveLength(3);
    expect(commitCalls[2].item?.value?.model).toBe('my-model');
    expect(validCalls[validCalls.length - 1]).toBe(true);

    // The model field shares the dropdown styling class.
    expect(input.closest('.plugin-evaluation-form__form-control')).toBeTruthy();

    // The confirmed model can be cleared again (back to not-ready).
    await act(async () => {
        const clear = document.querySelector('[aria-label="Clear"]') as HTMLElement | null;
        expect(clear, 'expected a clear button on the model field').toBeTruthy();
        (clear as HTMLElement).click();
    });
    expect(commitCalls).toHaveLength(4);
    expect(commitCalls[3].item?.value?.model).toBe('');
    expect(validCalls[validCalls.length - 1]).toBe(false);

    container.remove();
});

it('supports multiple LLM inputs as independent type-and-submit fields', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/display_icon')) {
            return { ok: true, json: async () => 'extension' } as Response;
        }
        if (url.includes('/input_definitions')) {
            return {
                ok: true,
                json: async () => [
                    { name: 'model_a', label: 'Model A', input_type: 'llm', required: true },
                    { name: 'model_b', label: 'Model B', input_type: 'llm', required: true },
                ],
            } as Response;
        }
        if (url.includes('/configs')) {
            return { ok: true, json: async () => [] } as Response;
        }
        if (url.includes('/comp-llm/models')) {
            return { ok: true, json: async () => ({ models: ['gpt-4o', 'gpt-3.5-turbo'], error: null }) } as Response;
        }
        if (url.includes('/comp-llm2/models')) {
            return { ok: true, json: async () => ({ models: ['claude-3-5-sonnet'], error: null }) } as Response;
        }
        if (url.includes('/projects/')) {
            return {
                ok: true,
                json: async () => ({
                    pid: 'proj-1',
                    name: 'P',
                    plugins: [plugin],
                    components: [
                        { pid: 'comp-llm', name: 'LLM A', component_type: 'llm' },
                        { pid: 'comp-llm2', name: 'LLM B', component_type: 'llm' },
                    ],
                }),
            } as Response;
        }
        throw new Error(`Unexpected fetch: ${url}`);
    });

    const container = createContainer();
    const commitCalls: Array<{ item: PluginInputValue | null; name: string }> = [];
    const root = createRoot(container);

    function Harness() {
        const [selections, setSelections] = useState<PluginInputValue[]>([
            { pid: 'comp-llm', name: 'model_a', input_type: 'llm', value: {} },
            { pid: 'comp-llm2', name: 'model_b', input_type: 'llm', value: {} },
        ]);
        return (
            <PluginEvaluationForm
                plugin={plugin}
                isConfigured
                isActive
                selections={selections}
                onToggle={() => {}}
                onSelectionChange={(item, name) => {
                    setSelections(item
                        ? [...selections.filter(s => s.name !== name), item]
                        : selections.filter(s => s.name !== name));
                    commitCalls.push({ item, name });
                }}
            />
        );
    }

    await act(async () => {
        root.render(
            <QueryClientProvider client={qc()}>
                <ProjectProvider>
                    <ProjectUUIDSetter uuid="proj-1" />
                    <Harness />
                </ProjectProvider>
            </QueryClientProvider>,
        );
    });
    await act(async () => {
        await new Promise(r => setTimeout(r, 400));
    });

    const inputs = Array.from(container.querySelectorAll('.MuiAutocomplete-input')) as HTMLInputElement[];
    expect(inputs).toHaveLength(2);

    const setAndEnter = async (input: HTMLInputElement, value: string) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
        await act(async () => {
            setter.call(input, value);
            input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await act(async () => {
            input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        });
    };

    await setAndEnter(inputs[0], 'gpt-4o');
    await setAndEnter(inputs[1], 'claude-3-5-sonnet');

    const byName = (name: string) => commitCalls.filter(c => c.name === name);
    expect(byName('model_a')[byName('model_a').length - 1]?.item?.value?.model).toBe('gpt-4o');
    expect(byName('model_b')[byName('model_b').length - 1]?.item?.value?.model).toBe('claude-3-5-sonnet');
    expect(commitCalls).toHaveLength(2);

    // Each field keeps its own identity via its label.
    expect(container.textContent).toContain('Model A');
    expect(container.textContent).toContain('Model B');

    container.remove();
});

it('surfaces the backend reason when model listing fails', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/display_icon')) {
            return { ok: true, json: async () => 'extension' } as Response;
        }
        if (url.includes('/input_definitions')) {
            return {
                ok: true,
                json: async () => [
                    { name: 'llm', label: 'LLM', input_type: 'llm', required: true },
                ],
            } as Response;
        }
        if (url.includes('/configs')) {
            return { ok: true, json: async () => [] } as Response;
        }
        if (url.includes('/models')) {
            return {
                ok: false,
                status: 400,
                json: async () => ({ detail: 'LLM component has no API key secret configured' }),
            } as Response;
        }
        if (url.includes('/projects/')) {
            return {
                ok: true,
                json: async () => ({
                    pid: 'proj-1',
                    name: 'P',
                    plugins: [plugin],
                    components: [{ pid: 'comp-llm', name: 'LLM A', component_type: 'llm' }],
                }),
            } as Response;
        }
        throw new Error(`Unexpected fetch: ${url}`);
    });

    const container = createContainer();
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
                        selections={[{ pid: 'comp-llm', name: 'llm', input_type: 'llm', value: {} }]}
                        onToggle={() => {}}
                        onSelectionChange={() => {}}
                    />
                </ProjectProvider>
            </QueryClientProvider>,
        );
    });
    await act(async () => {
        await new Promise(r => setTimeout(r, 400));
    });

    expect(container.textContent).toContain('has no API key secret configured');

    container.remove();
});
