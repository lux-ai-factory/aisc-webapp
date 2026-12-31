// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import ReportPage from './ReportPage';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const project = vi.hoisted(() => ({ pid: 'p1' }));
vi.mock('../context/ProjectContext', () => ({
    useProject: () => ({
        projectUUID: project.pid,
        setProjectUUID: () => {},
        projectName: 'demo',
        setProjectName: () => {},
        fileUploadingPids: new Set<string>(),
        addFileUploadingPid: () => {},
        removeFileUploadingPid: () => {},
    }),
}));

const runs = [
    {
        pid: 'e1e1e1e1-1111-4111-8111-111111111111',
        status: 'Done',
        created_at: '2026-10-01T10:30:00Z',
        evaluation_plugins: [
            {
                name: 'ClassificationPerformancePlugin',
                display_name: 'Classification Performance',
                version: '0.3.0',
            },
            { name: 'RobustnessPlugin', display_name: 'Robustness', version: '0.1.0' },
        ],
    },
    { pid: 'e2e2e2e2-2222-4222-8222-222222222222', status: 'Running' },
];
const baseReports = [
    {
        pid: 'r1',
        project_id: 'p1',
        period: '2026-Q3',
        format: 'pdf',
        file_ref: 'x',
        status: 'generated',
        created_at: '2026-10-01',
    },
];
const baseLayouts = [
    {
        id: 'builtin-summary',
        name: 'Summary',
        description: 'One page.',
        blocks: [{ instance_id: 'b1', block_type: 'cover', options: {} }],
        show_index: false,
        numbering: true,
        revision: 0,
        built_in: true,
        look_id: null,
        look_name: 'Platform look',
    },
    {
        id: 'L1',
        name: 'Mine',
        description: 'My layout.',
        blocks: [
            { instance_id: 'b2', block_type: 'cover', options: {} },
            { instance_id: 'b3', block_type: 'chapter', options: { title: 'Intro' } },
        ],
        show_index: true,
        numbering: true,
        revision: 3,
        built_in: false,
        look_id: 'lk1',
        look_name: 'Brand look',
    },
];
const baseLooks = [
    {
        id: 'lk1',
        name: 'Brand look',
        font: 'inter',
        font_size_pt: 11,
        primary_color: '#000fdf',
        accent_color: '#ff007e',
        header_text: 'Header',
        footer_text: 'Footer',
        marking: 'internal',
        show_document_id: true,
        logo: null,
    },
];
const blockTypes = {
    groups: [
        {
            group: 'Document',
            types: [
                { type_id: 'cover', label: 'Cover', group: 'Document', options_schema: { properties: {} }, default_options: {} },
                {
                    type_id: 'chapter',
                    label: 'Chapter',
                    group: 'Document',
                    options_schema: { properties: { title: { type: 'string', label: 'Title' } } },
                    default_options: { title: 'Chapter' },
                },
            ],
        },
        {
            group: 'Results',
            types: [
                {
                    type_id: 'chart',
                    label: 'Chart',
                    group: 'Results',
                    options_schema: {
                        properties: { dataset: { type: 'string', enum: ['coverage_status'], label: 'Dataset' } },
                    },
                    default_options: { dataset: 'coverage_status' },
                },
            ],
        },
    ],
    max_blocks: 50,
};
const versions = [
    { pid: 'v1', project_id: 'p1', number: 1, name: 'v1', version: '', provider: 'aisc', description: '', created_at: '2026-01-01', created_by: '' },
];

function ok(json: unknown, status = 200) {
    return Promise.resolve({ ok: status < 300, status, json: async () => json });
}

interface Call {
    url: string;
    method: string;
    body: Record<string, unknown>;
}

function jsonBody(init?: RequestInit): Record<string, unknown> {
    return init?.body && typeof init.body === 'string'
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : {};
}

let container: HTMLElement;
let root: Root;
let calls: Call[];
let layouts: typeof baseLayouts;
let looks: typeof baseLooks;
let reports: typeof baseReports;
let settingsPayload: Record<string, unknown>;

function installFetch(extra?: (url: string, method: string, body: Record<string, unknown>) => Promise<unknown> | null) {
    vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string, init?: RequestInit) => {
            const method = init?.method ?? 'GET';
            const body = jsonBody(init);
            calls.push({ url, method, body });
            if (extra) {
                const custom = extra(url, method, body);
                if (custom) return custom;
            }
            if (method === 'POST' && url.endsWith('/reports/generate')) {
                const created = {
                    ...baseReports[0],
                    pid: 'r2',
                    period: String(body.period || 'Period'),
                    format: String(body.format || 'pdf'),
                    status: 'generated',
                    layout_id: (body.layout_id as string) ?? null,
                };
                reports = [created, ...reports];
                return ok(created);
            }
            if (method === 'POST' && url.endsWith('/preview')) {
                return ok({
                    html: '<!doctype html><html><body><h1>Preview</h1></body></html>',
                    outline: [],
                    layout: { id: 'builtin-summary', name: 'Summary', show_index: false, numbering: true },
                });
            }
            if (method === 'POST' && url.endsWith('/duplicate')) {
                return ok({ ...baseLayouts[1], id: 'L9', name: 'Mine (copy)', built_in: false });
            }
            if (method === 'POST' && url.endsWith('/report-layouts/import')) {
                return ok({ ...baseLayouts[1], id: 'L3', name: 'Imported layout' });
            }
            if (method === 'POST' && url.endsWith('/report-layouts')) {
                return ok({ ...baseLayouts[1], ...body, id: 'L2', revision: 1, built_in: false });
            }
            if (method === 'PUT' && url.includes('/report-layouts/')) {
                const id = url.split('/report-layouts/')[1];
                return ok({ ...baseLayouts[1], ...body, id, revision: 4, built_in: false });
            }
            if (method === 'DELETE' && url.includes('/report-layouts/')) {
                return Promise.resolve({ ok: true, status: 204, json: async () => undefined });
            }
            if (url.endsWith('/export') && url.includes('/report-layouts/')) {
                return ok({ format: 'aisc-report-layout', version: 1, name: 'Summary' });
            }
            if (method === 'POST' && url.endsWith('/report-looks/import')) {
                return ok({ ...baseLooks[0], id: 'lk9', name: 'Imported look' });
            }
            if (method === 'POST' && url.endsWith('/report-looks')) {
                const created = { ...baseLooks[0], ...body, id: 'lk2' };
                looks = [...looks, created as (typeof baseLooks)[number]];
                return ok(created);
            }
            if (method === 'PUT' && url.includes('/report-looks/')) {
                const id = url.split('/report-looks/')[1];
                return ok({ ...baseLooks[0], ...body, id });
            }
            if (method === 'DELETE' && url.includes('/report-looks/')) {
                return Promise.resolve({ ok: true, status: 204, json: async () => undefined });
            }
            if (url.endsWith('/export') && url.includes('/report-looks/')) {
                return ok({ format: 'aisc-report-look', version: 1, name: 'Brand look' });
            }
            if (url.includes('/reports/') && (url.endsWith('/pdf') || url.endsWith('/download'))) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    blob: async () => new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
                });
            }
            if (method === 'DELETE' && url.includes('/reports/')) {
                const id = url.split('/reports/')[1];
                reports = reports.filter((r) => r.pid !== id);
                return Promise.resolve({ ok: true, status: 204, json: async () => undefined });
            }
            if (method === 'PUT' && url.includes('/report-settings')) {
                settingsPayload = { ...body };
                return ok({ ...body, pid: 'p1' });
            }
            if (url.includes('/report-settings')) {
                return ok({ ...settingsPayload, pid: 'p1' });
            }
            if (url.endsWith('/report-layouts')) return ok(layouts);
            if (url.endsWith('/report-looks')) return ok(looks);
            if (url.endsWith('/report-block-types')) return ok(blockTypes);
            if (url.endsWith('/system-versions')) return ok(versions);
            if (url.endsWith('/projects/p1/evaluations')) return ok(runs);
            if (url.endsWith('/projects/p1/reports')) return ok(reports);
            return ok({});
        }),
    );
}

beforeEach(() => {
    project.pid = 'p1';
    calls = [];
    layouts = baseLayouts.map((l) => ({ ...l }));
    looks = baseLooks.map((l) => ({ ...l }));
    reports = baseReports.map((r) => ({ ...r }));
    settingsPayload = {
        default_format: 'pdf',
        default_sections: ['system'],
        report_title: 'Assess',
        subtitle: '',
        primary_color: '#000fdf',
        accent_color: '#ff007e',
        font: 'inter',
        font_size_pt: 11,
        header_text: '',
        footer_text: '',
        marking: 'none',
        show_document_id: false,
        logo: null,
    };
    installFetch();
    window.history.replaceState({}, '', '/');
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:mock'), configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.spyOn(window, 'open').mockImplementation(() => null);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

async function flush(times = 3) {
    for (let i = 0; i < times; i += 1) {
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
    }
}

async function renderPage() {
    await act(async () => {
        root.render(<ReportPage />);
    });
    await flush(4);
}

const buttons = () => Array.from(document.body.querySelectorAll('button'));
const buttonsWithText = (text: string) =>
    buttons().filter((b) => (b.textContent ?? '').includes(text));
const buttonIn = (el: ParentNode, text: string) =>
    Array.from(el.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim().includes(text));

async function click(el: Element | undefined | null) {
    expect(el, 'element to click').toBeTruthy();
    await act(async () => {
        (el as HTMLElement).click();
    });
    await flush(3);
}

function setInputValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
    const proto =
        el instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : el instanceof HTMLSelectElement
              ? HTMLSelectElement.prototype
              : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    if (!(el instanceof HTMLSelectElement)) el.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('ReportPage', () => {
    it('shows past reports as cards without the inline form', async () => {
        await renderPage();
        const text = document.body.textContent ?? '';
        expect(text).toContain('Report');
        expect(text).toContain('2026-Q3');
        expect(text).toContain('PDF');
        // evaluations/sections live in the generate dialog, not the main page
        expect(text).not.toContain('Evaluations');
        expect(text).not.toContain('Sections');
    });

    it('lists the built-in and the project layouts', async () => {
        await renderPage();
        const text = document.body.textContent ?? '';
        expect(text).toContain('Report layouts');
        expect(text).toContain('Summary');
        expect(text).toContain('Built-in');
        expect(text).toContain('Mine');
        expect(text).toContain('Revision 3');
        expect(text).toContain('Brand look');
    });

    it('loads each project its own report fields', async () => {
        let releaseP2: (() => void) | null = null;
        installFetch((url) => {
            if (url.includes('/projects/p2/report-settings')) {
                return new Promise((resolve) => {
                    releaseP2 = () =>
                        resolve({
                            ok: true,
                            status: 200,
                            json: async () => ({
                                ...settingsPayload,
                                report_title: 'P2 title',
                            }),
                        });
                });
            }
            if (url.includes('/projects/p1/report-settings')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({ ...settingsPayload, report_title: 'P1 title' }),
                });
            }
            if (url.endsWith('/projects/p2/reports')) {
                return Promise.resolve({ ok: true, status: 200, json: async () => [] });
            }
            return null;
        });
        await renderPage();
        await click(buttonsWithText('Generate')[0]);
        const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
        expect(dialog.querySelector('input[value="P1 title"]')).toBeTruthy();

        project.pid = 'p2';
        await act(async () => {
            root.render(<ReportPage />);
        });
        await flush(2);
        // p2 is still loading: p1's fields must not be reused (or saved under p2)
        expect(document.body.textContent ?? '').not.toContain('P1 title');

        await act(async () => {
            releaseP2!();
        });
        await flush(3);
        const dialog2 = document.querySelector('[role="dialog"]') as HTMLElement;
        expect(dialog2.querySelector('input[value="P2 title"]')).toBeTruthy();
    });

    it('offers only completed evaluations in the dialog and shows the report version chip', async () => {
        const doneRun = { pid: 'e1e1e1e1-1111-4111-8111-111111111111', status: 'Done', created_at: '2026-10-01T10:30:00Z', evaluation_plugins: [{ name: 'RobustnessPlugin', display_name: 'Robustness', version: '0.1.0' }] };
        const busyRun = { pid: 'e2e2e2e2-2222-4222-8222-222222222222', status: 'Running' };
        const versionedReport = { ...baseReports[0], version: 3 };
        installFetch((url) => {
            if (url.endsWith('/projects/p1/evaluations')) return Promise.resolve({ ok: true, status: 200, json: async () => [doneRun, busyRun] });
            if (url.endsWith('/projects/p1/reports')) return Promise.resolve({ ok: true, status: 200, json: async () => [versionedReport] });
            return null;
        });
        await renderPage();
        await click(buttonsWithText('Generate')[0]);
        const text = document.body.textContent ?? '';
        // the completed run is offered, the still-running one is not
        expect(text).toContain('Robustness');
        expect(text).not.toContain('Runner');
        expect(text).not.toContain('e2e2e2e2');
        // the report card carries its per-project version chip
        expect(text).toContain('v3');
    });

    it('generates from the dialog with picked evaluations, sections, layout and version', async () => {
        await renderPage();
        await click(buttonsWithText('Generate')[0]);
        expect(document.body.textContent ?? '').toContain('Generate report');
        // the evaluation list names the executed plugins, not the UUID
        expect(document.body.textContent ?? '').toContain('Classification Performance');
        expect(document.body.textContent ?? '').toContain('Robustness');
        expect(document.body.textContent ?? '').not.toContain('e1e1e1e1');
        const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
        expect(dialog.querySelector('input[placeholder="AI system assessment report"]')).toBeTruthy();
        await click(Array.from(dialog.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === 'Generate'));

        const putIndex = calls.findIndex(
            (c) => c.url.includes('/report-settings') && c.method === 'PUT',
        );
        const postIndex = calls.findIndex(
            (c) => c.url.endsWith('/reports/generate') && c.method === 'POST',
        );
        expect(putIndex).toBeGreaterThan(-1);
        expect(postIndex).toBeGreaterThan(-1);
        // the form's values are saved before the report is generated
        expect(putIndex).toBeLessThan(postIndex);
        const body = calls[postIndex]!.body;
        expect(body).toHaveProperty('evaluation_pids');
        expect(body).toHaveProperty('sections', ['system']);
        expect(body).toHaveProperty('format', 'pdf');
        expect(body).toHaveProperty('layout_id', 'builtin-summary');
        expect(body).toHaveProperty('version_pid', 'v1');
    });

    it('previews the selected layout as HTML', async () => {
        await renderPage();
        const row = document.querySelector('[data-testid="layout-L1"]')!;
        await click(buttonIn(row, 'Open'));
        await flush(4);
        expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/report-layouts/L1/preview'))).toBe(true);
        const frame = document.querySelector('[data-testid="report-preview"]') as HTMLIFrameElement;
        expect(frame).toBeTruthy();
        expect(frame.getAttribute('srcdoc')).toContain('Preview');
    });

    it('opens the editor for a project layout and can reorder its blocks', async () => {
        await renderPage();
        const row = document.querySelector('[data-testid="layout-L1"]')!;
        await click(buttonIn(row, 'Open'));
        await flush(4);
        const outline = document.body.querySelector('[data-testid="block-outline"]');
        expect(outline).toBeTruthy();
        expect(outline!.querySelectorAll('[data-testid^="block-"]').length).toBe(2);
        const down = Array.from(outline!.querySelectorAll('button')).find((b) =>
            (b.getAttribute('aria-label') ?? '') === 'Move down',
        );
        await click(down);
        const first = outline!.querySelector('[data-testid="block-0"]');
        expect(first!.textContent ?? '').toContain('Chapter');
    });

    it('creates a new layout from the palette', async () => {
        await renderPage();
        await click(buttonsWithText('Create layout')[0]);
        await flush(3);
        expect(document.querySelector('[data-testid="guided-report-editor"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="block-outline"]')!.querySelectorAll('[data-testid^="block-"]').length).toBe(1);
        const editor = document.querySelector('[data-testid="guided-report-editor"]')!;
        await click(buttonIn(editor, 'Create layout'));
        await flush(4);
        const post = calls.find((c) => c.method === 'POST' && c.url.endsWith('/report-layouts'));
        expect(post).toBeTruthy();
        expect(post!.body).toHaveProperty('name', 'New layout');
        expect((post!.body.blocks as unknown[]).length).toBe(1);
    });

    it('saves edited customisation before generating', async () => {
        await renderPage();
        await click(buttonsWithText('Generate')[0]);
        const title = document.body.querySelector(
            'input[placeholder="AI system assessment report"]',
        ) as HTMLInputElement | null;
        expect(title).toBeTruthy();
        await act(async () => {
            setInputValue(title!, 'Quarterly report');
        });
        const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
        await click(Array.from(dialog.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === 'Generate'));
        const put = calls.find(
            (c) => c.url.includes('/report-settings') && c.method === 'PUT',
        );
        expect(put).toBeTruthy();
        expect(put!.body).toMatchObject({
            report_title: 'Quarterly report',
            default_format: 'pdf',
        });
        expect(calls.some((c) => c.url.includes('/reports/generate') && c.method === 'POST')).toBe(true);
    });

    it('deletes a report after confirmation', async () => {
        await renderPage();
        const del = document.body.querySelector(
            'button[aria-label="Delete 2026-Q3"]',
        ) as HTMLButtonElement | null;
        expect(del).toBeTruthy();
        await click(del);
        const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
        expect(dialog.textContent ?? '').toContain('Delete report');
        expect(dialog.textContent ?? '').toContain('cannot be undone');

        const confirm = Array.from(dialog.querySelectorAll('button')).find(
            (b) => (b.textContent ?? '').trim() === 'Delete',
        );
        await click(confirm);
        await flush(4);

        const call = calls.find((c) => c.method === 'DELETE' && c.url.includes('/reports/'));
        expect(call?.url).toContain(`/projects/p1/reports/${baseReports[0].pid}`);
        expect(document.body.textContent ?? '').not.toContain('2026-Q3');
    });

    it('shows a pending card (no download) with chips for the chosen evaluations', async () => {
        const pending = {
            ...baseReports[0],
            period: 'P9',
            status: 'pending',
            evaluations: [
                { pid: 'e1e1e1e1-1111-4111-8111-111111111111', status: 'Done', task: 'classification' },
            ],
        };
        installFetch((url) => {
            if (url.endsWith('/projects/p1/reports')) {
                return Promise.resolve({ ok: true, status: 200, json: async () => [pending] });
            }
            return null;
        });
        await renderPage();
        const text = document.body.textContent ?? '';
        expect(text).toContain('Generating');
        // a pending report cannot be downloaded or opened yet
        const card = document.querySelector('[data-testid="report-card-r1"]') as HTMLElement;
        expect(card).toBeTruthy();
        expect((buttonIn(card, 'Open') as HTMLButtonElement).disabled).toBe(true);
        expect((buttonIn(card, 'Download PDF') as HTMLButtonElement).disabled).toBe(true);
        expect(card.querySelector('button[aria-label="Download PDF P9"]')).toBeTruthy();
        // the card carries a chip per selected evaluation (short pid)
        expect(text).toContain('#e1e1e1e1');
    });

    it('exposes report looks CRUD, export and import from classic', async () => {
        await renderPage();
        await click(buttonsWithText('Report looks')[0]);
        await flush(3);
        expect(document.querySelector('[data-testid="look-card-lk1"]')).toBeTruthy();
        expect(document.body.textContent ?? '').toContain('Brand look');
        expect(document.body.textContent ?? '').toContain('Inter');

        // Export
        await click(buttonIn(document.querySelector('[data-testid="look-card-lk1"]')!, 'Export'));
        expect(calls.some((c) => c.url.endsWith('/report-looks/lk1/export'))).toBe(true);

        // Create
        await click(buttonsWithText('Create look')[0]);
        await flush(2);
        const editor = document.querySelector('[aria-label="Look editor"]') as HTMLElement;
        expect(editor).toBeTruthy();
        await act(async () => {
            setInputValue(editor.querySelector('input') as HTMLInputElement, 'New look');
        });
        await click(buttonIn(editor, 'Create look'));
        await flush(4);
        const create = calls.find((c) => c.method === 'POST' && c.url.endsWith('/report-looks'));
        expect(create).toBeTruthy();
        expect(create!.body).toMatchObject({ name: 'New look', font: 'inter', marking: 'none' });

        // Edit existing
        const card = document.querySelector('[data-testid="look-card-lk1"]') as HTMLElement;
        await click(buttonIn(card, 'Edit'));
        await flush(2);
        const editor2 = document.querySelector('[aria-label="Look editor"]') as HTMLElement;
        await act(async () => {
            setInputValue(editor2.querySelector('input') as HTMLInputElement, 'Brand look 2');
        });
        await click(buttonIn(editor2, 'Save changes'));
        await flush(4);
        const update = calls.find((c) => c.method === 'PUT' && c.url.endsWith('/report-looks/lk1'));
        expect(update).toBeTruthy();
        expect(update!.body).toMatchObject({ name: 'Brand look 2' });

        // Delete with confirmation
        await click(buttonIn(document.querySelector('[data-testid="look-card-lk1"]')!, 'Delete'));
        await flush(2);
        const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
        await click(Array.from(dialog.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === 'Delete'));
        await flush(4);
        expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/report-looks/lk1'))).toBe(true);

        // Import
        const input = document.querySelector('input[aria-label="Import look from file"]') as HTMLInputElement;
        const file = new File([JSON.stringify({ format: 'aisc-report-look', version: 1, name: 'Imported look' })], 'look.json', {
            type: 'application/json',
        });
        Object.defineProperty(input, 'files', { value: [file], configurable: true });
        await act(async () => {
            input.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await flush(6);
        const imported = calls.find((c) => c.method === 'POST' && c.url.endsWith('/report-looks/import'));
        expect(imported).toBeTruthy();
        expect(imported!.body).toMatchObject({ format: 'aisc-report-look', name: 'Imported look' });
    });

    it('exposes layout export/import, generate-and-download PDF/DOCX and report downloads from classic', async () => {
        await renderPage();
        const row = document.querySelector('[data-testid="layout-builtin-summary"]')!;
        await click(buttonIn(row, 'Export'));
        expect(calls.some((c) => c.url.endsWith('/report-layouts/builtin-summary/export'))).toBe(true);

        const input = document.querySelector('input[aria-label="Import layout from file"]') as HTMLInputElement;
        const file = new File([JSON.stringify({ format: 'aisc-report-layout', blocks: [] })], 'layout.json', {
            type: 'application/json',
        });
        Object.defineProperty(input, 'files', { value: [file], configurable: true });
        await act(async () => {
            input.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await flush(6);
        expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/report-layouts/import'))).toBe(true);
        expect(document.querySelector('[data-testid="guided-report-editor"]')).toBeTruthy();

        // Open a project layout and generate+download PDF, then Word.
        await click(buttonsWithText('← Report layouts')[0]);
        await flush(2);
        await click(buttonIn(document.querySelector('[data-testid="layout-L1"]')!, 'Open'));
        await flush(4);
        await click(buttonsWithText('Generate and download PDF')[0]);
        await flush(8);
        expect(calls.filter((c) => c.method === 'POST' && c.url.endsWith('/reports/generate')).pop()!.body).toMatchObject({
            format: 'pdf',
            layout_id: 'L1',
        });
        expect(calls.some((c) => c.url.endsWith('/reports/r2/pdf'))).toBe(true);
        await click(buttonsWithText('Generate and download Word')[0]);
        await flush(8);
        expect(calls.filter((c) => c.method === 'POST' && c.url.endsWith('/reports/generate')).pop()!.body).toMatchObject({
            format: 'docx',
            layout_id: 'L1',
        });
        expect(calls.some((c) => c.url.endsWith('/reports/r2/download'))).toBe(true);

        // Report history supports direct PDF download as well as the primary format.
        await click(buttonsWithText('← Report layouts')[0]);
        await flush(3);
        const card = document.querySelector('[data-testid="report-card-r1"]') as HTMLElement;
        expect(card).toBeTruthy();
        await click(buttonIn(card, 'Download PDF'));
        await flush(3);
        expect(calls.some((c) => c.url.endsWith('/reports/r1/pdf'))).toBe(true);
    });
});

describe('ReportPage interface composition', () => {
    it('is the shared feature page (interfaces wrap it with presentation only)', async () => {
        await renderPage();
        expect(document.querySelector('[data-testid="report-page"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="guided-report-page"]')).toBeNull();
        expect(document.body.textContent ?? '').toContain('Report');
    });
});
