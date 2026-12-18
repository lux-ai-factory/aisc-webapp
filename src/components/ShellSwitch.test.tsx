// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

import ViewInterfaceSection from './ViewInterfaceSection';
import { InterfaceProvider, useInterface } from '../core/interfaces/InterfaceContext';
import { UI_INTERFACE_KEY, UI_PROFILE_KEY, assessmentModeKey } from '../core/interfaces/selection';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({
        authenticated: true,
        username: 'alice',
        roles: ['admin'],
        login: () => {},
        logout: () => {},
    }),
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

// The classic shell chrome is not under test; the guided shell renders for real.
vi.mock('../interfaces/classic/AppShell', () => ({
    default: ({ children }: { children: React.ReactNode }) => (
        <div data-testid="current-shell">{children}</div>
    ),
}));

// Mirrors core composition: the active interface's shell wraps the same page content.
function Harness() {
    const { interface: active } = useInterface();
    const Shell = active.shell;
    return (
        <>
            <Shell>
                <span data-testid="page">same-page</span>
            </Shell>
            <ViewInterfaceSection />
        </>
    );
}

let container: HTMLElement;
let root: Root;

function radio(id: string): HTMLInputElement {
    return document.querySelector(`input[type="radio"][value="${id}"]`) as HTMLInputElement;
}

beforeEach(() => {
    window.localStorage.clear();
    vi.stubEnv('VITE_UI_INTERFACE', 'APP_UI_INTERFACE');
    vi.stubEnv('VITE_UI_PROFILE', 'APP_UI_PROFILE');
    vi.stubEnv('VITE_ASSESSMENT_MODE', 'APP_ASSESSMENT_MODE');
    document.documentElement.removeAttribute('data-ui-profile');
    document.documentElement.removeAttribute('data-assessment-mode');
    document.documentElement.removeAttribute('data-ui-interface');
    document.documentElement.removeAttribute('data-ui-mode');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
    vi.unstubAllEnvs();
});

async function render() {
    await act(async () => {
        root.render(
            <MemoryRouter initialEntries={['/projects/demo/overview']}>
                <InterfaceProvider>
                    <Harness />
                </InterfaceProvider>
            </MemoryRouter>,
        );
    });
    await act(async () => {});
}

describe('live shell switch — interface runtime', () => {
    it('starts on the classic shell (default) with the same page content', async () => {
        await render();
        expect(document.querySelector('[data-testid="current-shell"]')).toBeTruthy();
        expect(document.querySelector('.assessment-shell')).toBeNull();
        expect(document.querySelector('[data-testid="page"]')?.textContent).toBe('same-page');
    });

    it('swaps to the guided interface shell live and back, persisting the id', async () => {
        await render();

        await act(async () => {
            radio('guided').click();
        });
        await act(async () => {});

        expect(document.querySelector('.assessment-shell')).toBeTruthy();
        expect(document.querySelector('[data-testid="current-shell"]')).toBeNull();
        expect(document.querySelector('[data-testid="page"]')?.textContent).toBe('same-page');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
        expect(document.documentElement.getAttribute('data-ui-interface')).toBe('guided');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('guided');

        await act(async () => {
            radio('classic').click();
        });
        await act(async () => {});

        expect(document.querySelector('[data-testid="current-shell"]')).toBeTruthy();
        expect(document.querySelector('.assessment-shell')).toBeNull();
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('app');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('runner');
        expect(document.documentElement.getAttribute('data-ui-interface')).toBe('classic');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('classic');
    });

    it('honours legacy assessment seeds on boot (migrated to guided)', async () => {
        window.localStorage.setItem(UI_PROFILE_KEY, 'assessment');
        window.localStorage.setItem(assessmentModeKey('p1'), 'compliance');
        await render();
        expect(document.querySelector('.assessment-shell')).toBeTruthy();
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('guided');
    });
});
