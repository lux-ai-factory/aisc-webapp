// @vitest-environment jsdom
// The Adapters section lists the whole catalogue (standard + plugin packages) as
// the two columns (SOURCE | READER/TRANSLATOR) of the adapter model (ADR 0016).
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AdaptersSection, { adapterRows, adapterRoles, roleOf } from './AdaptersSection';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const COMPOSITE = {
    id: 'hf-source-reader',
    label: 'HF source + reader',
    // One class fills both columns; `kind` is the primary (back-compat).
    kind: 'data',
    roles: ['source', 'reader'],
    reads: ['csv'],
    produces: ['table'],
    source: 'local',
    package: 'aisc-plugin-example',
    package_version: '0.3.0',
    config_schema: { type: 'object', properties: {} },
    inputs: [{ key: 'repo_id', label: 'Repo id', target: 'config', widget: 'text', required: true }],
};

const CATALOGUE = {
    abi_version: '2',
    packages: {
        'aisc-plugin-interface': {
            '0.5.0': {
                source: 'builtin',
                adapters: [
                    { id: 'csv', label: 'CSV', kind: 'data', roles: ['reader'], reads: ['csv'], produces: ['table', 'records'], source: 'builtin', config_schema: { type: 'object', properties: {} } },
                    { id: 'http', label: 'HTTP(S) URL', kind: 'source', roles: ['source'], source: 'builtin', config_schema: { type: 'object', properties: {} }, inputs: [{ key: 'url', label: 'URL', target: 'config', widget: 'url', required: true }, { key: 'token', label: 'Access token', target: 'secret', widget: 'secret', secret: true }] },
                    { id: 'openai', label: 'OpenAI-compatible', kind: 'endpoint', roles: ['endpoint'], speaks: 'openai-chat', serves: ['openai-chat'], source: 'builtin', config_schema: { type: 'object', properties: { model: { type: 'string' } }, required: ['model'] } },
                ],
            },
        },
        'aisc-plugin-example': {
            '0.3.0': {
                source: 'local',
                adapters: [
                    COMPOSITE,
                    { id: 'website-chat', label: 'Website chat', kind: 'endpoint', roles: ['endpoint'], speaks: 'website', serves: ['openai-chat'], capabilities: { text: true }, source: 'local', package: 'aisc-plugin-example', package_version: '0.3.0', config_schema: { type: 'object', properties: { driver: { type: 'string' } } } },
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
    expect(rows.map(r => r.adapter.id)).toEqual(['csv', 'http', 'openai', 'hf-source-reader', 'website-chat']);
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

it('reads every role an adapter declares (ADR 0016)', () => {
    // A single-role adapter falls back to its kind.
    expect(adapterRoles({ id: 'csv', kind: 'data' } as never)).toEqual(['reader']);
    expect(adapterRoles({ id: 'http', kind: 'source', roles: ['source'] } as never)).toEqual(['source']);
    // A composite fills both columns.
    expect(adapterRoles(COMPOSITE as never)).toEqual(['source', 'reader']);
});

it('renders the two columns, with a composite adapter on one row', async () => {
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
    // The two columns of the model.
    expect(text).toContain('SOURCE');
    expect(text).toContain('READER / TRANSLATOR');
    expect(text).toContain('Reader');
    expect(text).toContain('Source');
    expect(text).toContain('Translator');
    // Role-appropriate details.
    expect(text).toContain('reads');
    expect(text).toContain('speaks');
    expect(text).toContain('fetches bytes');
    // The source's declared inputs render (URL + the secret token).
    expect(text).toContain('URL');
    expect(text).toContain('Access token');
    // The composition is explained up front.
    expect(text).toContain('A component is a SOURCE + a FACET');
    expect(text).toContain('derived from the file format');
    expect(text).toContain('one or both columns');
    // The composite adapter: both roles, one row, its package named.
    expect(text).toContain('HF source + reader');
    expect(text).toContain('one adapter, two columns');
    expect(text).toContain('defined together in aisc-plugin-example');
    expect(text).toContain('both columns');
    expect(text).toContain('ABI 2');
});
