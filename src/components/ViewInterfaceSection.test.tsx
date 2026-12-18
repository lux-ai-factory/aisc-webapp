// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import ViewInterfaceSection from './ViewInterfaceSection';
import { InterfaceProvider } from '../core/interfaces/InterfaceContext';
import {
    UI_INTERFACE_KEY,
    UI_PROFILE_KEY,
    assessmentModeKey,
} from '../core/interfaces/selection';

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
            <InterfaceProvider>
                <ViewInterfaceSection />
            </InterfaceProvider>,
        );
    });
    await act(async () => {});
}

describe('View / Interface — registered interfaces radio group', () => {
    it('lists every registered interface as radios with name + description and the default marker', async () => {
        await render();
        const text = document.body.textContent ?? '';
        expect(text).toContain('View / Interface');
        expect(text).toContain('Classic');
        expect(text).toContain('Guided');
        expect(text).toContain('The standard webapp look and runner workflow.');
        expect(text).toContain('The assessment landing, four-step plan and assessment look.');
        expect(text).toContain('src/interfaces/');
        expect(text).toContain('AGENTS.md');
        expect(document.querySelectorAll('input[type="radio"]').length).toBe(2);
        expect(document.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe('Interface');
        expect(radio('classic').checked).toBe(true);
        expect(radio('guided').checked).toBe(false);
        expect(document.querySelector('[data-testid="interface-default-classic"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="interface-default-guided"]')).toBeNull();
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('app');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('runner');
        expect(document.documentElement.getAttribute('data-ui-interface')).toBe('classic');
        expect(document.documentElement.getAttribute('data-ui-mode')).toBe('classic');
    });

    it('switches live to Guided and back, persisting the interface id', async () => {
        await render();
        await act(async () => {
            radio('guided').click();
        });
        await act(async () => {});

        expect(radio('guided').checked).toBe(true);
        expect(radio('classic').checked).toBe(false);
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('guided');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
        expect(document.documentElement.getAttribute('data-ui-interface')).toBe('guided');
        expect(document.documentElement.getAttribute('data-ui-mode')).toBe('guided');

        await act(async () => {
            radio('classic').click();
        });
        await act(async () => {});

        expect(radio('classic').checked).toBe(true);
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('classic');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('app');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('runner');
    });

    it('honours a stored interface preference on boot', async () => {
        window.localStorage.setItem(UI_INTERFACE_KEY, 'guided');
        await render();
        expect(radio('guided').checked).toBe(true);
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
    });

    it('honours and migrates legacy seeds on boot', async () => {
        window.localStorage.setItem(UI_PROFILE_KEY, 'assessment');
        window.localStorage.setItem(assessmentModeKey('p1'), 'compliance');
        await render();
        expect(radio('guided').checked).toBe(true);
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('guided');
    });

    it('guided deployment default boots Guided and marks it as Default', async () => {
        vi.stubEnv('VITE_UI_INTERFACE', 'guided');
        await render();
        expect(radio('guided').checked).toBe(true);
        expect(document.querySelector('[data-testid="interface-default-guided"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="interface-default-classic"]')).toBeNull();
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        await act(async () => {
            radio('classic').click();
        });
        await act(async () => {});
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('app');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('runner');
    });

    it('legacy env default still selects Guided', async () => {
        vi.stubEnv('VITE_UI_INTERFACE', '');
        vi.stubEnv('VITE_ASSESSMENT_MODE', 'compliance');
        await render();
        expect(radio('guided').checked).toBe(true);
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
    });
});
