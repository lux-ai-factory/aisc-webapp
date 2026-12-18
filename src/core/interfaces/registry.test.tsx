// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import AppRoot from '../AppRoot';
import { InterfaceProvider } from './InterfaceContext';
import { defineInterface, isInterfaceDescriptor } from './defineInterface';
import { createInterfaceRegistry, getDefaultInterfaceRegistry } from './registry';
import { UI_INTERFACE_KEY } from './selection';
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
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
    window.localStorage.clear();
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
});
