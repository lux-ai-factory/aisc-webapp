// @vitest-environment jsdom
//
// Settings (the app-profile route reachable from the sidebar Settings entry) includes the Members
// section. The heavy child sections are stubbed; the Members section runs against a fetch stub.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

import SettingsPage from './Settings';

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

vi.mock('../components/AISystemSettings', () => ({ default: () => null }));
vi.mock('../components/AdaptersSection', () => ({ default: () => null }));
vi.mock('../components/AssistantModelsSection', () => ({ default: () => null }));
vi.mock('../components/AllowedHostsSection', () => ({ default: () => null }));
vi.mock('../components/ViewInterfaceSection', () => ({ default: () => null }));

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

describe('SettingsPage', () => {
    it('renders the Members section (reachable from the app sidebar Settings entry)', async () => {
        await act(async () => {
            root.render(
                <MemoryRouter>
                    <SettingsPage />
                </MemoryRouter>,
            );
        });
        await act(async () => {});
        await act(async () => {});

        expect(document.querySelector('#members')).toBeTruthy();
        expect(document.querySelector('#members')?.textContent).toContain('Members');
        expect(document.querySelector('#members')?.textContent).toContain('owner@aisc.local');
        expect(urls.some((u) => u.includes('/projects/p1/members'))).toBe(true);
    });
});
