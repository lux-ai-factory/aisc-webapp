// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import ViewInterfaceSection from './ViewInterfaceSection';
import { UiModeProvider, useUiMode } from '../context/UiModeContext';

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
    const { assessmentMode, complianceFlow } = useUiMode();
    return <div data-testid="probe">{`${assessmentMode}:${String(complianceFlow)}`}</div>;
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

describe('assessment mode — live toggle', () => {
    it('starts in runner (default) and switches to compliance live, then back', async () => {
        await render();
        expect(document.querySelector('[data-testid="probe"]')?.textContent).toBe('runner:false');

        await act(async () => buttonByText('Compliance')?.click());
        await act(async () => {});
        expect(document.querySelector('[data-testid="probe"]')?.textContent).toBe('compliance:true');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
        expect(window.localStorage.getItem('aisc.assessmentMode.v1.p1')).toBe('compliance');

        await act(async () => buttonByText('Runner')?.click());
        await act(async () => {});
        expect(document.querySelector('[data-testid="probe"]')?.textContent).toBe('runner:false');
    });
});
