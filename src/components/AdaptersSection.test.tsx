// @vitest-environment jsdom
// The Adapters section (ADR 0016): grouped by PACKAGE, then by CLASS. Each class
// entry is named by its class (the label is a subtitle), carries its role tags
// (Source/Reader/Translator) and, when it fills both roles, shows its Source part
// and its facet part separated and labelled.
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AdaptersSection, {
    adapterRows, adapterPackages, adapterRoles, roleOf,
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
                adapters: [
                    // A composite (source + reader) and a pure reader + translator,
                    // so we can check the within-package role ordering.
                    KAGGLE,
                    { id: 'arrow', label: 'Arrow', kind: 'data', roles: ['reader'], class: 'ArrowDataAdapter', reads: ['arrow'], produces: ['table'], source: 'local', package: 'aisc-plugin-example', package_version: '0.3.1', config_schema: { type: 'object', properties: {} } },
                    { id: 'agent-poll', label: 'Agent poll', kind: 'endpoint', roles: ['endpoint'], class: 'AgentPollAdapter', speaks: 'agent', serves: ['openai-chat'], source: 'local', package: 'aisc-plugin-example', package_version: '0.3.1', config_schema: { type: 'object', properties: {} } },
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

it('orders each package\'s classes by role: source → reader → translator, then class', () => {
    const rows = adapterRows(CATALOGUE as never);
    // Builtin: http (source) before csv (reader) before openai (translator).
    // Local: kaggle (source+reader, ordered by its source role) before arrow
    // (reader) before agent-poll (translator).
    expect(rows.map(r => r.className)).toEqual([
        'HttpSourceAdapter', 'CsvDataAdapter', 'OpenAiEndpointAdapter',
        'KaggleAdapter', 'ArrowDataAdapter', 'AgentPollAdapter',
    ]);
});

it('orders a source+reader composite with the sources', () => {
    const rows = adapterRows(CATALOGUE as never);
    const kaggle = rows.findIndex(r => r.className === 'KaggleAdapter');
    const arrow = rows.findIndex(r => r.className === 'ArrowDataAdapter');
    // The composite (source + reader) sorts with the sources, before the reader.
    expect(kaggle).toBeGreaterThanOrEqual(0);
    expect(kaggle).toBeLessThan(arrow);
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

it('groups the catalogue by package, then classes by role', () => {
    const groups = adapterPackages(adapterRows(CATALOGUE as never));
    expect(groups.map(g => g.packageName)).toEqual(['aisc-plugin-interface', 'aisc-plugin-example']);
    // Within a package, source → reader → translator, then class.
    expect(groups[0].rows.map(r => r.className)).toEqual(['HttpSourceAdapter', 'CsvDataAdapter', 'OpenAiEndpointAdapter']);
    // The source+reader composite (kaggle) sorts with the sources, before the reader.
    expect(groups[1].rows.map(r => r.className)).toEqual(['KaggleAdapter', 'ArrowDataAdapter', 'AgentPollAdapter']);
});

it('classifies the three adapter roles', () => {
    expect(roleOf('data')).toBe('reader');
    expect(roleOf('endpoint')).toBe('endpoint');
    expect(roleOf('source')).toBe('source');
    expect(roleOf(undefined)).toBe('reader');
    expect(adapterRoles(KAGGLE as never)).toEqual(['source', 'reader']);
});

it('renders by package then class, with role tags and the composite split', async () => {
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
    // One card per package (name + version).
    expect(text).toContain('aisc-plugin-interface');
    expect(text).toContain('v0.8.0');
    expect(text).toContain('aisc-plugin-example');
    expect(text).toContain('v0.3.1');
    // Entries are named by the class, with the label as a subtitle.
    expect(text).toContain('CsvDataAdapter');
    expect(text).toContain('CSV');
    expect(text).toContain('KaggleAdapter');
    expect(text).toContain('Kaggle dataset');
    expect(text).toContain('OpenAiEndpointAdapter');
    // Role tags.
    expect(text).toContain('Source');
    expect(text).toContain('Reader');
    expect(text).toContain('Translator');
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
