// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import AssessmentPage from './AssessmentPage';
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
});

async function render() {
    await act(async () => {
        root.render(
            <UiModeProvider>
                <AssessmentPage>
                    <div data-testid="page">page-content</div>
                </AssessmentPage>
            </UiModeProvider>,
        );
    });
    await act(async () => {});
}

describe('AssessmentPage', () => {
    it('wraps its children in .assessment-page under uiProfile=assessment', async () => {
        window.localStorage.setItem('aisc.uiProfile.v1', 'assessment');
        await render();
        const wrapper = document.querySelector('.assessment-page');
        expect(wrapper).toBeTruthy();
        expect(wrapper?.querySelector('[data-testid="page"]')?.textContent).toBe('page-content');
    });

    it('renders children unchanged (no wrapper) under the default profile', async () => {
        await render();
        expect(document.querySelector('.assessment-page')).toBeNull();
        expect(document.querySelector('[data-testid="page"]')?.textContent).toBe('page-content');
    });
});
