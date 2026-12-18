// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

import AppShell from '../interfaces/classic/AppShell';
import AssessmentShell from '../interfaces/guided/shell/AssessmentShell';
import { InterfaceProvider } from './interfaces/InterfaceContext';
import { createInterfaceRegistry, getDefaultInterfaceRegistry } from './interfaces/registry';
import { defineInterface } from './interfaces/defineInterface';
import { UI_INTERFACE_KEY } from './interfaces/selection';
import InterfaceNavExtras from './InterfaceNavExtras';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({
        authenticated: true,
        username: 'alice',
        roles: ['admin'],
        login: () => {},
        logout: () => {},
    }),
}));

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

vi.mock('../components/TopBar', () => ({ default: () => <div data-testid="topbar" /> }));

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    window.localStorage.clear();
    vi.stubEnv('VITE_SHOW_CELERY_TASKS', 'false');
    vi.stubEnv('VITE_AUTH_ENABLED', 'false');
    window.matchMedia =
        window.matchMedia ||
        ((query: string) =>
            ({
                matches: false,
                media: query,
                onchange: null,
                addListener: () => {},
                removeListener: () => {},
                addEventListener: () => {},
                removeEventListener: () => {},
                dispatchEvent: () => false,
            }) as unknown as MediaQueryList);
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

function registryWith(shell: typeof AppShell | typeof AssessmentShell, nav: Parameters<typeof defineInterface>[0]["navigation"]) {
    const base = getDefaultInterfaceRegistry();
    return createInterfaceRegistry([
        ...base.list(),
        defineInterface({
            id: 'with-extras',
            name: 'With extras',
            look: { profile: shell === AssessmentShell ? 'assessment' : 'app' },
            shell,
            navigation: nav,
        }),
    ]);
}

describe('interface-contributed navigation', () => {
    it('renders extra links in the classic sidebar when the active interface supplies them, and not otherwise', async () => {
        const extras = [
            { label: 'Acme flow', group: 'Acme', projectPath: 'acme-flow' },
            { label: 'Acme Docs', group: 'Acme', to: '/docs' },
        ];
        const base = getDefaultInterfaceRegistry();
        const classicRegistry = createInterfaceRegistry([...base.list()]);
        window.localStorage.setItem(UI_INTERFACE_KEY, 'classic');

        await act(async () => {
            root.render(
                <MemoryRouter initialEntries={['/projects/demo/overview']}>
                    <InterfaceProvider registry={classicRegistry}>
                        <AppShell>
                            <span data-testid="page">page</span>
                        </AppShell>
                    </InterfaceProvider>
                </MemoryRouter>,
            );
        });
        await act(async () => {});
        expect(document.querySelector('.interface-nav-extras')).toBeNull();
        expect(Array.from(document.querySelectorAll('a')).some((a) => a.textContent?.includes('Acme flow'))).toBe(false);

        await act(async () => root.unmount());
        root = createRoot(container);
        const registry = registryWith(AppShell, extras);
        window.localStorage.setItem(UI_INTERFACE_KEY, 'with-extras');
        await act(async () => {
            root.render(
                <MemoryRouter initialEntries={['/projects/demo/overview']}>
                    <InterfaceProvider registry={registry}>
                        <AppShell>
                            <span data-testid="page">page</span>
                        </AppShell>
                    </InterfaceProvider>
                </MemoryRouter>,
            );
        });
        await act(async () => {});
        const links = Array.from(document.querySelectorAll('.MuiDrawer-root a')).map((a) => [
            (a.textContent ?? '').trim(),
            a.getAttribute('href'),
        ]);
        expect(links.some(([text, href]) => (text ?? '').includes('Acme flow') && href === '/projects/demo/acme-flow')).toBe(true);
        expect(links.some(([text, href]) => (text ?? '').includes('Acme Docs') && href === '/docs')).toBe(true);
    });

    it('renders extra links in the guided Manage menu when active, projectPath resolved inside a project', async () => {
        const extras = [
            { label: 'Acme flow', group: 'Acme', projectPath: 'acme-flow' },
            { label: 'Acme Docs', group: 'Acme', to: '/docs' },
        ];
        const registry = registryWith(AssessmentShell, extras);
        window.localStorage.setItem(UI_INTERFACE_KEY, 'with-extras');
        await act(async () => {
            root.render(
                <MemoryRouter initialEntries={['/projects/demo/overview']}>
                    <InterfaceProvider registry={registry}>
                        <AssessmentShell>
                            <span data-testid="page">page</span>
                        </AssessmentShell>
                    </InterfaceProvider>
                </MemoryRouter>,
            );
        });
        await act(async () => {});
        const menuLinks = Array.from(document.querySelectorAll('.assessment-menu a')).map((a) => [
            (a.textContent ?? '').trim(),
            a.getAttribute('href'),
        ]);
        expect(menuLinks).toContainEqual(['Acme flow', '/projects/demo/acme-flow']);
        expect(menuLinks).toContainEqual(['Acme Docs', '/docs']);

        // Not active interface (classic default): no extra link.
        await act(async () => root.unmount());
        root = createRoot(container);
        const base = getDefaultInterfaceRegistry();
        window.localStorage.setItem(UI_INTERFACE_KEY, 'classic');
        await act(async () => {
            root.render(
                <MemoryRouter initialEntries={['/projects/demo/overview']}>
                    <InterfaceProvider registry={createInterfaceRegistry([...base.list()])}>
                        <AssessmentShell>
                            <span data-testid="page">page</span>
                        </AssessmentShell>
                    </InterfaceProvider>
                </MemoryRouter>,
            );
        });
        await act(async () => {});
        expect(document.querySelector('.interface-nav-extras')).toBeNull();
    });

    it('skips projectPath navigation at root and still shows literal to links via helper', async () => {
        const entries = [
            { label: 'Acme Docs', group: 'Acme', to: '/docs' },
        ];
        await act(async () => {
            root.render(
                <MemoryRouter>
                    <InterfaceNavExtras entries={entries} />
                </MemoryRouter>,
            );
        });
        await act(async () => {});
        expect(document.querySelector('.interface-nav-extras')?.textContent).toContain('Acme Docs');
        expect(document.querySelector('.interface-nav-extras a')?.getAttribute('href')).toBe('/docs');
    });
});
