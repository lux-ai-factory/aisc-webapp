// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import ViewInterfaceSection from './ViewInterfaceSection';
import { UiModeProvider } from '../context/UiModeContext';
import { UI_MODE_KEY, UI_PROFILE_KEY, assessmentModeKey } from '../lib/presentation';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// A fixed project so legacy per-project migration is observable.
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
    vi.unstubAllEnvs();
});

async function render() {
    await act(async () => {
        root.render(
            <UiModeProvider>
                <ViewInterfaceSection />
            </UiModeProvider>,
        );
    });
    await act(async () => {});
}

describe('View / Interface — single Classic / Guided mode', () => {
    it('renders one toggle with Classic/Guided and no old two-toggle labels', async () => {
        await render();
        const text = document.body.textContent ?? '';
        expect(text).toContain('View / Interface');
        expect(text).toContain('Mode');
        expect(text).toContain('Classic');
        expect(text).toContain('Guided');
        expect(text).not.toContain('Look');
        expect(text).not.toContain('Assessment mode');
        expect(text).not.toContain('Standard');
        expect(text).not.toContain('Runner');
        expect(text).not.toContain('Compliance');
        expect(document.querySelectorAll('.MuiToggleButton-root').length).toBe(2);
        expect(document.querySelector('[aria-label="Interface mode"]')).toBeTruthy();
        expect(buttonByText('Classic')?.getAttribute('aria-pressed')).toBe('true');
        expect(buttonByText('Guided')?.getAttribute('aria-pressed')).toBe('false');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('app');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('runner');
        expect(document.documentElement.getAttribute('data-ui-mode')).toBe('classic');
    });

    it('switches both look and workflow live with Guided and back with Classic, persisting the single preference', async () => {
        await render();
        await act(async () => {
            buttonByText('Guided')?.click();
        });
        await act(async () => {});

        expect(buttonByText('Guided')?.getAttribute('aria-pressed')).toBe('true');
        expect(buttonByText('Classic')?.getAttribute('aria-pressed')).toBe('false');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('guided');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
        expect(document.documentElement.getAttribute('data-ui-mode')).toBe('guided');

        await act(async () => {
            buttonByText('Classic')?.click();
        });
        await act(async () => {});

        expect(buttonByText('Classic')?.getAttribute('aria-pressed')).toBe('true');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('classic');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('app');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('runner');
        expect(document.documentElement.getAttribute('data-ui-mode')).toBe('classic');
    });

    it('honours a stored single-mode preference on boot', async () => {
        window.localStorage.setItem(UI_MODE_KEY, 'guided');
        await render();
        expect(buttonByText('Guided')?.getAttribute('aria-pressed')).toBe('true');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
    });

    it('honours and migrates legacy two-toggle seeds on boot', async () => {
        window.localStorage.setItem(UI_PROFILE_KEY, 'assessment');
        window.localStorage.setItem(assessmentModeKey('p1'), 'compliance');
        await render();
        expect(buttonByText('Guided')?.getAttribute('aria-pressed')).toBe('true');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('guided');
    });

    it('guided env default boots Guided and can switch to Classic', async () => {
        vi.stubEnv('VITE_ASSESSMENT_MODE', 'compliance');
        await render();
        expect(buttonByText('Guided')?.getAttribute('aria-pressed')).toBe('true');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        await act(async () => {
            buttonByText('Classic')?.click();
        });
        await act(async () => {});
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('app');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('runner');
    });
});
