// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import MyApp from './MyApp';
import { InterfaceProvider } from './core/interfaces/InterfaceContext';
import { PluginInstallProvider } from './pluginCatalogue/PluginInstallContext';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

vi.mock('./context/AuthContext', () => ({
    useAuth: () => ({
        authenticated: true,
        username: 'alice',
        roles: ['admin'],
        login: () => {},
        logout: () => {},
    }),
}));

vi.mock('./context/ProjectContext', () => ({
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

// The chrome is not under test here; render it as a passthrough so Routes mount.
vi.mock('./interfaces/classic/AppShell', () => ({
    default: ({ children }: { children: React.ReactNode }) => <div data-testid="current-shell">{children}</div>,
}));
vi.mock('./interfaces/guided/shell/AssessmentShell', () => ({
    default: ({ children }: { children: React.ReactNode }) => <div data-testid="assessment-shell">{children}</div>,
}));
vi.mock('./interfaces/guided/pages/GuidedReportPage', () => ({
    default: () => <div data-testid="guided-report-page">guided report composer</div>,
}));

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({ ok: true, json: async () => [] }),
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

async function render(path: string) {
    await act(async () => {
        root.render(
            <QueryClientProvider client={queryClient}>
                <MemoryRouter initialEntries={[path]}>
                    <InterfaceProvider>
                        <PluginInstallProvider>
                            <MyApp />
                        </PluginInstallProvider>
                    </InterfaceProvider>
                </MemoryRouter>
            </QueryClientProvider>,
        );
    });
    await act(async () => {});
}

describe('MyApp — assessment-flow pages get the assessment scope', () => {
    it('wraps a assessment-flow page (logs) in .assessment-page under uiProfile=assessment', async () => {
        window.localStorage.setItem('aisc.uiProfile.v1', 'assessment');
        await render('/projects/demo/logs');
        expect(document.querySelector('[data-testid="assessment-shell"]')).toBeTruthy();
        expect(document.querySelector('.assessment-page')).toBeTruthy();
    });

    it('does not wrap an eval-running page under uiProfile=assessment', async () => {
        window.localStorage.setItem('aisc.uiProfile.v1', 'assessment');
        await render('/projects/demo/start-eval');
        expect(document.querySelector('.assessment-page')).toBeNull();
    });

    it('does not wrap anything under the default (current) profile', async () => {
        await render('/projects/demo/logs');
        expect(document.querySelector('[data-testid="current-shell"]')).toBeTruthy();
        expect(document.querySelector('.assessment-page')).toBeNull();
    });

    it('resolves a route through the active interface page override (guided report)', async () => {
        window.localStorage.setItem('aisc.uiInterface.v1', 'guided');
        await render('/projects/demo/report');
        expect(document.querySelector('[data-testid="assessment-shell"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="guided-report-page"]')).toBeTruthy();
    });
});
