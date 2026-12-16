// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

import ComponentsModeNotice from './ComponentsModeNotice';
import { UiModeProvider } from '../context/UiModeContext';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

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
    window.localStorage.clear();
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
            <MemoryRouter initialEntries={['/projects/demo/settings']}>
                <UiModeProvider>
                    <ComponentsModeNotice />
                </UiModeProvider>
            </MemoryRouter>,
        );
    });
    await act(async () => {});
}

describe('ComponentsModeNotice', () => {
    it('shows the step-1 pointer in compliance mode', async () => {
        vi.stubEnv('VITE_ASSESSMENT_MODE', 'compliance');
        await render();
        const banner = document.querySelector('[data-testid="compliance-components-banner"]');
        expect(banner).toBeTruthy();
        expect(banner?.textContent).toContain('step 1');
        expect(banner?.textContent).toContain('read-mostly');
        const link = banner?.querySelector('a');
        expect(link?.getAttribute('href')).toBe('/projects/demo/qualification');
    });

    it('renders nothing in runner mode (the direct add flow is the entry)', async () => {
        vi.stubEnv('VITE_ASSESSMENT_MODE', 'runner');
        await render();
        expect(document.querySelector('[data-testid="compliance-components-banner"]')).toBeNull();
    });
});
