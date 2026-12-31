// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import EvidenceHub from './EvidenceHub';
import GuidedEvidenceHub from '../interfaces/guided/pages/GuidedEvidenceHub';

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

function installFetch(
    payload: unknown = reports,
    results: { payload?: unknown; fail?: boolean } = {},
) {
    vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string) => {
            if (url.endsWith('/projects/p1/reports')) return ok(payload);
            if (url.includes('/projects/p1/results')) {
                if (results.fail) {
                    return Promise.resolve({
                        ok: false,
                        status: 503,
                        json: async () => ({}),
                    });
                }
                return ok(
                    results.payload ?? {
                        dashboards_url: null,
                        dashboard: {
                            url: null,
                            authenticated: false,
                            bridge_configured: false,
                            scope: {},
                        },
                    },
                );
            }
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
    await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

async function renderAssessmentPage() {
    await act(async () => {
        root.render(
            <MemoryRouter initialEntries={['/projects/demo/evidence']}>
                <Routes>
                    <Route path="/projects/:project_name/evidence" element={<GuidedEvidenceHub />} />
                </Routes>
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

describe('EvidenceHub — guided Step 4 Results opens Superset', () => {
    const superset = 'https://superset.example/dashboard?project=p1&version=1&sig=x';

    it('opens the Superset dashboard in a new tab when results provides a link', async () => {
        installFetch(reports, {
            payload: {
                dashboards_url: superset,
                dashboard: {
                    url: superset,
                    authenticated: true,
                    bridge_configured: true,
                    scope: { project: 'p1', version: '1' },
                },
            },
        });
        await renderAssessmentPage();

        const results = document.querySelector('[data-testid="evidence-box-results"]');
        expect(results?.tagName).toBe('A');
        expect(results?.getAttribute('href')).toBe(superset);
        expect(results?.getAttribute('target')).toBe('_blank');
        expect(results?.getAttribute('rel')).toContain('noopener');
        expect(results?.getAttribute('href')).not.toBe('/projects/demo/dashboard');
        expect(results?.textContent).toContain('Open ↗');
        expect(results?.textContent).toContain('Superset dashboard');

        // Other guided boxes are unchanged.
        const hrefs = Array.from(
            document.querySelectorAll('.assessment-evidence-box'),
        ).map((b) => b.getAttribute('href'));
        expect(hrefs).toEqual([
            '/projects/demo/checklists',
            '/projects/demo/evaluations-overview',
            superset,
            '/projects/demo/report',
        ]);
    });

    it('resolves the Superset link from dashboard.url when dashboards_url is null', async () => {
        installFetch(reports, {
            payload: {
                dashboards_url: null,
                dashboard: {
                    url: superset,
                    authenticated: true,
                    bridge_configured: true,
                    scope: {},
                },
            },
        });
        await renderAssessmentPage();
        const results = document.querySelector('[data-testid="evidence-box-results"]');
        expect(results?.getAttribute('href')).toBe(superset);
        expect(results?.getAttribute('target')).toBe('_blank');
    });

    it('falls back to the internal dashboard when no Superset URL is available', async () => {
        await renderAssessmentPage();
        const results = document.querySelector('[data-testid="evidence-box-results"]');
        expect(results?.getAttribute('href')).toBe('/projects/demo/dashboard');
        expect(results?.getAttribute('target')).toBeNull();
        expect(results?.textContent).toContain('Open →');
        // hub still works, no error state
        expect(document.querySelectorAll('.assessment-evidence-box').length).toBe(4);
    });

    it('falls back to the internal dashboard when the results fetch fails', async () => {
        installFetch(reports, { fail: true });
        await renderAssessmentPage();
        const results = document.querySelector('[data-testid="evidence-box-results"]');
        expect(results?.getAttribute('href')).toBe('/projects/demo/dashboard');
        expect(document.querySelectorAll('.assessment-evidence-box').length).toBe(4);
        expect(text()).toContain('AI Assessment Sandbox');
    });
});

describe('EvidenceHub — classic Results uses the same Superset link as guided', () => {
    const superset = 'https://superset.example/dashboard?project=p1&version=1&sig=x';

    it('opens the Superset dashboard in a new tab when results provides a link', async () => {
        installFetch(reports, {
            payload: {
                dashboards_url: superset,
                dashboard: {
                    url: superset,
                    authenticated: true,
                    bridge_configured: true,
                    scope: { project: 'p1', version: '1' },
                },
            },
        });
        await renderPage();
        const results = document.querySelector('[data-testid="evidence-box-results"]');
        expect(results?.tagName).toBe('A');
        expect(results?.getAttribute('href')).toBe(superset);
        expect(results?.getAttribute('target')).toBe('_blank');
        expect(results?.getAttribute('rel')).toContain('noopener');
        expect(results?.textContent).toContain('Open ↗');
        const fetchMock = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
        const urls = fetchMock.mock.calls.map((call) => String(call[0]));
        expect(urls.some((u) => u.includes('/projects/p1/results'))).toBe(true);
        // Other classic boxes keep their internal routes.
        const checklists = document.querySelector('[data-testid="evidence-box-checklists"]');
        expect(checklists?.getAttribute('href')).toBe('/projects/demo/checklists');
    });

    it('falls back to the internal dashboard when no Superset URL is available', async () => {
        await renderPage();
        const results = document.querySelector('[data-testid="evidence-box-results"]');
        expect(results?.getAttribute('href')).toBe('/projects/demo/dashboard');
        expect(results?.getAttribute('target')).toBeNull();
        expect(results?.textContent).toContain('Open →');
    });
});
