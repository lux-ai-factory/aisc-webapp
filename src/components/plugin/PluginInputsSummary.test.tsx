// @vitest-environment jsdom
// The plugin card shows the inputs the plugin expects, one chip per slot.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PluginInputsSummary from './PluginInputsSummary';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const DEFINITIONS = [
    { name: 'dataset', label: 'Dataset', input_type: 'dataset', required: true, accepts: ['records'] },
    { name: 'target', label: 'Target model', input_type: 'llm', required: true, accepts: ['openai-chat'] },
    { name: 'notes', label: 'Notes', input_type: 'resource', required: false },
];

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/input_definitions')) return { ok: true, json: async () => DEFINITIONS } as Response;
        throw new Error(`Unexpected fetch: ${url}`);
    }));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
});

it('lists each expected input, marking the required ones', async () => {
    await act(async () => {
        root.render(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <PluginInputsSummary pluginPid="plg-1" />
            </QueryClientProvider>,
        );
    });
    for (let i = 0; i < 40 && !/Dataset/.test(container.textContent ?? ''); i++) {
        await act(async () => { await new Promise(r => setTimeout(r, 10)); });
    }
    const text = container.textContent ?? '';
    expect(text).toContain('Inputs (3)');
    expect(text).toContain('Dataset *');
    expect(text).toContain('Target model *');
    expect(text).toContain('Notes');
});
