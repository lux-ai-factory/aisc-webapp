// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import ViewInterfaceSection from './ViewInterfaceSection';
import { InterfaceProvider } from '../core/interfaces/InterfaceContext';
import { useUiMode } from '../context/UiModeContext';
import { UI_INTERFACE_KEY } from '../core/interfaces/selection';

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

function radio(id: string): HTMLInputElement {
    return document.querySelector(`input[type="radio"][value="${id}"]`) as HTMLInputElement;
}

beforeEach(() => {
    window.localStorage.clear();
    vi.stubEnv('VITE_UI_INTERFACE', 'APP_UI_INTERFACE');
    vi.stubEnv('VITE_UI_PROFILE', 'APP_UI_PROFILE');
    vi.stubEnv('VITE_ASSESSMENT_MODE', 'APP_ASSESSMENT_MODE');
    document.documentElement.removeAttribute('data-assessment-mode');
    document.documentElement.removeAttribute('data-ui-profile');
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
                <Probe />
                <ViewInterfaceSection />
            </InterfaceProvider>,
        );
    });
    await act(async () => {});
}

describe('interface derived facade live', () => {
    it('starts Classic (app/runner) and Guided derives assessment/compliance live, then back', async () => {
        await render();
        expect(document.querySelector('[data-testid="probe"]')?.textContent).toBe(
            'classic:app:runner:false:false',
        );

        await act(async () => radio('guided').click());
        await act(async () => {});
        expect(document.querySelector('[data-testid="probe"]')?.textContent).toBe(
            'guided:assessment:compliance:true:true',
        );
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
        expect(document.documentElement.getAttribute('data-ui-interface')).toBe('guided');
        expect(document.documentElement.getAttribute('data-ui-mode')).toBe('guided');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('guided');

        await act(async () => radio('classic').click());
        await act(async () => {});
        expect(document.querySelector('[data-testid="probe"]')?.textContent).toBe(
            'classic:app:runner:false:false',
        );
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('app');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('runner');
        expect(document.documentElement.getAttribute('data-ui-interface')).toBe('classic');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('classic');
    });
});
