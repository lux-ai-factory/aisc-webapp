// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

import ProjectHome from './ProjectHome';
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

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    window.localStorage.clear();
    // assessment profile + compliance mode (the numbered plan)
    window.localStorage.setItem('aisc.uiProfile.v1', 'assessment');
    window.localStorage.setItem('aisc.assessmentMode.v1.p1', 'compliance');
    vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string) => {
            if (url.endsWith('/projects/p1/qualification')) {
                return Promise.resolve({ ok: true, json: async () => [] });
            }
            if (url.includes('/questionnaires/projects/p1')) {
                return Promise.resolve({ ok: true, json: async () => [{ pid: 'q1' }] });
            }
            if (url.includes('/assessment-coverage')) {
                return Promise.resolve({ ok: true, json: async () => ({ objectives: [], key_objectives: 0, key_covered: 0 }) });
            }
            if (url.endsWith('/projects/p1/controls')) {
                return Promise.resolve({ ok: true, json: async () => [] });
            }
            if (url.includes('/submissions')) {
                return Promise.resolve({ ok: true, json: async () => [] });
            }
            if (url.endsWith('/projects/p1')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({
                        plugins: [],
                        components: [],
                        description: 'An assessed system',
                        created_at: '2026-11-20T09:00:00Z',
                    }),
                });
            }
            throw new Error(`unexpected fetch: ${url}`);
        }),
    );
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

async function render() {
    await act(async () => {
        root.render(
            <MemoryRouter initialEntries={['/projects/demo/overview']}>
                <UiModeProvider>
                    <ProjectHome />
                </UiModeProvider>
            </MemoryRouter>,
        );
    });
    await act(async () => {});
}

describe('ProjectHome — assessment landing', () => {
    it('renders the numbered plan (1-3) + connector to the sandbox step 4', async () => {
        await render();
        expect(document.querySelector('.assessment-landing')).toBeTruthy();
        const planSteps = document.querySelectorAll('.assessment-landing-plan .assessment-step');
        expect(planSteps.length).toBe(3);
        expect(document.querySelectorAll('.assessment-arrow').length).toBe(2);
        expect(document.querySelector('.assessment-down')).toBeTruthy();
        const sandbox = document.querySelector('.assessment-step--sandbox');
        expect(sandbox).toBeTruthy();
        expect(sandbox?.textContent).toContain('AI Assessment Sandbox');
        expect(document.body.textContent).toContain('Plan the assessment');
        // Only the 4 steps in the assessment look — no overview section cards.
        expect(document.querySelectorAll('.assessment-step').length).toBe(4);
        expect(document.querySelectorAll('.MuiCard-root').length).toBe(0);
        expect(document.querySelectorAll('.gradient-card').length).toBe(0);
        expect(document.body.textContent).not.toContain('key covered');
    });

    it('shows the launcher-style project title + subtitle with created date and description', async () => {
        await render();
        expect(document.querySelector('.assessment-project-title')?.textContent).toBe('demo');
        expect(document.querySelector('.assessment-project-subtitle')?.textContent).toBe(
            'demo · created 2026-11-20',
        );
        expect(document.querySelector('.assessment-project-desc')?.textContent).toBe(
            'An assessed system',
        );
        expect(document.querySelector('.page-header-title')).toBeNull();
    });

    it('links each step to the existing routes', async () => {
        await render();
        const hrefs = Array.from(document.querySelectorAll('.assessment-step')).map((a) => a.getAttribute('href'));
        expect(hrefs).toContain('/projects/demo/qualification');
        expect(hrefs).toContain('/projects/demo/control-objectives');
        expect(hrefs).toContain('/projects/demo/plugins');
        expect(hrefs).toContain('/projects/demo/sandbox');
    });
});
