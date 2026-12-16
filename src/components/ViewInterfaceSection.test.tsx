// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import ViewInterfaceSection from './ViewInterfaceSection';
import { UiModeProvider } from '../context/UiModeContext';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// A fixed project so the workflow preference is keyed per project.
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

describe('View / Interface section', () => {
    it('renders both toggles with the defaults selected', async () => {
        await render();
        const text = document.body.textContent ?? '';
        expect(text).toContain('View / Interface');
        expect(text).toContain('Look');
        expect(text).toContain('Assessment mode');

        expect(buttonByText('Standard')?.getAttribute('aria-pressed')).toBe('true');
        expect(buttonByText('Runner')?.getAttribute('aria-pressed')).toBe('true');
    });

    it('switches the look live and persists it per user', async () => {
        await render();
        await act(async () => {
            buttonByText('Guided')?.click();
        });
        await act(async () => {});

        expect(window.localStorage.getItem('aisc.uiProfile.v1')).toBe('assessment');
        expect(buttonByText('Guided')?.getAttribute('aria-pressed')).toBe('true');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
    });

    it('switches the assessment mode live and persists it per project', async () => {
        await render();
        await act(async () => {
            buttonByText('Compliance')?.click();
        });
        await act(async () => {});

        expect(window.localStorage.getItem('aisc.assessmentMode.v1.p1')).toBe('compliance');
        expect(buttonByText('Compliance')?.getAttribute('aria-pressed')).toBe('true');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
    });

    it('honours a stored override on boot', async () => {
        window.localStorage.setItem('aisc.uiProfile.v1', 'assessment');
        window.localStorage.setItem('aisc.assessmentMode.v1.p1', 'compliance');
        await render();
        expect(buttonByText('Guided')?.getAttribute('aria-pressed')).toBe('true');
        expect(buttonByText('Compliance')?.getAttribute('aria-pressed')).toBe('true');
    });
});
