// @vitest-environment jsdom
// The Adapters section (ADR 0016): ordered by role (source → reader →
// translator), one entry per adapter class, named by its class (label as a
// subtitle); a composite class shows its Source and facet parts separately.
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AdaptersSection, {
    adapterRows, adapterRoleSections, sectionRoleOf, adapterRoles, roleOf,
} from './AdaptersSection';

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

it('orders the catalogue by role: source → reader → translator, then package/class', () => {
    const rows = adapterRows(CATALOGUE as never);
    // http is a source; csv a reader; kaggle a source+reader (its facet is reader);
    // openai a translator.
    expect(rows.map(r => r.className)).toEqual(['HttpSourceAdapter', 'CsvDataAdapter', 'KaggleAdapter', 'OpenAiEndpointAdapter']);
});

it('keeps exactly one entry per adapter class', () => {
    const dup = {
        packages: {
            'aisc-plugin-interface': {
                '0.8.0': {
                    source: 'builtin',
                    adapters: [
                        { id: 'csv', class: 'CsvDataAdapter', kind: 'data', roles: ['reader'], reads: ['csv'], produces: ['table'] },
                        { id: 'csv-alt', class: 'CsvDataAdapter', kind: 'data', roles: ['reader'], reads: ['csv'], produces: ['table'] },
                    ],
                },
            },
        },
    };
    expect(adapterRows(dup as never)).toHaveLength(1);
});

it('groups the catalogue into the three role sections', () => {
    const sections = adapterRoleSections(adapterRows(CATALOGUE as never));
    expect(sections.map(s => s.label)).toEqual(['Sources', 'Readers', 'Translators']);
    expect(sections[0].rows.map(r => r.className)).toEqual(['HttpSourceAdapter']);
    expect(sections[1].rows.map(r => r.className)).toEqual(['CsvDataAdapter', 'KaggleAdapter']);
    expect(sections[2].rows.map(r => r.className)).toEqual(['OpenAiEndpointAdapter']);
    // A composite sits under its facet role (reader).
    expect(sectionRoleOf(adapterRows(CATALOGUE as never).find(r => r.className === 'KaggleAdapter')!)).toBe('reader');
});

it('classifies the three adapter roles', () => {
    expect(roleOf('data')).toBe('reader');
    expect(roleOf('endpoint')).toBe('endpoint');
    expect(roleOf('source')).toBe('source');
    expect(roleOf(undefined)).toBe('reader');
    expect(adapterRoles(KAGGLE as never)).toEqual(['source', 'reader']);
});

it('renders by role, names each entry by class, and separates a composite', async () => {
    await act(async () => {
        root.render(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <AdaptersSection />
            </QueryClientProvider>,
        );
    });
    for (let i = 0; i < 40 && !/KaggleAdapter/.test(container.textContent ?? ''); i++) {
        await act(async () => { await new Promise(r => setTimeout(r, 10)); });
    }
    const text = container.textContent ?? '';
    // Role sections, in order.
    expect(text.indexOf('Sources')).toBeGreaterThanOrEqual(0);
    expect(text.indexOf('Sources')).toBeLessThan(text.indexOf('Readers'));
    expect(text.indexOf('Readers')).toBeLessThan(text.indexOf('Translators'));
    // Entries are named by the class, with the label as a subtitle.
    expect(text).toContain('CsvDataAdapter');
    expect(text).toContain('CSV');
    expect(text).toContain('HttpSourceAdapter');
    expect(text).toContain('KaggleAdapter');
    expect(text).toContain('Kaggle dataset');
    expect(text).toContain('OpenAiEndpointAdapter');
    // Package + version are visible.
    expect(text).toContain('aisc-plugin-interface · 0.8.0');
    expect(text).toContain('aisc-plugin-example · 0.3.1');
    // The composite shows both parts, labelled and separated.
    expect(text).toContain('+ facet');
    expect(text).toContain('fetches bytes');
    expect(text).toContain('reads');
    expect(text).toContain('speaks');
    // The composition explainer.
    expect(text).toContain('A component is a SOURCE + a FACET');
    expect(text).toContain('one or both roles');
    expect(text).toContain('ABI 2');
});
