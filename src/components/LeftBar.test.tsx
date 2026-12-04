// @vitest-environment jsdom
import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

// The sidebar reads the project name and the user's roles from context; stub
// them so the test renders the navigation without Keycloak or a project fetch.
vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({ roles: ['admin'], authenticated: true }),
}));
vi.mock('../context/ProjectContext', () => ({
    useProject: () => ({ projectName: 'myproj', projectUUID: 'p1' }),
}));

import LeftBar from './LeftBar';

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
    vi.clearAllMocks();
});

it('links to the Start evaluation page', async () => {
    await act(async () => {
        root.render(
            <MemoryRouter initialEntries={['/projects/myproj/overview']}>
                <LeftBar drawerWidth={240} expandedDrawerWidth={240} collapsed={false} />
            </MemoryRouter>,
        );
    });

    const link = Array.from(document.querySelectorAll('a')).find(
        (a) => (a.textContent ?? '').includes('Start evaluation'),
    );
    expect(link).toBeTruthy();
    expect(link?.getAttribute('href')).toBe('/projects/myproj/plugins/evaluation');
});
