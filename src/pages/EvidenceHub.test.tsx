// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import EvidenceHub from './EvidenceHub';
import { UiModeProvider } from '../context/UiModeContext';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../context/ProjectContext', () => ({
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

vi.mock('../lib/overview', () => ({
    getOverview: async () => ({ latestCardVersion: 3 }),
}));

// two reports, out of order on purpose: the page sorts newest first
const reports = [
    {
        pid: 'r-old',
        project_id: 'p1',
        period: '',
        format: 'docx',
        file_ref: 'x',
        status: 'generated',
        created_at: '2026-09-01T10:00:00Z',
        system_version: { pid: 'v1', number: 2, name: 'v2' },
    },
    {
        pid: 'r-new',
        project_id: 'p1',
        period: '',
        format: 'pdf',
        file_ref: 'x',
        status: 'generated',
        created_at: '2026-10-02T10:00:00Z',
        system_version: { pid: 'v2', number: 3, name: 'v3' },
    },
];

function ok(json: unknown, status = 200) {
    return Promise.resolve({ ok: status < 300, status, json: async () => json });
}

function installFetch(payload: unknown = reports) {
    vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string) => {
            if (url.endsWith('/projects/p1/reports')) return ok(payload);
            return ok({});
        }),
    );
}

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    window.localStorage.clear();
    installFetch();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
});

async function renderPage() {
    await act(async () => {
        root.render(
            <MemoryRouter initialEntries={['/projects/demo/evidence']}>
                <Routes>
                    <Route path="/projects/:project_name/evidence" element={<EvidenceHub />} />
                </Routes>
            </MemoryRouter>,
        );
    });
    await act(async () => {});
}

async function renderAssessmentPage() {
    window.localStorage.setItem('aisc.uiMode.v1', 'guided');
    await act(async () => {
        root.render(
            <MemoryRouter initialEntries={['/projects/demo/evidence']}>
                <UiModeProvider>
                    <Routes>
                        <Route path="/projects/:project_name/evidence" element={<EvidenceHub />} />
                    </Routes>
                </UiModeProvider>
            </MemoryRouter>,
        );
    });
    await act(async () => {});
    await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

const text = () => document.body.textContent ?? '';
const historyCards = () =>
    Array.from(
        (container.querySelector('[data-testid="report-history"]') ?? container).querySelectorAll(
            '.brand-step-svc',
        ),
    ).map((el) => el.textContent);

describe('EvidenceHub report history', () => {
    it('lists past reports with the AI-card version each snapshotted, newest first', async () => {
        await renderPage();
        expect(container.querySelector('[data-testid="report-history"]')).not.toBeNull();
        expect(historyCards()).toEqual(['AI card v3', 'AI card v2']);
        expect(text()).toContain('PDF · 2026-10-02');
        expect(text()).toContain('DOCX · 2026-09-01');
    });

    it('says so when the project has no report yet', async () => {
        installFetch([]);
        await renderPage();
        expect(container.querySelector('[data-testid="report-history-empty"]')).not.toBeNull();
        expect(text()).toContain('No report has been generated');
    });

    it('shows the latest card version in the header', async () => {
        await renderPage();
        expect(text()).toContain('AI card v3');
    });
});


describe('EvidenceHub — assessment AI Assessment Sandbox hub', () => {
    it('renders the four sandbox boxes with their destinations and context', async () => {
        await renderAssessmentPage();
        expect(document.querySelector('.assessment-evidence-page')).toBeTruthy();
        expect(text()).toContain('Step 4 · AI Assessment Sandbox');
        expect(document.querySelector('.assessment-qual-title')?.textContent).toBe(
            'AI Assessment Sandbox',
        );
        expect(document.querySelector('[data-testid="card-version"]')?.textContent).toBe(
            'AI card v3',
        );
        expect(
            document.querySelector('[data-testid="evidence-map-link"]')?.getAttribute('href'),
        ).toBe('/projects/demo/evidence-map');

        const boxes = Array.from(document.querySelectorAll('.assessment-evidence-box'));
        expect(boxes.length).toBe(4);
        expect(boxes.map((b) => b.querySelector('h3')?.textContent)).toEqual([
            'Answer checklists',
            'Run tests',
            'Results',
            'Report',
        ]);
        expect(boxes.map((b) => b.getAttribute('href'))).toEqual([
            '/projects/demo/checklists',
            '/projects/demo/evaluations-overview',
            '/projects/demo/dashboard',
            '/projects/demo/report',
        ]);
        const boxText = boxes.map((b) => b.textContent ?? '');
        expect(boxText[0]).toContain('Answer checklists');
        expect(boxText[0]).toContain('public catalogue');
        expect(boxText[1]).toContain('classic assessment workspace');
        expect(boxText[2]).toContain('Superset');
        expect(boxText[3]).toContain('reporting setup');
        // Assessment look, not the app profile hub.
        expect(document.querySelector('.brand-steps')).toBeNull();
        expect(document.querySelector('.page-header-title')).toBeNull();
        expect(document.querySelector('[data-testid="report-history"]')).not.toBeNull();
        expect(text()).toContain('PDF · 2026-10-02');
    });
});
