// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import GuidedReportPage from './GuidedReportPage';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../../../context/ProjectContext', () => ({
    useProject: () => ({
        projectUUID: 'p1',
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
            { name: 'ClassificationPerformancePlugin', display_name: 'Classification Performance', version: '0.3.0' },
        ],
    },
    { pid: 'e2e2e2e2-2222-4222-8222-222222222222', status: 'Running' },
];

const versions = [
    { pid: 'v1', project_id: 'p1', number: 1, name: 'v1', version: '', provider: 'aisc', description: '', created_at: '2026-01-01', created_by: '' },
];

const blockTypes = {
    groups: [
        {
            group: 'Document',
            types: [
                { type_id: 'cover', label: 'Cover', group: 'Document', options_schema: { properties: {} }, default_options: {} },
                { type_id: 'chapter', label: 'Chapter', group: 'Document', options_schema: { properties: { title: { type: 'string', label: 'Title' } } }, default_options: { title: 'Chapter' } },
            ],
        },
        {
            group: 'Results',
            types: [
                { type_id: 'chart', label: 'Chart', group: 'Results', options_schema: { properties: { dataset: { type: 'string', enum: ['coverage_status'], label: 'Dataset' }, include_empty: { type: 'boolean', label: 'Include empty' } } }, default_options: { dataset: 'coverage_status', include_empty: false } },
            ],
        },
    ],
    max_blocks: 50,
};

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

const baseReports = [
    {
        pid: 'r1',
        project_id: 'p1',
        period: '2026-Q3',
        version: 1,
        format: 'pdf',
        file_ref: 'x',
        status: 'generated',
        created_at: '2026-10-01T10:00:00Z',
    },
];

interface Call {
    url: string;
    method: string;
    body: Record<string, unknown>;
}

let container: HTMLElement;
let root: Root;
let calls: Call[];
let layouts: typeof baseLayouts;
let looks: typeof baseLooks;
let reports: typeof baseReports;

function ok(json: unknown, status = 200) {
    return Promise.resolve({ ok: status < 300, status, json: async () => json });
}

function jsonBody(init?: RequestInit): Record<string, unknown> {
    return init?.body && typeof init.body === 'string'
        ? (JSON.parse(init.body) as Record<string, unknown>)
        : {};
}

function installFetch(settingsOverride: Record<string, unknown> = {}) {
    vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string, init?: RequestInit) => {
            const method = init?.method ?? 'GET';
            const body = jsonBody(init);
            calls.push({ url, method, body });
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
                    layout: { id: 'course', name: 'Preview', show_index: true, numbering: true },
                });
            }
            if (method === 'POST' && url.endsWith('/duplicate')) {
                return ok({
                    ...baseLayouts[1],
                    id: 'L9',
                    name: 'Mine (copy)',
                    revision: 1,
                    look_id: 'lk1',
                    look_name: 'Brand look',
                });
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
            if (url.includes('/reports/r') && (url.endsWith('/pdf') || url.endsWith('/download'))) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    blob: async () => new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
                });
            }
            if (method === 'DELETE' && url.includes('/reports/')) {
                return Promise.resolve({ ok: true, status: 204, json: async () => undefined });
            }
            if (method === 'PUT' && url.includes('/report-settings')) {
                return ok({ ...(body as object), pid: 'p1' });
            }
            if (url.includes('/report-settings')) {
                return ok({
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
                    ...settingsOverride,
                });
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
    calls = [];
    layouts = baseLayouts.map((l) => ({ ...l }));
    looks = baseLooks.map((l) => ({ ...l }));
    reports = baseReports.map((r) => ({ ...r }));
    installFetch();
    window.history.replaceState({}, '', '/');
    if (!URL.createObjectURL) {
        Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:mock'), configurable: true });
    }
    if (!URL.revokeObjectURL) {
        Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    }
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
        root.render(<GuidedReportPage />);
    });
    await flush(4);
}

const buttons = () => Array.from(document.body.querySelectorAll('button'));
const buttonWithText = (text: string) =>
    buttons().find((b) => (b.textContent ?? '').trim().includes(text));
const buttonIn = (el: ParentNode, text: string) =>
    Array.from(el.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim().includes(text));
function fieldSelect(scope: ParentNode, label: string): HTMLSelectElement {
    const field = Array.from(scope.querySelectorAll('label.guided-report-field')).find(
        (l) => (l.querySelector('span')?.textContent ?? '').trim() === label,
    );
    if (!field) throw new Error(`field not found: ${label}`);
    const select = field.querySelector('select');
    if (!select) throw new Error(`select not found in field: ${label}`);
    return select;
}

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

describe('GuidedReportPage', () => {
    it('renders the direct guided page with built-in and project layouts and export', async () => {
        await renderPage();
        const text = document.body.textContent ?? '';
        expect(document.querySelector('[data-testid="guided-report-page"]')).toBeTruthy();
        expect(document.querySelector('.assessment-embed')).toBeNull();
        expect(document.querySelector('.leftbar-embedded')).toBeNull();
        expect(text).toContain('Step 4 · Report');
        expect(text).toContain('Report layouts of demo');
        expect(text).toContain('Summary');
        expect(text).toContain('Built-in');
        expect(text).toContain('Mine');
        expect(text).toContain('Revision 3');
        expect(text).toContain('Brand look');

        // built-in first and has no Delete; project layout has Delete
        const builtInRow = document.querySelector('[data-testid="layout-builtin-summary"]')!;
        const projectRow = document.querySelector('[data-testid="layout-L1"]')!;
        expect(buttonIn(builtInRow, 'Delete')).toBeFalsy();
        expect(buttonIn(projectRow, 'Delete')).toBeTruthy();

        await click(buttonIn(builtInRow, 'Export'));
        expect(calls.some((c) => c.url.endsWith('/report-layouts/builtin-summary/export'))).toBe(true);
    });

    it('duplicates a layout, opens the copy in the editor and loads its preview immediately', async () => {
        await renderPage();
        const row = document.querySelector('[data-testid="layout-builtin-summary"]')!;
        await click(buttonIn(row, 'Duplicate'));
        await flush(4);
        expect(calls.some((c) => c.url.endsWith('/report-layouts/builtin-summary/duplicate'))).toBe(true);
        const previewCall = calls.find((c) => c.url.endsWith('/report-layouts/L9/preview'));
        expect(previewCall).toBeTruthy();
        expect(document.querySelector('[data-testid="guided-report-editor"]')).toBeTruthy();
        const frame = document.querySelector('[data-testid="report-preview"]') as HTMLIFrameElement | null;
        expect(frame).toBeTruthy();
        expect(frame!.getAttribute('srcdoc')).toContain('Preview');
        expect((document.body.querySelector('input') as HTMLInputElement).value).toBe('Mine (copy)');
    });

    it('imports a layout JSON file and opens it in the editor with preview', async () => {
        await renderPage();
        const input = document.querySelector('input[aria-label="Import layout from file"]') as HTMLInputElement;
        expect(input).toBeTruthy();
        const file = new File([JSON.stringify({ format: 'aisc-report-layout', blocks: [] })], 'layout.json', {
            type: 'application/json',
        });
        Object.defineProperty(input, 'files', { value: [file], configurable: true });
        await act(async () => {
            input.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await flush(6);
        const importCall = calls.find((c) => c.url.endsWith('/report-layouts/import') && c.method === 'POST');
        expect(importCall).toBeTruthy();
        expect(importCall!.body).toMatchObject({ format: 'aisc-report-layout' });
        expect(calls.some((c) => c.url.endsWith('/report-layouts/L3/preview'))).toBe(true);
        expect(document.querySelector('[data-testid="guided-report-editor"]')).toBeTruthy();
        expect(document.body.textContent ?? '').toContain('Imported layout');
    });

    it('edits blocks in the editor, saves the selected look and previews draft blocks', async () => {
        await renderPage();
        const row = document.querySelector('[data-testid="layout-L1"]')!;
        await click(buttonIn(row, 'Open'));
        await flush(4);
        const outline = document.querySelector('[data-testid="block-outline"]')!;
        expect(outline.querySelectorAll('[data-testid^="block-"]').length).toBe(2);

        const palette = document.querySelector('[data-testid="section-palette"]')!;
        await click(buttonIn(palette, 'Chart'));
        expect(outline.querySelectorAll('[data-testid^="block-"]').length).toBe(3);

        // move the Chapter down then back up
        const chapter = outline.querySelector('[data-testid="block-1"]')!;
        await click(chapter.querySelector('button[aria-label="Move down"]'));
        expect(outline.querySelector('[data-testid="block-2"]')!.textContent).toContain('Chapter');
        await click(outline.querySelector('[data-testid="block-2"] button[aria-label="Move up"]'));

        // change the look select
        const lookSelect = Array.from(document.body.querySelectorAll('select')).find((s) =>
            Array.from(s.options).some((o) => o.textContent === 'Brand look'),
        ) as HTMLSelectElement;
        expect(lookSelect).toBeTruthy();

        await click(buttonWithText('Save'));
        await flush(4);
        const put = calls.find((c) => c.method === 'PUT' && c.url.endsWith('/report-layouts/L1'));
        expect(put).toBeTruthy();
        expect(put!.body).toMatchObject({ name: 'Mine', look_id: 'lk1', show_index: true, numbering: true });
        expect((put!.body.blocks as unknown[]).length).toBe(3);

        await click(buttonWithText('Preview'));
        await flush(3);
        const preview = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/preview')).pop();
        expect(preview).toBeTruthy();
        expect(preview!.body).toMatchObject({ look_id: 'lk1', version_pid: 'v1' });
        expect(Array.isArray(preview!.body.blocks)).toBe(true);
        const frame = document.querySelector('[data-testid="report-preview"]') as HTMLIFrameElement;
        expect(frame.getAttribute('srcdoc')).toContain('Preview');
    });

    it('creates a new layout with the cover default and selected look', async () => {
        await renderPage();
        await click(buttonWithText('Create layout'));
        await flush(3);
        expect(document.querySelector('[data-testid="guided-report-editor"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="block-outline"]')!.querySelectorAll('[data-testid^="block-"]').length).toBe(1);
        const lookSelect = Array.from(document.body.querySelectorAll('select')).find((s) =>
            Array.from(s.options).some((o) => o.textContent === 'Brand look'),
        ) as HTMLSelectElement;
        await act(async () => {
            setInputValue(lookSelect, 'lk1');
        });
        await click(buttonIn(document.querySelector('[data-testid="guided-report-editor"]')!, 'Create layout'));
        await flush(4);
        const post = calls.find((c) => c.method === 'POST' && c.url.endsWith('/report-layouts'));
        expect(post).toBeTruthy();
        expect(post!.body).toMatchObject({ name: 'New layout', look_id: 'lk1' });
        expect((post!.body.blocks as unknown[]).length).toBe(1);
    });

    it('creates, updates, exports, imports and deletes report looks', async () => {
        await renderPage();
        await click(buttonWithText('Report looks'));
        await flush(2);
        expect(document.querySelector('[data-testid="look-card-lk1"]')).toBeTruthy();
        expect(document.body.textContent ?? '').toContain('Brand look');
        expect(document.body.textContent ?? '').toContain('Inter');

        // Export
        await click(buttonIn(document.querySelector('[data-testid="look-card-lk1"]')!, 'Export'));
        expect(calls.some((c) => c.url.endsWith('/report-looks/lk1/export'))).toBe(true);

        // Create
        await click(buttonWithText('Create look'));
        await flush(2);
        const editor = document.querySelector('[aria-label="Look editor"]') as HTMLElement;
        expect(editor).toBeTruthy();
        const nameInput = editor.querySelector('input') as HTMLInputElement;
        await act(async () => {
            setInputValue(nameInput, 'New look');
        });
        await click(buttonIn(editor, 'Create look'));
        await flush(4);
        const create = calls.find((c) => c.method === 'POST' && c.url.endsWith('/report-looks'));
        expect(create).toBeTruthy();
        expect(create!.body).toMatchObject({
            name: 'New look',
            font: 'inter',
            font_size_pt: 10,
            primary_color: '#000fdf',
            accent_color: '#ff007e',
            marking: 'none',
            show_document_id: false,
            logo: null,
        });

        // Edit existing
        const card = document.querySelector('[data-testid="look-card-lk1"]') as HTMLElement;
        await click(buttonIn(card, 'Edit'));
        await flush(2);
        const editor2 = document.querySelector('[aria-label="Look editor"]') as HTMLElement;
        const name2 = editor2.querySelector('input') as HTMLInputElement;
        await act(async () => {
            setInputValue(name2, 'Brand look 2');
        });
        await click(buttonIn(editor2, 'Save changes'));
        await flush(4);
        const update = calls.find((c) => c.method === 'PUT' && c.url.endsWith('/report-looks/lk1'));
        expect(update).toBeTruthy();
        expect(update!.body).toMatchObject({ name: 'Brand look 2' });

        // Delete with confirmation
        await click(buttonIn(document.querySelector('[data-testid="look-card-lk1"]')!, 'Delete'));
        await flush(2);
        const dialogDelete = Array.from(document.querySelectorAll('[role="dialog"] button')).find(
            (b) => (b.textContent ?? '').trim() === 'Delete',
        );
        await click(dialogDelete);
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

    it('generates a PDF report from the dialog and opens/downloads through the PDF endpoint', async () => {
        await renderPage();
        await click(buttonWithText('Generate report'));
        await flush(3);
        const dialogText = document.body.textContent ?? '';
        expect(dialogText).toContain('Generate report');
        expect(dialogText).toContain('Classification Performance');
        expect(dialogText).not.toContain('e2e2e2e2');

        const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
        expect(dialog).toBeTruthy();
        const generateBtn = Array.from(dialog.querySelectorAll('button')).find(
            (b) => (b.textContent ?? '').trim() === 'Generate',
        );
        await click(generateBtn);
        await flush(5);
        // The project's report settings are saved from the shared customisation form
        // before generating, and the report uses those saved defaults.
        const putIndex = calls.findIndex((c) => c.method === 'PUT' && c.url.includes('/report-settings'));
        const genIndex = calls.findIndex((c) => c.method === 'POST' && c.url.endsWith('/reports/generate'));
        expect(putIndex).toBeGreaterThan(-1);
        expect(genIndex).toBeGreaterThan(putIndex);
        expect(calls[putIndex]!.body).toMatchObject({
            default_format: 'pdf',
            default_sections: ['system'],
            report_title: 'Assess',
        });
        expect(calls[genIndex]!.body).toMatchObject({
            format: 'pdf',
            sections: ['system'],
            layout_id: 'builtin-summary',
            look_id: '',
            version_pid: 'v1',
        });
        expect(document.body.textContent ?? '').toContain('2026-Q3');

        // Download PDF hits /pdf
        const card = document.querySelector('[data-testid="report-card-r1"]') as HTMLElement;
        expect(card).toBeTruthy();
        await click(buttonIn(card, 'Download PDF'));
        await flush(3);
        expect(calls.some((c) => c.url.endsWith('/reports/r1/pdf'))).toBe(true);

        // Open hits /pdf and window.open
        await click(buttonIn(card, 'Open'));
        await flush(3);
        expect(window.open).toHaveBeenCalled();
        expect(calls.filter((c) => c.url.endsWith('/reports/r1/pdf')).length).toBeGreaterThanOrEqual(2);
    });

    it('shows a Look dropdown alongside the shared ReportSettings customisation, follows/resets with layout, and posts platform or selected look', async () => {
        await renderPage();
        const row = document.querySelector('[data-testid="layout-L1"]')!;
        await click(buttonIn(row, 'Open'));
        await flush(4);
        await click(buttonWithText('Generate report'));
        await flush(3);

        const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
        expect(dialog).toBeTruthy();
        const dialogText = dialog.textContent ?? '';
        expect(dialogText).toContain('Period & look');
        expect(dialogText).toContain('Platform look');
        expect(dialogText).toContain('Brand look');
        // Guided exposes the same project ReportSettings form as classic: title,
        // colours, logo/marking, default format and sections, saved on generate.
        expect(dialogText).toContain('Customisation');
        expect(dialogText).toContain('Format and sections');
        expect(dialogText).toContain('Report title');
        expect(dialogText).toContain('Primary colour');
        expect(dialogText).toContain('Show document id');
        expect(dialog.querySelector('input[value="Assess"]')).toBeTruthy();

        const layoutSelect = fieldSelect(dialog, 'Layout');
        const lookSelect = fieldSelect(dialog, 'Look');
        expect(Array.from(lookSelect.options).map((o) => [o.value, o.textContent])).toEqual([
            ['', 'Platform look'],
            ['lk1', 'Brand look'],
        ]);
        // Opening from layout L1 defaults the modal look to L1's look_id.
        expect(layoutSelect.value).toBe('L1');
        expect(lookSelect.value).toBe('lk1');

        // Changing layout resets the look to that layout's look (built-in has none).
        setInputValue(layoutSelect, 'builtin-summary');
        await flush(2);
        expect(fieldSelect(dialog, 'Layout').value).toBe('builtin-summary');
        expect(fieldSelect(dialog, 'Look').value).toBe('');
        setInputValue(fieldSelect(dialog, 'Layout'), 'L1');
        await flush(2);
        expect(fieldSelect(dialog, 'Look').value).toBe('lk1');

        // Explicit Platform look sends look_id: "" and saves the settings before generating.
        setInputValue(fieldSelect(dialog, 'Look'), '');
        await flush(2);
        const generateBtn = Array.from(dialog.querySelectorAll('button')).find(
            (b) => (b.textContent ?? '').trim() === 'Generate',
        );
        await click(generateBtn);
        await flush(5);
        let gens = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/reports/generate'));
        expect(gens.length).toBe(1);
        expect(gens[0]!.body).toMatchObject({ layout_id: 'L1', look_id: '' });
        expect(calls.some((c) => c.method === 'PUT' && c.url.includes('/report-settings'))).toBe(true);

        // Reopen: default follows L1's look; switch to built-in then choose a look.
        await click(buttonWithText('Generate report'));
        await flush(3);
        const dialog2 = document.querySelector('[role="dialog"]') as HTMLElement;
        expect(fieldSelect(dialog2, 'Layout').value).toBe('L1');
        expect(fieldSelect(dialog2, 'Look').value).toBe('lk1');
        setInputValue(fieldSelect(dialog2, 'Layout'), 'builtin-summary');
        await flush(2);
        expect(fieldSelect(dialog2, 'Look').value).toBe('');
        setInputValue(fieldSelect(dialog2, 'Look'), 'lk1');
        await flush(2);
        const generateBtn2 = Array.from(dialog2.querySelectorAll('button')).find(
            (b) => (b.textContent ?? '').trim() === 'Generate',
        );
        await click(generateBtn2);
        await flush(5);
        gens = calls.filter((c) => c.method === 'POST' && c.url.endsWith('/reports/generate'));
        expect(gens.length).toBe(2);
        expect(gens[1]!.body).toMatchObject({
            layout_id: 'builtin-summary',
            look_id: 'lk1',
        });
        expect(calls.filter((c) => c.method === 'PUT' && c.url.includes('/report-settings')).length).toBe(2);
    });

    it('exposes and saves the project ReportSettings, default format and sections on generate', async () => {
        installFetch({
            default_format: 'docx',
            default_sections: ['system', 'evaluations'],
            report_title: 'Guided title',
        });
        await renderPage();
        await click(buttonWithText('Generate report'));
        await flush(3);

        const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
        expect(dialog).toBeTruthy();
        const title = dialog.querySelector('input[value="Guided title"]') as HTMLInputElement | null;
        expect(title).toBeTruthy();
        expect(dialog.textContent ?? '').toContain('Format and sections');
        // the saved default sections are reflected as checked boxes in the shared form
        const evaluationsBox = Array.from(dialog.querySelectorAll('label')).find((l) =>
            (l.textContent ?? '').trim() === 'evaluations',
        )?.querySelector('input') as HTMLInputElement | null;
        expect(evaluationsBox?.checked).toBe(true);

        await act(async () => {
            setInputValue(title!, 'Changed guided title');
        });
        const generateBtn = Array.from(dialog.querySelectorAll('button')).find(
            (b) => (b.textContent ?? '').trim() === 'Generate',
        );
        await click(generateBtn);
        await flush(5);
        const put = calls.find((c) => c.method === 'PUT' && c.url.includes('/report-settings'));
        expect(put).toBeTruthy();
        expect(put!.body).toMatchObject({
            report_title: 'Changed guided title',
            default_format: 'docx',
            default_sections: ['system', 'evaluations'],
        });
        const gen = calls.find((c) => c.method === 'POST' && c.url.endsWith('/reports/generate'));
        expect(gen).toBeTruthy();
        expect(gen!.body).toMatchObject({
            format: 'docx',
            sections: ['system', 'evaluations'],
        });
    });
});
