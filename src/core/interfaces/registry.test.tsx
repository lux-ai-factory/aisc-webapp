// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import AppRoot from '../AppRoot';
import { InterfaceProvider, useInterface } from './InterfaceContext';
import { defineInterface, isInterfaceDescriptor } from './defineInterface';
import { createInterfaceRegistry, getDefaultInterfaceRegistry } from './registry';
import { UI_INTERFACE_KEY } from './selection';
import { routeIdForPathname } from '../routes/matcher';
import { resolveInterfaceNavigation } from './navigation';
import { PluginInstallProvider } from '../../pluginCatalogue/PluginInstallContext';
import { ProjectProvider } from '../../context/ProjectContext';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../../context/AuthContext', () => ({
    useAuth: () => ({
        authenticated: true,
        username: 'alice',
        roles: ['admin'],
        login: () => {},
        logout: () => {},
    }),
}));

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
    window.localStorage.clear();
    vi.unstubAllGlobals();
});

describe('interface contract + registry injection seam', () => {
    it('defineInterface fills defaults and rejects invalid descriptors', () => {
        const descriptor = defineInterface({
            id: 'demo-interface',
            name: 'Demo',
            look: { profile: 'app' },
            shell: ({ children }) => <>{children}</>,
        });
        expect(descriptor.description).toBe('');
        expect(descriptor.order).toBe(100);
        expect(descriptor.look.assessmentMode).toBe('runner');
        expect(descriptor.pages).toEqual({});
        expect(descriptor.embeddedRoutes).toEqual([]);
        expect(isInterfaceDescriptor(descriptor)).toBe(true);
        expect(() =>
            defineInterface({
                id: 'Bad Id',
                name: 'Bad',
                look: { profile: 'app' },
                shell: ({ children }) => <>{children}</>,
            }),
        ).toThrow(/slug/);
    });

    it('auto-discovers classic and guided and sorts deterministically by order/name', () => {
        const registry = getDefaultInterfaceRegistry();
        expect(registry.list().map((i) => i.id)).toEqual(['classic', 'guided']);
        const custom = createInterfaceRegistry([
            ...registry.list(),
            defineInterface({
                id: 'aaa-first-by-name',
                name: 'Aaa',
                order: 10,
                look: { profile: 'app' },
                shell: ({ children }) => <>{children}</>,
            }),
            defineInterface({
                id: 'zzz-same-order',
                name: 'Zzz',
                order: 10,
                look: { profile: 'app' },
                shell: ({ children }) => <>{children}</>,
            }),
        ]);
        expect(custom.list().map((i) => i.id)).toEqual([
            'classic',
            'guided',
            'aaa-first-by-name',
            'zzz-same-order',
        ]);
    });

    it('a synthetic interface registered by folder-style module supplies its own shell and page override', async () => {
        const base = getDefaultInterfaceRegistry();
        const synthetic = defineInterface({
            id: 'experiment',
            name: 'Experiment',
            description: 'Synthetic test interface',
            order: 3,
            look: { profile: 'experiment-profile', assessmentMode: 'experimental-flow' },
            shell: ({ children }) => (
                <div data-testid="synthetic-shell">{children}</div>
            ),
            pages: {
                home: () => <div data-testid="synthetic-home">synthetic home page</div>,
            },
            embeddedRoutes: ['project-overview'],
        });
        const registry = createInterfaceRegistry([
            ...base.list(),
            { default: synthetic }, // folder module default export shape
        ]);
        expect(registry.get('experiment')?.shell).toBe(synthetic.shell);
        window.localStorage.setItem(UI_INTERFACE_KEY, 'experiment');

        await act(async () => {
            root.render(
                <QueryClientProvider client={queryClient}>
                    <MemoryRouter initialEntries={['/']}>
                        <ProjectProvider>
                            <InterfaceProvider registry={registry}>
                                <PluginInstallProvider>
                                    <AppRoot />
                                </PluginInstallProvider>
                            </InterfaceProvider>
                        </ProjectProvider>
                    </MemoryRouter>
                </QueryClientProvider>,
            );
        });
        await act(async () => {});

        expect(document.querySelector('[data-testid="synthetic-shell"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="synthetic-home"]')?.textContent).toBe(
            'synthetic home page',
        );
        expect(document.documentElement.getAttribute('data-ui-interface')).toBe('experiment');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('experiment-profile');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe(
            'experimental-flow',
        );
    });

    it('validates extra routes and navigation definitions', () => {
        const shell = ({ children }: { children: React.ReactNode }) => <>{children}</>;
        const base = { name: 'Bad', look: { profile: 'app' }, shell };
        expect(() => defineInterface({ ...base, id: 'bad-route-id', routes: [{ id: 'Bad Id', path: '/x', page: () => <div /> }] })).toThrow(/slug/);
        expect(() => defineInterface({ ...base, id: 'bad-route-path', routes: [{ id: 'x', path: 'no-slash', page: () => <div /> }] })).toThrow(/start with/);
        expect(() => defineInterface({ ...base, id: 'dup-core-id', routes: [{ id: 'home', path: '/x', page: () => <div /> }] })).toThrow(/duplicate route id/);
        expect(() => defineInterface({ ...base, id: 'dup-core-path', routes: [{ id: 'x', path: '/', page: () => <div /> }] })).toThrow(/duplicate route path/);
        expect(() => defineInterface({ ...base, id: 'dup-own', routes: [
            { id: 'x', path: '/x', page: () => <div /> },
            { id: 'x', path: '/y', page: () => <div /> },
        ] })).toThrow(/duplicate route id/);
        expect(() => defineInterface({ ...base, id: 'missing-target', routes: [{ id: 'x', path: '/x' }] })).toThrow(/either page or redirectTo/);
        expect(() => defineInterface({ ...base, id: 'both-target', routes: [{ id: 'x', path: '/x', page: () => <div />, redirectTo: '/y' }] })).toThrow(/either page or redirectTo/);
        expect(() => defineInterface({ ...base, id: 'no-nav-target', navigation: [{ label: 'X' }] })).toThrow(/exactly one of to or projectPath/);
        expect(() => defineInterface({ ...base, id: 'both-nav-target', navigation: [{ label: 'X', to: '/x', projectPath: 'x' }] })).toThrow(/exactly one of to or projectPath/);
        expect(() => defineInterface({ ...base, id: 'bad-nav-to', navigation: [{ label: 'X', to: 'relative' }] })).toThrow(/start with/);
        expect(() => defineInterface({ ...base, id: 'no-nav-label', navigation: [{ label: ' ', to: '/x' }] })).toThrow(/label/);
    });

    it('supports interface-contributed routes, pageScope and navigation via the registry', async () => {
        const base = getDefaultInterfaceRegistry();
        const AcmeShell = ({ children }: { children: React.ReactNode }) => {
            const { isEmbedded, navigation } = useInterface();
            return (
                <div
                    data-testid="acme-shell"
                    data-embedded={String(isEmbedded('/projects/demo/acme-flow'))}
                    data-nav={JSON.stringify(navigation)}
                >
                    {children}
                </div>
            );
        };
        const AcmePage = () => <div data-testid="acme-page">acme flow page</div>;
        const synthetic = defineInterface({
            id: 'acme',
            name: 'Acme',
            description: 'Extra route demo',
            order: 4,
            look: { profile: 'app', assessmentMode: 'runner' },
            shell: AcmeShell,
            pageScope: ({ children }) => <div data-testid="acme-scope">{children}</div>,
            routes: [
                {
                    id: 'acme-flow',
                    name: 'Acme flow',
                    path: '/projects/:project_name/acme-flow',
                    page: AcmePage,
                    projectScoped: true,
                    assessmentPage: true,
                },
                {
                    id: 'acme-redirect',
                    path: '/acme-old',
                    redirectTo: '/acme-target',
                },
                {
                    id: 'acme-target',
                    path: '/acme-target',
                    page: () => <div data-testid="acme-target">acme target</div>,
                },
            ],
            navigation: [
                { label: 'Acme flow', group: 'Acme', projectPath: 'acme-flow' },
                { label: 'Acme root', group: 'Acme', to: '/acme-target' },
            ],
            embeddedRoutes: ['acme-flow'],
        });
        const registry = createInterfaceRegistry([...base.list(), synthetic]);
        expect(routeIdForPathname('/projects/demo/acme-flow', synthetic)).toBe('acme-flow');
        expect(routeIdForPathname('/acme-target', synthetic)).toBe('acme-target');
        expect(routeIdForPathname('/projects/demo/acme-flow', base.get('classic'))).toBeNull();
        window.localStorage.setItem(UI_INTERFACE_KEY, 'acme');

        await act(async () => {
            root.render(
                <QueryClientProvider client={queryClient}>
                    <MemoryRouter initialEntries={['/projects/demo/acme-flow']}>
                        <ProjectProvider>
                            <InterfaceProvider registry={registry}>
                                <PluginInstallProvider>
                                    <AppRoot />
                                </PluginInstallProvider>
                            </InterfaceProvider>
                        </ProjectProvider>
                    </MemoryRouter>
                </QueryClientProvider>,
            );
        });
        await act(async () => {});

        expect(document.querySelector('[data-testid="acme-shell"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="acme-scope"] [data-testid="acme-page"]')?.textContent).toBe('acme flow page');
        const shell = document.querySelector('[data-testid="acme-shell"]')!;
        expect(shell.getAttribute('data-embedded')).toBe('true');
        const nav = JSON.parse(shell.getAttribute('data-nav') ?? '[]') as Array<{ label: string; to: string }>;
        expect(nav.map((entry) => [entry.label, entry.to])).toEqual([['Acme root', '/acme-target']]);
    });

    it('resolves projectPath navigation only inside a project', () => {
        const descriptor = {
            navigation: [
                { label: 'Project flow', group: 'Flow', projectPath: 'acme-flow' },
                { label: 'Root link', group: 'Flow', to: '/root-link' },
            ],
        };
        expect(resolveInterfaceNavigation(descriptor, null)).toEqual([
            { label: 'Root link', group: 'Flow', to: '/root-link', icon: undefined, monitoring: undefined, embedded: undefined },
        ]);
        expect(resolveInterfaceNavigation(descriptor, 'demo')).toEqual([
            { label: 'Project flow', group: 'Flow', to: '/projects/demo/acme-flow', icon: undefined, monitoring: undefined, embedded: undefined },
            { label: 'Root link', group: 'Flow', to: '/root-link', icon: undefined, monitoring: undefined, embedded: undefined },
        ]);
    });
});
