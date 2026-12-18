// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { InterfaceProvider } from '../../../core/interfaces/InterfaceContext';
import { UI_INTERFACE_KEY } from '../../../core/interfaces/selection';

import AssessmentShell from './AssessmentShell';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../../../context/AuthContext', () => ({
    useAuth: () => ({ authenticated: true, username: 'alice', roles: ['admin'], login: () => {}, logout: () => {} }),
}));
vi.mock('../../../context/ProjectContext', () => ({
    useProject: () => ({
        projectUUID: 'p1',
        projectName: 'demo',
        setProjectUUID: () => {},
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
    window.localStorage.setItem(UI_INTERFACE_KEY, 'guided');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
});

async function render(path: string) {
    await act(async () => {
        root.render(
            <MemoryRouter key={path} initialEntries={[path]}>
                <InterfaceProvider>
                    <AssessmentShell>
                        <div data-testid="page">page-content</div>
                    </AssessmentShell>
                </InterfaceProvider>
            </MemoryRouter>,
        );
    });
    await act(async () => {});
}

describe('AssessmentShell — the #4 "app in an app"', () => {
    it('nests the embedded layout (LeftBar + content) on an embedded-area route', async () => {
        await render('/projects/demo/sandbox');
        expect(document.querySelector('.assessment-embed')).toBeTruthy();
        expect(document.querySelector('.leftbar-embedded')).toBeTruthy();
        // assessment topbar stays on top
        expect(document.querySelector('.assessment-topbar')).toBeTruthy();
        // page renders inside the nested content
        expect(document.querySelector('.assessment-embed-content [data-testid="page"]')?.textContent).toBe('page-content');
    });

    it('shows ONLY the five runner entries in the embedded nav, grouped Project / Plugin management / Evaluations', async () => {
        await render('/projects/demo/plugins/evaluations');
        const nav = document.querySelector('.leftbar-embedded') as HTMLElement;
        expect(nav).toBeTruthy();
        const links = Array.from(nav.querySelectorAll('a')).map((a) => [
            (a.textContent ?? '').trim(),
            a.getAttribute('href'),
        ]);
        expect(links).toEqual([
            ['Overview', '/projects/demo/evaluations-overview'],
            ['Settings', '/projects/demo/settings'],
            ['Plugins', '/projects/demo/plugins'],
            ['Start Evaluations', '/projects/demo/plugins/evaluation'],
            ['Evaluations', '/projects/demo/plugins/evaluations'],
        ]);
        const text = nav.textContent ?? '';
        expect(text).toContain('Project');
        expect(text).toContain('Plugin management');
        expect(text).toContain('Evaluations');
        for (const gone of [
            'Qualification',
            'Control objectives',
            'Checklists',
            'Catalogue',
            'Sandbox',
            'Collect evidence',
            'Dashboard',
            'Report',
            'Logs',
            'Tasks',
            'Evidence map',
            'Project list',
        ]) {
            expect(text, gone).not.toContain(gone);
        }
        // No classic collapse/project-list chrome in the embedded nav.
        expect(nav.querySelector('.project-header')).toBeNull();
    });

    it('marks the right embedded item active for each runner route', async () => {
        for (const [path, label] of [
            ['/projects/demo/evaluations-overview', 'Overview'],
            ['/projects/demo/settings', 'Settings'],
            ['/projects/demo/plugins', 'Plugins'],
            ['/projects/demo/plugins/agentdojo', 'Plugins'],
            ['/projects/demo/plugins/evaluation', 'Start Evaluations'],
            ['/projects/demo/plugins/evaluations', 'Evaluations'],
            ['/projects/demo/plugins/evaluations/tasks', 'Evaluations'],
        ] as const) {
            await render(path);
            const selected = Array.from(
                document.querySelectorAll<HTMLAnchorElement>('.leftbar-embedded a'),
            ).filter((a) => (a.className ?? '').includes('Mui-selected'));
            expect(selected.map((a) => (a.textContent ?? '').trim()), path).toEqual([label]);
        }
    });

    it('renders the assessment-flow routes directly (no embedded layout)', async () => {
        for (const route of [
            'overview',
            'logs',
            'qualification',
            'control-objectives',
            'control-objectives/catalogue',
            'control-objectives/sets',
            'control-objectives/profiles',
            'risks',
            'catalogue',
            'checklists',
            'checklists/cl1',
            'evidence',
            'evidence-map',
            'report',
        ]) {
            await render(`/projects/demo/${route}`);
            expect(document.querySelector('.assessment-embed'), route).toBeNull();
            expect(document.querySelector('.leftbar-embedded'), route).toBeNull();
            expect(document.querySelector('[data-testid="page"]')?.textContent, route).toBe('page-content');
        }
    });

    it('keeps the runner/step-4 routes embedded (uni left nav + content)', async () => {
        for (const route of [
            'evaluations-overview',
            'settings',
            'plugins',
            'plugins/agentdojo',
            'sandbox',
            'plugins/evaluation',
            'plugins/evaluations',
            'plugins/evaluations/tasks',
            'dashboard',
            'tasks',
            'start-eval',
        ]) {
            await render(`/projects/demo/${route}`);
            expect(document.querySelector('.assessment-embed'), route).toBeTruthy();
            expect(document.querySelector('.leftbar-embedded'), route).toBeTruthy();
            expect(document.querySelector('.assessment-topbar'), route).toBeTruthy();
        }
    });
});
