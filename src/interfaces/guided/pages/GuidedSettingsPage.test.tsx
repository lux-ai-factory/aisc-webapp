// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

import GuidedSettingsPage from './GuidedSettingsPage';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../../../context/ProjectContext', () => ({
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
vi.mock('./GuidedComponentsPage', () => ({
    default: () => <div data-testid="guided-components-mock">guided components</div>,
}));
vi.mock('../../../components/AISystemSettings', () => ({
    default: () => <div data-testid="shared-aisystem-mock" />,
}));
vi.mock('../../../components/ViewInterfaceSection', () => ({ default: () => null }));

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
});

describe('GuidedSettingsPage', () => {
    it('renders GuidedComponentsPage on the components tab instead of shared AISystemSettings', async () => {
        await act(async () => {
            root.render(
                <MemoryRouter initialEntries={['/projects/demo/settings#components']}>
                    <GuidedSettingsPage />
                </MemoryRouter>,
            );
        });
        await act(async () => {});
        expect(document.querySelector('[data-testid="guided-components-mock"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="shared-aisystem-mock"]')).toBeNull();
    });
});
