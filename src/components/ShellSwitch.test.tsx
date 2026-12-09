// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

import PilotShell from './PilotShell';
import ViewInterfaceSection from './ViewInterfaceSection';
import { UiModeProvider, useUiMode } from '../context/UiModeContext';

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
    const { uiProfile } = useUiMode();
    return (
        <>
            {uiProfile === 'pilot' ? (
                <PilotShell>
                    <span data-testid="page">same-page</span>
                </PilotShell>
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

describe('live shell switch', () => {
    it('starts on the current shell (default) with the same page content', async () => {
        await render();
        expect(document.querySelector('[data-testid="current-shell"]')).toBeTruthy();
        expect(document.querySelector('.pilot-shell')).toBeNull();
        expect(document.querySelector('[data-testid="page"]')?.textContent).toBe('same-page');
    });

    it('swaps to the pilot shell live, without a reload, and back again', async () => {
        await render();

        await act(async () => {
            buttonByText('Pilot')?.click();
        });
        await act(async () => {});

        // pilot chrome present, current chrome gone; same page content; html mirrored; persisted
        expect(document.querySelector('.pilot-shell')).toBeTruthy();
        expect(document.querySelector('[data-testid="current-shell"]')).toBeNull();
        expect(document.querySelector('[data-testid="page"]')?.textContent).toBe('same-page');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('pilot');
        expect(window.localStorage.getItem('aisc.uiProfile.v1')).toBe('pilot');

        await act(async () => {
            buttonByText('Current')?.click();
        });
        await act(async () => {});

        expect(document.querySelector('[data-testid="current-shell"]')).toBeTruthy();
        expect(document.querySelector('.pilot-shell')).toBeNull();
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('current');
    });
});
