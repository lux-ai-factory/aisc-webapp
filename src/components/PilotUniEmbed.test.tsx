// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

import PilotShell from './PilotShell';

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
                <PilotShell>
                    <div data-testid="page">page-content</div>
                </PilotShell>
            </MemoryRouter>,
        );
    });
    await act(async () => {});
}

describe('PilotShell — the #4 "app in an app"', () => {
    it('nests the uni layout (LeftBar + content) on a uni-area route', async () => {
        await render('/projects/demo/sandbox');
        expect(document.querySelector('.pilot-uni-embed')).toBeTruthy();
        expect(document.querySelector('.leftbar-embedded')).toBeTruthy();
        // pilot topbar stays on top
        expect(document.querySelector('.pilot-topbar')).toBeTruthy();
        // page renders inside the nested content
        expect(document.querySelector('.pilot-uni-content [data-testid="page"]')?.textContent).toBe('page-content');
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

    it('renders the LIST-owned routes directly (no nested uni layout)', async () => {
        await render('/projects/demo/overview');
        expect(document.querySelector('.pilot-uni-embed')).toBeNull();
        expect(document.querySelector('[data-testid="page"]')?.textContent).toBe('page-content');

        await render('/projects/demo/settings');
        expect(document.querySelector('.pilot-uni-embed')).toBeNull();

        await render('/projects/demo/logs');
        expect(document.querySelector('.pilot-uni-embed')).toBeNull();
    });
});
