// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

import GlobalHome from './GlobalHome';
import GuidedGlobalHome from '../interfaces/guided/pages/GuidedGlobalHome';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({ authenticated: true, roles: [], username: 'alice' }),
}));

vi.mock('../context/ProjectContext', () => ({
    useProject: () => ({
        projectUUID: null,
        projectName: null,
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
    vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
            ok: true,
            json: async () => [
                { pid: 'p1', name: 'Noa demo', description: 'Demo project', created_at: '2026-11-20T09:00:00Z' },
                { pid: 'p2', name: 'other', created_at: '2026-11-21T09:00:00Z' },
            ],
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
            <MemoryRouter initialEntries={['/']}>
                <GuidedGlobalHome />
            </MemoryRouter>,
        );
    });
    await act(async () => {});
}

async function renderClassic() {
    await act(async () => {
        root.render(
            <MemoryRouter initialEntries={['/']}>
                <GlobalHome />
            </MemoryRouter>,
        );
    });
    await act(async () => {});
}

describe('GlobalHome — assessment project list', () => {
    it('shows centred project cards and a Create project affordance', async () => {
        await render();
        expect(document.querySelector('.assessment-home')).toBeTruthy();
        expect(document.querySelectorAll('.assessment-project').length).toBe(2);
        expect(document.body.textContent).toContain('Noa demo');
        expect(document.querySelector('.assessment-project-slug')?.textContent).toBe('noa-demo');
        expect(document.querySelector('.assessment-project-desc')?.textContent).toBe('Demo project');
        expect(document.querySelector('.assessment-project-date')?.textContent).toBe('2026-11-20');
        const create = Array.from(document.querySelectorAll('button')).find((b) =>
            (b.textContent ?? '').includes('Create project'),
        );
        expect(create).toBeTruthy();
        const first = document.querySelector('.assessment-project') as HTMLAnchorElement;
        expect(first.getAttribute('href')).toContain('/projects/');
    });
});


describe('GlobalHome — classic project list parity', () => {
    it('shows the Create project action and project description, slug and created date', async () => {
        await renderClassic();
        expect(document.body.textContent).toContain('Projects');
        expect(document.body.textContent).toContain('Noa demo');
        expect(document.body.textContent).toContain('Demo project');
        expect(document.body.textContent).toContain('noa-demo');
        expect(document.body.textContent).toContain('2026-11-20');
        const create = Array.from(document.querySelectorAll('button')).find((b) =>
            (b.textContent ?? '').includes('Create project'),
        );
        expect(create).toBeTruthy();
        const first = document.querySelector('.brand-project') as HTMLElement;
        expect(first).toBeTruthy();
    });
});
