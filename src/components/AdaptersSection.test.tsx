// @vitest-environment jsdom
// The Adapters section lists the whole catalogue (standard + plugin packages),
// distinguished by source, with each adapter's details.
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AdaptersSection, { adapterRows, roleOf } from './AdaptersSection';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const CATALOGUE = {
    abi_version: '1',
    packages: {
        'aisc-plugin-interface': {
            '0.5.0': {
                source: 'builtin',
                adapters: [
                    { id: 'csv', label: 'CSV', kind: 'data', reads: ['csv'], produces: ['table', 'records'], source: 'builtin', config_schema: { type: 'object', properties: {} } },
                    { id: 'http', label: 'HTTP(S) URL', kind: 'source', source: 'builtin', config_schema: { type: 'object', properties: {} }, inputs: [{ key: 'url', label: 'URL', target: 'config', widget: 'url', required: true }, { key: 'token', label: 'Access token', target: 'secret', widget: 'secret', secret: true }] },
                    { id: 'openai', label: 'OpenAI-compatible', kind: 'endpoint', speaks: 'openai-chat', serves: ['openai-chat'], source: 'builtin', config_schema: { type: 'object', properties: { model: { type: 'string' } }, required: ['model'] } },
                ],
            },
        },
        'aisc-plugin-example': {
            '0.3.0': {
                source: 'local',
                adapters: [
                    { id: 'website-chat', label: 'Website chat', kind: 'endpoint', speaks: 'website', serves: ['openai-chat'], capabilities: { text: true }, source: 'local', package: 'aisc-plugin-example', package_version: '0.3.0', config_schema: { type: 'object', properties: { driver: { type: 'string' } } } },
                ],
            },
        },
    },
};

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/adapters')) return { ok: true, json: async () => CATALOGUE } as Response;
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

it('flattens the catalogue with the standard adapters first', () => {
    const rows = adapterRows(CATALOGUE as never);
    expect(rows.map(r => r.adapter.id)).toEqual(['csv', 'http', 'openai', 'website-chat']);
    expect(rows[0].source).toBe('builtin');
    expect(rows[3].sourceLabel).toBe('Local package');
});

it('classifies the three adapter roles', () => {
    expect(roleOf('data')).toBe('reader');
    expect(roleOf('endpoint')).toBe('endpoint');
    expect(roleOf('source')).toBe('source');
    // An unknown kind reads as a reader (the data default).
    expect(roleOf(undefined)).toBe('reader');
});

it('renders standard and plugin adapters, grouped by role with details', async () => {
    await act(async () => {
        root.render(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <AdaptersSection />
            </QueryClientProvider>,
        );
    });
    for (let i = 0; i < 40 && !/Website chat/.test(container.textContent ?? ''); i++) {
        await act(async () => { await new Promise(r => setTimeout(r, 10)); });
    }
    const text = container.textContent ?? '';
    expect(text).toContain('CSV');
    expect(text).toContain('HTTP(S) URL');
    expect(text).toContain('OpenAI-compatible');
    expect(text).toContain('Website chat');
    expect(text).toContain('Standard (plugin-interface)');
    expect(text).toContain('Local package');
    // The three roles are named, and the sources do not claim speaks/serves.
    expect(text).toContain('Reader');
    expect(text).toContain('Source');
    expect(text).toContain('Endpoint');
    expect(text).toContain('reads');
    expect(text).toContain('speaks');
    expect(text).toContain('fetches bytes');
    // The source's declared inputs render (URL + the secret token).
    expect(text).toContain('URL');
    expect(text).toContain('Access token');
    // The composition is explained up front.
    expect(text).toContain('A data component is a SOURCE + a READER');
    expect(text).toContain('derived from the file format');
    expect(text).toContain('ABI 1');
});
