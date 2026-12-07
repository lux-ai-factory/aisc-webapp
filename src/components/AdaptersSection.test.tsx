// @vitest-environment jsdom
// The Adapters section groups the catalogue by package + class (ADR 0016): each
// adapter class shows its package, class name, version and role(s); a composite
// (a source + reader) appears once with both role chips.
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AdaptersSection, { adapterRows, adapterPackages, adapterRoles, roleOf } from './AdaptersSection';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const KAGGLE = {
    id: 'kaggle',
    label: 'Kaggle dataset',
    // One class fills both roles; `kind` is the primary (back-compat).
    kind: 'data',
    roles: ['source', 'reader'],
    class: 'KaggleAdapter',
    reads: ['csv'],
    produces: ['table'],
    source: 'local',
    package: 'aisc-plugin-example',
    package_version: '0.3.1',
    config_schema: { type: 'object', properties: {} },
    inputs: [{ key: 'dataset', label: 'Dataset', target: 'config', widget: 'text', required: true }],
};

const CATALOGUE = {
    abi_version: '2',
    packages: {
        'aisc-plugin-interface': {
            '0.8.0': {
                source: 'builtin',
                adapters: [
                    { id: 'csv', label: 'CSV', kind: 'data', roles: ['reader'], class: 'CsvDataAdapter', reads: ['csv'], produces: ['table', 'records'], source: 'builtin', config_schema: { type: 'object', properties: {} } },
                    { id: 'http', label: 'HTTP(S) URL', kind: 'source', roles: ['source'], class: 'HttpSourceAdapter', source: 'builtin', config_schema: { type: 'object', properties: {} }, inputs: [{ key: 'url', label: 'URL', target: 'config', widget: 'url', required: true }, { key: 'token', label: 'Access token', target: 'secret', widget: 'secret', secret: true }] },
                    { id: 'openai', label: 'OpenAI-compatible', kind: 'endpoint', roles: ['endpoint'], class: 'OpenAiEndpointAdapter', speaks: 'openai-chat', serves: ['openai-chat'], source: 'builtin', config_schema: { type: 'object', properties: { model: { type: 'string' } }, required: ['model'] } },
                ],
            },
        },
        'aisc-plugin-example': {
            '0.3.1': {
                source: 'local',
                adapters: [KAGGLE],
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

it('flattens the catalogue to one row per adapter class, standard first', () => {
    const rows = adapterRows(CATALOGUE as never);
    expect(rows.map(r => r.adapter.id)).toEqual(['csv', 'http', 'openai', 'kaggle']);
    expect(rows[0].className).toBe('CsvDataAdapter');
    expect(rows[0].packageName).toBe('aisc-plugin-interface');
    expect(rows[0].packageVersion).toBe('0.8.0');
    // The composite carries both roles.
    expect(rows[3].roles).toEqual(['source', 'reader']);
});

it('groups the catalogue by package', () => {
    const groups = adapterPackages(adapterRows(CATALOGUE as never));
    expect(groups.map(g => g.packageName)).toEqual(['aisc-plugin-interface', 'aisc-plugin-example']);
    expect(groups[0].rows).toHaveLength(3);
    expect(groups[1].rows).toHaveLength(1);
    expect(groups[1].rows[0].className).toBe('KaggleAdapter');
});

it('classifies the three adapter roles', () => {
    expect(roleOf('data')).toBe('reader');
    expect(roleOf('endpoint')).toBe('endpoint');
    expect(roleOf('source')).toBe('source');
    expect(roleOf(undefined)).toBe('reader');
});

it('reads every role an adapter declares (ADR 0016)', () => {
    expect(adapterRoles({ id: 'csv', kind: 'data' } as never)).toEqual(['reader']);
    expect(adapterRoles({ id: 'http', kind: 'source', roles: ['source'] } as never)).toEqual(['source']);
    expect(adapterRoles(KAGGLE as never)).toEqual(['source', 'reader']);
});

it('renders by package + class, the composite once with both roles', async () => {
    await act(async () => {
        root.render(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <AdaptersSection />
            </QueryClientProvider>,
        );
    });
    for (let i = 0; i < 40 && !/Kaggle dataset/.test(container.textContent ?? ''); i++) {
        await act(async () => { await new Promise(r => setTimeout(r, 10)); });
    }
    const text = container.textContent ?? '';
    // Package + class + version are shown.
    expect(text).toContain('aisc-plugin-interface');
    expect(text).toContain('v0.8.0');
    expect(text).toContain('CsvDataAdapter');
    expect(text).toContain('aisc-plugin-example');
    expect(text).toContain('v0.3.1');
    expect(text).toContain('KaggleAdapter');
    // The role chips.
    expect(text).toContain('Reader');
    expect(text).toContain('Source');
    expect(text).toContain('Translator');
    // Role-appropriate details.
    expect(text).toContain('reads');
    expect(text).toContain('speaks');
    expect(text).toContain('fetches bytes');
    expect(text).toContain('URL');
    expect(text).toContain('Access token');
    // The composite appears once, with both roles.
    expect(text.match(/Kaggle dataset/g)?.length).toBe(1);
    // The composition is explained up front.
    expect(text).toContain('A component is a SOURCE + a FACET');
    expect(text).toContain('one or both roles');
    expect(text).toContain('ABI 2');
});
