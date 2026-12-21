// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { InterfaceProvider } from '../../../core/interfaces/InterfaceContext';
import { UI_INTERFACE_KEY } from '../../../core/interfaces/selection';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// Auth + project are mocked; the shell reads realm roles and the current project.
const h = vi.hoisted(() => ({
    auth: { authenticated: true, username: 'alice', roles: ['admin'] as string[] },
    project: { projectName: 'demo' as string | null },
}));

vi.mock('../../../context/AuthContext', () => ({
    useAuth: () => ({
        authenticated: h.auth.authenticated,
        username: h.auth.username,
        roles: h.auth.roles,
        login: () => {},
        logout: () => {},
    }),
}));

vi.mock('../../../context/ProjectContext', () => ({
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
let hasRendered = false;

beforeEach(() => {
    h.auth = { authenticated: true, username: 'alice', roles: ['admin'] };
    h.project = { projectName: 'demo' };
    vi.stubEnv('VITE_SHOW_CELERY_TASKS', 'true');
    vi.stubEnv('VITE_AUTH_ENABLED', 'true');
    vi.stubEnv('VITE_KEYCLOAK_URL', 'http://localhost:8081');
    vi.stubEnv('VITE_KEYCLOAK_REALM', 'aisc');
    window.localStorage.clear();
    window.localStorage.setItem(UI_INTERFACE_KEY, 'guided');
    hasRendered = false;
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
    hasRendered = true;
    await act(async () => {
        root.render(
            <MemoryRouter initialEntries={[path]}>
                <InterfaceProvider>
                    <AssessmentShell>
                        <div data-testid="page">page-content</div>
                    </AssessmentShell>
                </InterfaceProvider>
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
        expect(hrefs).not.toContain('/projects/demo/settings#assistant-models');
        expect(document.body.textContent ?? '').not.toContain('Assistant models & keys');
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


function crumbNav(): HTMLElement | null {
    return document.querySelector('nav[aria-label="Breadcrumb"]');
}

function backLink(): HTMLAnchorElement | null {
    return crumbNav()?.querySelector('.assessment-crumb-back') as HTMLAnchorElement | null;
}

function crumbItems(): { text: string; href: string | null; current: boolean }[] {
    return Array.from(crumbNav()?.querySelectorAll('.assessment-crumb-item') ?? []).map((li) => {
        const link = li.querySelector('a');
        const current = li.querySelector('[aria-current="page"]');
        return {
            text: (li.textContent ?? '').trim(),
            href: link?.getAttribute('href') ?? null,
            current: Boolean(current),
        };
    });
}

async function renderFresh(path: string) {
    if (hasRendered) {
        await act(async () => root.unmount());
        container.innerHTML = '';
        root = createRoot(container);
    }
    await render(path);
}

describe('AssessmentShell — guided flow breadcrumb / parent bar', () => {
    it('shows no breadcrumb on the overview landing or home, while the topbar Projects back stays', async () => {
        await render('/projects/demo/overview');
        expect(crumbNav()).toBeNull();
        expect(document.querySelector('.assessment-back')).toBeTruthy();
        expect(document.querySelector('.assessment-back')?.textContent).toContain('Projects');
        await renderFresh('/');
        expect(crumbNav()).toBeNull();
        expect(document.querySelector('.assessment-back')).toBeNull();
    });

    it('Qualification: overview parent/back + step 1 trail with aria-current', async () => {
        await render('/projects/demo/qualification');
        expect(crumbNav()).toBeTruthy();
        expect(backLink()?.getAttribute('href')).toBe('/projects/demo/overview');
        expect(backLink()?.textContent).toContain('Project overview');
        expect(crumbItems()).toEqual([
            { text: 'Project overview', href: '/projects/demo/overview', current: false },
            { text: 'Step 1 · Qualify the AI system', href: null, current: true },
        ]);
        expect(document.querySelector('[aria-current="page"]')?.textContent).toBe(
            'Step 1 · Qualify the AI system',
        );
        expect(document.querySelector('.assessment-back')).toBeTruthy();
    });

    it('Control objectives root + subpages: parent/back and linked step 2 trail', async () => {
        await render('/projects/demo/control-objectives');
        expect(backLink()?.getAttribute('href')).toBe('/projects/demo/overview');
        expect(crumbItems()).toEqual([
            { text: 'Project overview', href: '/projects/demo/overview', current: false },
            { text: 'Step 2 · Control objectives', href: null, current: true },
        ]);

        for (const [path, label] of [
            ['/projects/demo/control-objectives/catalogue', 'Objective catalogue'],
            ['/projects/demo/control-objectives/sets', 'Custom objective sets'],
            ['/projects/demo/control-objectives/profiles', 'Objective profiles'],
        ] as const) {
            await renderFresh(path);
            expect(backLink()?.getAttribute('href')).toBe('/projects/demo/control-objectives');
            expect(backLink()?.textContent).toContain('Control objectives');
            expect(crumbItems()).toEqual([
                { text: 'Project overview', href: '/projects/demo/overview', current: false },
                {
                    text: 'Step 2 · Control objectives',
                    href: '/projects/demo/control-objectives',
                    current: false,
                },
                { text: label, href: null, current: true },
            ]);
            expect(document.querySelector('[aria-current="page"]')?.textContent).toBe(label);
        }
    });

    it('Step 4 hub: overview parent/back + step 4 current', async () => {
        await render('/projects/demo/evidence');
        expect(backLink()?.getAttribute('href')).toBe('/projects/demo/overview');
        expect(backLink()?.textContent).toContain('Project overview');
        expect(crumbItems()).toEqual([
            { text: 'Project overview', href: '/projects/demo/overview', current: false },
            { text: 'Step 4 · AI Assessment Sandbox', href: null, current: true },
        ]);
    });

    it('Step 4 children: back to AI Assessment Sandbox + linked overview/step 4 trail', async () => {
        for (const [path, label] of [
            ['/projects/demo/checklists', 'Answer checklists'],
            ['/projects/demo/evidence-map', 'Evidence map'],
            ['/projects/demo/sandbox', 'Run tests'],
            ['/projects/demo/dashboard', 'Results'],
            ['/projects/demo/report', 'Report'],
        ] as const) {
            await renderFresh(path);
            expect(backLink()?.getAttribute('href'), path).toBe('/projects/demo/evidence');
            expect(backLink()?.textContent, path).toContain('AI Assessment Sandbox');
            expect(crumbItems(), path).toEqual([
                { text: 'Project overview', href: '/projects/demo/overview', current: false },
                {
                    text: 'Step 4 · AI Assessment Sandbox',
                    href: '/projects/demo/evidence',
                    current: false,
                },
                { text: label, href: null, current: true },
            ]);
            expect(document.querySelector('[aria-current="page"]')?.textContent, path).toBe(label);
        }
    });

    it('shows the breadcrumb above the embedded classic view on runner routes like sandbox', async () => {
        await render('/projects/demo/sandbox');
        const nav = crumbNav();
        const main = document.querySelector('.assessment-main');
        expect(nav).toBeTruthy();
        expect(main).toBeTruthy();
        // The bar is rendered before main in document order, above the embedded area.
        expect(nav!.compareDocumentPosition(main!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(document.querySelector('.assessment-embed')).toBeTruthy();
        expect(document.querySelector('.leftbar-embedded')).toBeTruthy();
        expect(backLink()?.getAttribute('href')).toBe('/projects/demo/evidence');
        expect(document.querySelector('[aria-current="page"]')?.textContent).toBe('Run tests');
    });

    it('Run tests overview + classic plugin evaluation routes map under Step 4 / Run tests', async () => {
        await render('/projects/demo/evaluations-overview');
        expect(backLink()?.getAttribute('href')).toBe('/projects/demo/evidence');
        expect(backLink()?.textContent).toContain('AI Assessment Sandbox');
        expect(crumbItems()).toEqual([
            { text: 'Project overview', href: '/projects/demo/overview', current: false },
            {
                text: 'Step 4 · AI Assessment Sandbox',
                href: '/projects/demo/evidence',
                current: false,
            },
            { text: 'Run tests', href: null, current: true },
        ]);

        await renderFresh('/projects/demo/plugins/evaluation');
        expect(backLink()?.getAttribute('href')).toBe('/projects/demo/evaluations-overview');
        expect(backLink()?.textContent).toContain('Run tests');
        expect(crumbItems()).toEqual([
            { text: 'Project overview', href: '/projects/demo/overview', current: false },
            {
                text: 'Step 4 · AI Assessment Sandbox',
                href: '/projects/demo/evidence',
                current: false,
            },
            {
                text: 'Run tests',
                href: '/projects/demo/evaluations-overview',
                current: false,
            },
            { text: 'Start Evaluations', href: null, current: true },
        ]);

        await renderFresh('/projects/demo/plugins/evaluations');
        expect(backLink()?.getAttribute('href')).toBe('/projects/demo/evaluations-overview');
        expect(crumbItems()).toEqual([
            { text: 'Project overview', href: '/projects/demo/overview', current: false },
            {
                text: 'Step 4 · AI Assessment Sandbox',
                href: '/projects/demo/evidence',
                current: false,
            },
            {
                text: 'Run tests',
                href: '/projects/demo/evaluations-overview',
                current: false,
            },
            { text: 'Evaluations', href: null, current: true },
        ]);

        await renderFresh('/projects/demo/plugins/evaluations/tasks');
        expect(backLink()?.getAttribute('href')).toBe('/projects/demo/plugins/evaluations');
        expect(backLink()?.textContent).toContain('Evaluations');
        expect(crumbItems()[crumbItems().length - 1]).toEqual({
            text: 'Tasks',
            href: null,
            current: true,
        });

        await renderFresh('/projects/demo/plugins/agentdojo');
        expect(backLink()?.getAttribute('href')).toBe('/projects/demo/plugins');
        expect(backLink()?.textContent).toContain('Plugins');
        expect(crumbItems()[crumbItems().length - 1]).toEqual({
            text: 'Agentdojo',
            href: null,
            current: true,
        });
    });

    it('Checklist detail route: back to Answer checklists with linked step 4 trail', async () => {
        await render('/projects/demo/checklists/cl1');
        expect(backLink()?.getAttribute('href')).toBe('/projects/demo/checklists');
        expect(backLink()?.textContent).toContain('Answer checklists');
        expect(crumbItems()).toEqual([
            { text: 'Project overview', href: '/projects/demo/overview', current: false },
            {
                text: 'Step 4 · AI Assessment Sandbox',
                href: '/projects/demo/evidence',
                current: false,
            },
            { text: 'Answer checklists', href: '/projects/demo/checklists', current: false },
            { text: 'Answer checklist', href: null, current: true },
        ]);
        expect(document.querySelector('[aria-current="page"]')?.textContent).toBe(
            'Answer checklist',
        );
    });

    it('other in-project guided pages link back to the overview with sensible labels + fallback', async () => {
        for (const [path, label] of [
            ['/projects/demo/settings', 'Settings'],
            ['/projects/demo/logs', 'Activity log'],
            ['/projects/demo/risks', 'Risk register'],
            ['/projects/demo/catalogue', 'Catalogue'],
            ['/projects/demo/plugins', 'Plugins'],
            ['/projects/demo/tasks', 'Background tasks'],
        ] as const) {
            await renderFresh(path);
            expect(backLink()?.getAttribute('href'), path).toBe('/projects/demo/overview');
            expect(backLink()?.textContent, path).toContain('Project overview');
            expect(crumbItems(), path).toEqual([
                { text: 'Project overview', href: '/projects/demo/overview', current: false },
                { text: label, href: null, current: true },
            ]);
        }
        await renderFresh('/projects/demo/some-unknown-page');
        expect(backLink()?.getAttribute('href')).toBe('/projects/demo/overview');
        expect(crumbItems()).toEqual([
            { text: 'Project overview', href: '/projects/demo/overview', current: false },
            { text: 'Some unknown page', href: null, current: true },
        ]);
    });
});
