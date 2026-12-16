// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// Auth + project are mocked; the shell reads realm roles and the current project.
const h = vi.hoisted(() => ({
    auth: { authenticated: true, username: 'alice', roles: ['admin'] as string[] },
    project: { projectName: 'demo' as string | null },
}));

vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({
        authenticated: h.auth.authenticated,
        username: h.auth.username,
        roles: h.auth.roles,
        login: () => {},
        logout: () => {},
    }),
}));

vi.mock('../context/ProjectContext', () => ({
    useProject: () => ({
        projectUUID: 'p1',
        projectName: h.project.projectName,
        setProjectUUID: () => {},
        setProjectName: () => {},
        fileUploadingPids: new Set<string>(),
        addFileUploadingPid: () => {},
        removeFileUploadingPid: () => {},
    }),
}));

// The shell reads these at module scope, so stub them before the dynamic import.
let AssessmentShell: (props: { children: React.ReactNode }) => React.ReactElement;

beforeAll(async () => {
    vi.stubEnv('VITE_SHOW_CELERY_TASKS', 'true');
    vi.stubEnv('VITE_AUTH_ENABLED', 'true');
    AssessmentShell = (await import('./AssessmentShell')).default;
});

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    h.auth = { authenticated: true, username: 'alice', roles: ['admin'] };
    h.project = { projectName: 'demo' };
    vi.stubEnv('VITE_KEYCLOAK_URL', 'http://localhost:8081');
    vi.stubEnv('VITE_KEYCLOAK_REALM', 'aisc');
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

async function render(path = '/projects/demo/overview') {
    await act(async () => {
        root.render(
            <MemoryRouter initialEntries={[path]}>
                <AssessmentShell>
                    <div data-testid="page">page-content</div>
                </AssessmentShell>
            </MemoryRouter>,
        );
    });
    await act(async () => {});
}

describe('AssessmentShell', () => {
    it('renders the branded topbar + Manage and no left sidebar, with the page inside', async () => {
        await render();
        expect(document.querySelector('.assessment-shell')).toBeTruthy();
        expect(document.querySelector('.assessment-topbar')).toBeTruthy();
        expect(document.querySelector('.assessment-title')?.textContent).toContain(
            'AI Assessment Sandbox Configurator',
        );
        expect(document.querySelector('.assessment-manage')).toBeTruthy();
        expect(document.querySelector('.MuiDrawer-root')).toBeNull();
        expect(document.querySelector('[data-testid="page"]')?.textContent).toBe('page-content');
        expect(document.body.textContent).toContain('alice');
    });

    it('links Manage entries to the existing project routes', async () => {
        await render();
        const links = Array.from(document.querySelectorAll('.assessment-menu a')) as HTMLAnchorElement[];
        const hrefs = links.map((a) => a.getAttribute('href'));
        expect(hrefs).toContain('/projects/demo/overview');
        expect(hrefs).toContain('/projects/demo/settings#components');
        expect(hrefs).toContain('/projects/demo/settings#assistant-models');
        expect(hrefs).toContain('/projects/demo/settings#view-interface');
        expect(hrefs).toContain('/projects/demo/settings#members');
        expect(hrefs).toContain('/projects/demo/settings#delete-project');
        expect(hrefs).toContain('/projects/demo/logs');
        expect(hrefs).toContain('/projects/demo/tasks');
        // The in-project menu stays as it was (My account is home-only).
        expect(document.body.textContent).not.toContain('My account');
    });

    it('shows Manage on home with only My account linking to the Keycloak account console', async () => {
        await render('/');
        expect(document.querySelector('.assessment-manage')).toBeTruthy();
        const links = Array.from(document.querySelectorAll('.assessment-menu a')) as HTMLAnchorElement[];
        expect(links.length).toBe(1);
        expect(links[0].textContent).toBe('My account');
        expect(links[0].getAttribute('href')).toBe(
            'http://localhost:8081/realms/aisc/account/',
        );
    });

    it('is role-gated: admin tools only for admins', async () => {
        h.auth = { authenticated: true, username: 'bob', roles: [] };
        await render();
        const text = document.body.textContent ?? '';
        expect(text).not.toContain('Background tasks');
        // non-admin Manage still has the member links
        expect(text).toContain('Components & connections');
    });

    it('shows the back link only inside a project (Manage is on home too)', async () => {
        await render('/');
        expect(document.querySelector('.assessment-back')).toBeNull();
        expect(document.querySelector('.assessment-manage')).toBeTruthy();
    });
});
