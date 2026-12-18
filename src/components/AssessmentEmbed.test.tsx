// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

import AssessmentShell from './AssessmentShell';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({ authenticated: true, username: 'alice', roles: ['admin'], login: () => {}, logout: () => {} }),
}));
vi.mock('../context/ProjectContext', () => ({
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
            <MemoryRouter initialEntries={[path]}>
                <AssessmentShell>
                    <div data-testid="page">page-content</div>
                </AssessmentShell>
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

    it('hides the compliance entries from the nested nav but keeps the runner ones', async () => {
        await render('/projects/demo/sandbox');
        const text = document.querySelector('.leftbar-embedded')?.textContent ?? '';
        expect(text).not.toContain('Qualification');
        expect(text).not.toContain('Control objectives');
        expect(text).not.toContain('Checklists');
        // runner/catalogue/results entries stay
        expect(text).toContain('Sandbox');
        expect(text).toContain('Plugins');
        expect(text).toContain('Dashboard');
        expect(text).toContain('Logs');
    });

    it('renders the assessment-flow routes directly (no embedded layout)', async () => {
        for (const route of [
            'overview',
            'settings',
            'logs',
            'qualification',
            'control-objectives',
            'control-objectives/catalogue',
            'control-objectives/sets',
            'control-objectives/profiles',
            'risks',
            'catalogue',
            'plugins',
            'checklists',
            'checklists/cl1',
            'evidence',
            'evidence-map',
        ]) {
            await render(`/projects/demo/${route}`);
            expect(document.querySelector('.assessment-embed'), route).toBeNull();
            expect(document.querySelector('.leftbar-embedded'), route).toBeNull();
            expect(document.querySelector('[data-testid="page"]')?.textContent, route).toBe('page-content');
        }
    });

    it('keeps the runner/step-4 routes embedded (uni left nav + content)', async () => {
        for (const route of [
            'sandbox',
            'plugins/evaluation',
            'plugins/evaluations',
            'dashboard',
            'report',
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
