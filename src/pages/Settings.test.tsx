// @vitest-environment jsdom
//
// Settings tabs + hash deep links. The heavy child sections are stubbed where
// noted; MembersSection runs against a fetch stub. Classic and guided share
// this page (tabs work in both).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';

import SettingsPage, { type SettingsTabKey } from './Settings';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({
        authenticated: true,
        username: 'owner@aisc.local',
        roles: [],
        token: undefined,
        login: () => {},
        logout: () => {},
    }),
}));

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

const aiProps = vi.hoisted(() => ({ presentation: 'app' }));
vi.mock('../components/AISystemSettings', () => ({
    default: ({ presentation = 'app' }: { presentation?: string }) => {
        aiProps.presentation = presentation;
        return <div data-testid="ai-settings-prop">{presentation}</div>;
    },
}));
vi.mock('../components/AdaptersSection', () => ({ default: () => null }));
vi.mock('../components/AssistantModelsSection', () => ({ default: () => null }));
vi.mock('../components/AllowedHostsSection', () => ({ default: () => null }));
vi.mock('../components/ViewInterfaceSection', () => ({ default: () => null }));

function LocationProbe() {
    const location = useLocation();
    return <span data-testid="location-hash">{location.hash}</span>;
}

let container: HTMLElement;
let root: Root;
let urls: string[];

beforeEach(() => {
    urls = [];
    vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string) => {
            urls.push(url);
            if (url.includes('/members')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => [
                        { subject: 'sub-owner', email: 'owner@aisc.local', role: 'owner' },
                    ],
                });
            }
            if (url.endsWith('/projects/p1')) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({ pid: 'p1', name: 'demo' }),
                });
            }
            return Promise.resolve({ ok: true, status: 200, json: async () => [] });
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

async function renderAt(
    path = '/projects/demo/settings',
    presentation: 'app' | 'assessment' = 'app',
    hiddenTabs?: SettingsTabKey[],
) {
    await act(async () => {
        root.render(
            <MemoryRouter key={`${path}:${presentation}:${(hiddenTabs ?? []).join(',')}`} initialEntries={[path]}>
                <LocationProbe />
                <SettingsPage presentation={presentation} hiddenTabs={hiddenTabs} />
            </MemoryRouter>,
        );
    });
    await act(async () => {});
    await act(async () => {});
}

function tabLabels(): string[] {
    return Array.from(document.querySelectorAll('[role="tab"]')).map(
        (t) => (t.textContent ?? '').trim(),
    );
}

function selectedTab(): string {
    const tab = document.querySelector('[role="tab"][aria-selected="true"]');
    return (tab?.textContent ?? '').trim();
}

function tabButton(label: string): HTMLElement {
    const tab = Array.from(document.querySelectorAll<HTMLElement>('[role="tab"]')).find(
        (t) => (t.textContent ?? '').trim() === label,
    );
    if (!tab) throw new Error(`tab not found: ${label}`);
    return tab;
}

async function click(el: HTMLElement) {
    await act(async () => {
        el.click();
    });
    await act(async () => {});
    await act(async () => {});
}

describe('SettingsPage — tabs + hash deep links', () => {
    it('renders tabs for every settings type and a deep link selects Members', async () => {
        await renderAt('/projects/demo/settings#members');
        expect(document.querySelector('[role="tablist"]')).toBeTruthy();
        expect(tabLabels()).toEqual([
            'Project',
            'AI system',
            'Connections',
            'Configuration',
            'Members',
            'Interface',
            'Danger',
        ]);
        expect(document.querySelectorAll('.MuiToggleButton-root').length).toBe(0);
        expect(selectedTab()).toBe('Members');
        expect(document.querySelector('[data-testid="location-hash"]')?.textContent).toBe(
            '#members',
        );
        expect(document.querySelector('#members')).toBeTruthy();
        expect(document.querySelector('#members')?.textContent).toContain('Members');
        expect(document.querySelector('#members')?.textContent).toContain('owner@aisc.local');
        expect(document.querySelector('#components')).toBeNull();
        expect(urls.some((u) => u.includes('/projects/p1/members'))).toBe(true);
    });

    it('defaults to Project and clicking Members updates the hash + mounts Members', async () => {
        await renderAt('/projects/demo/settings');
        expect(selectedTab()).toBe('Project');
        expect(document.querySelector('[data-testid="settings-panel-project"]')).toBeTruthy();
        expect(document.querySelector('#project')).toBeTruthy();
        expect(document.querySelector('#members')).toBeNull();
        expect(urls.some((u) => u.includes('/projects/p1/members'))).toBe(false);

        await click(tabButton('Members'));
        expect(selectedTab()).toBe('Members');
        expect(document.querySelector('[data-testid="location-hash"]')?.textContent).toBe(
            '#members',
        );
        expect(document.querySelector('#members')).toBeTruthy();
        expect(document.querySelector('#members')?.textContent).toContain('owner@aisc.local');
        expect(urls.some((u) => u.includes('/projects/p1/members'))).toBe(true);
    });

    it('deep links select the matching tab/panel for components, danger and interface', async () => {
        await renderAt('/projects/demo/settings#components');
        expect(selectedTab()).toBe('AI system');
        expect(document.querySelector('#components')).toBeTruthy();
        expect(document.querySelector('#members')).toBeNull();
        expect(urls.some((u) => u.includes('/projects/p1/members'))).toBe(false);

        // The old standalone Assistant models hash now lands on the shared
        // Components view (configurator selection lives there in both looks).
        await renderAt('/projects/demo/settings#assistant-models');
        expect(selectedTab()).toBe('AI system');
        expect(document.querySelector('#components')).toBeTruthy();
        expect(document.querySelector('#assistant-models')).toBeNull();
        expect(document.querySelector('[data-testid="location-hash"]')?.textContent).toBe('#components');

        await renderAt('/projects/demo/settings#delete-project');
        expect(selectedTab()).toBe('Danger');
        expect(document.querySelector('#delete-project')).toBeTruthy();
        expect(document.querySelector('#delete-project')?.textContent).toContain('Delete project');

        await renderAt('/projects/demo/settings#view-interface');
        expect(selectedTab()).toBe('Interface');
        expect(
            document.querySelector('[data-testid="settings-panel-view-interface"]'),
        ).toBeTruthy();
    });

    it('an unknown hash falls back to the Project tab', async () => {
        await renderAt('/projects/demo/settings#not-a-tab');
        expect(selectedTab()).toBe('Project');
        expect(document.querySelector('[data-testid="settings-panel-project"]')).toBeTruthy();
    });

    it('passes the interface presentation prop to the components section', async () => {
        await renderAt('/projects/demo/settings#components', 'app');
        expect(aiProps.presentation).toBe('app');
        expect(document.querySelector('[data-testid="ai-settings-prop"]')?.textContent).toBe('app');
        await renderAt('/projects/demo/settings#components', 'assessment');
        expect(aiProps.presentation).toBe('assessment');
        expect(document.querySelector('[data-testid="ai-settings-prop"]')?.textContent).toBe('assessment');
    });

    it('renders an interface-supplied componentsView instead of shared AISystemSettings', async () => {
        await act(async () => {
            root.render(
                <MemoryRouter initialEntries={['/projects/demo/settings#components']}>
                    <SettingsPage
                        presentation="assessment"
                        componentsView={<div data-testid="custom-components">custom view</div>}
                    />
                </MemoryRouter>,
            );
        });
        await act(async () => {});
        expect(document.querySelector('[data-testid="custom-components"]')?.textContent).toBe('custom view');
        expect(document.querySelector('[data-testid="ai-settings-prop"]')).toBeNull();
    });

    it('both looks omit the standalone Assistant models tab and fall back its old hash to components', async () => {
        for (const presentation of ['assessment', 'app'] as const) {
            await renderAt('/projects/demo/settings#components', presentation);
            expect(tabLabels()).toEqual([
                'Project',
                'AI system',
                'Connections',
                'Configuration',
                'Members',
                'Interface',
                'Danger',
            ]);
            expect(tabLabels()).not.toContain('Assistant models');
            expect(selectedTab()).toBe('AI system');

            await renderAt('/projects/demo/settings#assistant-models', presentation);
            expect(selectedTab()).toBe('AI system');
            expect(document.querySelector('[data-testid="location-hash"]')?.textContent).toBe('#components');
            expect(document.querySelector('#assistant-models')).toBeNull();
            expect(document.querySelector('#components')).toBeTruthy();
        }
    });

    it('still honors interface-supplied hidden tabs with a safe fallback', async () => {
        await renderAt('/projects/demo/settings#connections', 'assessment', ['connections']);
        expect(tabLabels()).not.toContain('Connections');
        expect(selectedTab()).toBe('Project');
        expect(document.querySelector('#connections')).toBeNull();
    });

    it('shows the masked secret snippet in Configuration cards and hints it on edit', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockImplementation((url: string) => {
                urls.push(url);
                if (url.endsWith('/project/settings/p1')) {
                    return Promise.resolve({
                        ok: true,
                        status: 200,
                        json: async () => [
                            {
                                pid: 's1', category: 'secrets', key: 'api_key', name: 'API key',
                                masked_value: 'abcd...wxyz', json_value: {}, created_at: '', updated_at: '',
                            },
                            {
                                pid: 's2', category: 'secrets', key: 'empty_key', name: 'Empty secret',
                                masked_value: '', json_value: {}, created_at: '', updated_at: '',
                            },
                        ],
                    });
                }
                return Promise.resolve({ ok: true, status: 200, json: async () => [] });
            }),
        );
        await renderAt('/projects/demo/settings#configuration');
        const text = document.body.textContent ?? '';
        expect(text).toContain('Secret · abcd...wxyz');
        expect(text).toContain('Secret · not set');
        expect(text).not.toContain('•••••••• (secret)');
        expect(text).not.toContain('•••••••• (key)');

        // The edit dialog hints the current masked value without prefilling the new-secret field.
        const editButton = document.querySelector('button svg[data-testid="EditIcon"]')?.closest('button') as HTMLElement | null;
        expect(editButton).toBeTruthy();
        await click(editButton!);
        expect(document.body.textContent ?? '').toContain('Current: abcd...wxyz');
    });
});
