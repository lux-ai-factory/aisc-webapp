// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import ViewInterfaceSection from './ViewInterfaceSection';
import { UiModeProvider, useUiMode } from '../context/UiModeContext';
import { UI_MODE_KEY } from '../lib/presentation';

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

function Probe() {
    const { mode, assessmentMode, complianceFlow, assessmentShell, uiProfile } = useUiMode();
    return (
        <div data-testid="probe">
            {`${mode}:${uiProfile}:${assessmentMode}:${String(assessmentShell)}:${String(complianceFlow)}`}
        </div>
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
    document.documentElement.removeAttribute('data-assessment-mode');
    document.documentElement.removeAttribute('data-ui-profile');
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
            <UiModeProvider>
                <Probe />
                <ViewInterfaceSection />
            </UiModeProvider>,
        );
    });
    await act(async () => {});
}

describe('single mode — derived workflow values live', () => {
    it('starts Classic (app/runner) and Guided derives assessment/compliance live, then back', async () => {
        await render();
        expect(document.querySelector('[data-testid="probe"]')?.textContent).toBe(
            'classic:app:runner:false:false',
        );

        await act(async () => buttonByText('Guided')?.click());
        await act(async () => {});
        expect(document.querySelector('[data-testid="probe"]')?.textContent).toBe(
            'guided:assessment:compliance:true:true',
        );
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
        expect(document.documentElement.getAttribute('data-ui-mode')).toBe('guided');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('guided');

        await act(async () => buttonByText('Classic')?.click());
        await act(async () => {});
        expect(document.querySelector('[data-testid="probe"]')?.textContent).toBe(
            'classic:app:runner:false:false',
        );
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('app');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('runner');
        expect(document.documentElement.getAttribute('data-ui-mode')).toBe('classic');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('classic');
    });
});
