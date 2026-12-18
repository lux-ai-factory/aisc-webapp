// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

import AssessmentShell from './AssessmentShell';
import ViewInterfaceSection from './ViewInterfaceSection';
import { UiModeProvider, useUiMode } from '../context/UiModeContext';
import { UI_MODE_KEY } from '../lib/presentation';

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

// Mirrors MyApp's selection: the one page/route content renders under whichever shell is chosen.
function Harness() {
    const { mode } = useUiMode();
    return (
        <>
            {mode === 'guided' ? (
                <AssessmentShell>
                    <span data-testid="page">same-page</span>
                </AssessmentShell>
            ) : (
                <div data-testid="current-shell">
                    <span data-testid="page">same-page</span>
                </div>
            )}
            <ViewInterfaceSection />
        </>
    );
}

let container: HTMLElement;
let root: Root;

function buttonByText(text: string): HTMLButtonElement | undefined {
    return Array.from(document.querySelectorAll('button')).find(
        (b) => (b.textContent ?? '').trim() === text,
    ) as HTMLButtonElement | undefined;
}

beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-ui-profile');
    document.documentElement.removeAttribute('data-assessment-mode');
    document.documentElement.removeAttribute('data-ui-mode');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
});

async function render() {
    await act(async () => {
        root.render(
            <MemoryRouter initialEntries={['/projects/demo/overview']}>
                <UiModeProvider>
                    <Harness />
                </UiModeProvider>
            </MemoryRouter>,
        );
    });
    await act(async () => {});
}

describe('live shell switch — one Classic / Guided mode', () => {
    it('starts on the classic shell (default) with the same page content', async () => {
        await render();
        expect(document.querySelector('[data-testid="current-shell"]')).toBeTruthy();
        expect(document.querySelector('.assessment-shell')).toBeNull();
        expect(document.querySelector('[data-testid="page"]')?.textContent).toBe('same-page');
    });

    it('swaps to the assessment shell live with Guided and back with Classic, persisting one preference', async () => {
        await render();

        await act(async () => {
            buttonByText('Guided')?.click();
        });
        await act(async () => {});

        expect(document.querySelector('.assessment-shell')).toBeTruthy();
        expect(document.querySelector('[data-testid="current-shell"]')).toBeNull();
        expect(document.querySelector('[data-testid="page"]')?.textContent).toBe('same-page');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
        expect(document.documentElement.getAttribute('data-ui-mode')).toBe('guided');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('guided');

        await act(async () => {
            buttonByText('Classic')?.click();
        });
        await act(async () => {});

        expect(document.querySelector('[data-testid="current-shell"]')).toBeTruthy();
        expect(document.querySelector('.assessment-shell')).toBeNull();
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('app');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('runner');
        expect(document.documentElement.getAttribute('data-ui-mode')).toBe('classic');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('classic');
    });

    it('honours legacy assessment seeds on boot (migrated to guided)', async () => {
        window.localStorage.setItem('aisc.uiProfile.v1', 'assessment');
        window.localStorage.setItem('aisc.assessmentMode.v1.p1', 'compliance');
        await render();
        expect(document.querySelector('.assessment-shell')).toBeTruthy();
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('guided');
    });
});
