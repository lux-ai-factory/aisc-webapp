// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

import ProjectHome from './ProjectHome';
import { UiModeProvider } from '../context/UiModeContext';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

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

beforeEach(() => {
    window.localStorage.clear();
    // assessment profile + default (runner) mode
    window.localStorage.setItem('aisc.uiProfile.v1', 'assessment');
    vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string) => {
            if (url.endsWith('/projects/p1')) {
                return Promise.resolve({ ok: true, json: async () => ({ plugins: [], components: [] }) });
            }
            return Promise.resolve({ ok: true, json: async () => [] });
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
            <MemoryRouter initialEntries={['/projects/demo/overview']}>
                <UiModeProvider>
                    <ProjectHome />
                </UiModeProvider>
            </MemoryRouter>,
        );
    });
    await act(async () => {});
}

describe('ProjectHome — runner landing (assessment profile)', () => {
    it('renders the runner steps and NOT the compliance front-steps', async () => {
        await render();
        expect(document.querySelector('.assessment-run-steps')).toBeTruthy();
        // no numbered compliance plan
        expect(document.querySelector('.assessment-landing-plan')).toBeNull();
        expect(document.body.textContent).not.toContain('Qualify the AI system');
        expect(document.body.textContent).not.toContain('Set control objectives');
        // runner steps
        expect(document.body.textContent).toContain('Run the tests');
        expect(document.body.textContent).toContain('See the results');
        expect(document.body.textContent).toContain('Compose the report');
        // No overview section cards in the assessment look either.
        expect(document.querySelectorAll('.MuiCard-root').length).toBe(0);
    });
});
