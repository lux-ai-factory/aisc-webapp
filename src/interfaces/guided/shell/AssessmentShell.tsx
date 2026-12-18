/**
 * AssessmentShell — the assessment launcher chrome: a branded sticky topbar with a role-aware Manage menu.
 *
 * Owned by the guided interface. Provides the chrome only; the one shared route tree is passed as
 * `children`, so the same routes render under whichever shell is selected. There is
 * no permanent left sidebar — the project landing is the primary navigation, and the Manage menu
 * reaches the project's management pages.
 *
 * Menu visibility mirrors the authz the frontend can see (realm roles via `useAuth`); the server
 * still enforces project scope per route.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../../../context/AuthContext';
import { useProject } from '../../../context/ProjectContext';
import LeftBar from '../../../components/LeftBar';
import { useInterface } from '../../../core/interfaces/InterfaceContext';
import { filterInterfaceNavigation } from '../../../core/interfaces/navigation';
import InterfaceNavExtras from '../../../core/InterfaceNavExtras';
import { keycloakAccountUrl } from '../../../auth/keycloakAccount';
import './AssessmentShell.css';


function Chevron() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
        </svg>
    );
}

type Crumb = { label: string; to?: string };
type GuidedNav = { parent: { label: string; to: string }; crumbs: Crumb[] };

const OVERVIEW_LABEL = 'Project overview';
const STEP1_LABEL = 'Step 1 · Qualify the AI system';
const STEP2_LABEL = 'Step 2 · Control objectives';
const STEP4_LABEL = 'Step 4 · AI Assessment Sandbox';

const CONTROL_SUBPAGES: Record<string, string> = {
    '/control-objectives/catalogue': 'Objective catalogue',
    '/control-objectives/sets': 'Custom objective sets',
    '/control-objectives/profiles': 'Objective profiles',
};

const STEP4_CHILDREN: Record<string, string> = {
    '/checklists': 'Answer checklists',
    '/evidence-map': 'Evidence map',
    '/sandbox': 'Run tests',
    '/evaluations-overview': 'Run tests',
    '/dashboard': 'Results',
    '/report': 'Report',
};

const KNOWN_PAGES: Record<string, string> = {
    '/settings': 'Settings',
    '/logs': 'Activity log',
    '/tasks': 'Background tasks',
    '/risks': 'Risk register',
    '/catalogue': 'Catalogue',
    '/plugins': 'Plugins',
    '/start-eval': 'Start evaluation',
};

function humanizeSegment(segment: string): string {
    let decoded = segment;
    try {
        decoded = decodeURIComponent(segment);
    } catch {
        /* keep the raw segment */
    }
    if (
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(decoded)
    ) {
        return 'Details';
    }
    const words = decoded.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!words) return '';
    return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The guided flow's project-internal breadcrumb + immediate parent link.
 * Returns null on the guided landing itself (the flow root) and outside a project.
 */
function guidedNavigation(pathname: string, base: string): GuidedNav | null {
    const path = pathname.replace(/\/+$/, '') || '/';
    const root = base.replace(/\/+$/, '');
    if (path === root || path === `${root}/overview`) return null;
    if (!path.startsWith(`${root}/`)) return null;
    const rel = path.slice(root.length);

    const overview: Crumb = { label: OVERVIEW_LABEL, to: `${root}/overview` };
    const step2: Crumb = { label: STEP2_LABEL, to: `${root}/control-objectives` };
    const step4: Crumb = { label: STEP4_LABEL, to: `${root}/evidence` };
    const parent = (label: string, to: string) => ({ parent: { label, to }, crumbs: [] as Crumb[] });

    if (rel === '/qualification') {
        return { ...parent(OVERVIEW_LABEL, overview.to!), crumbs: [overview, { label: STEP1_LABEL }] };
    }
    if (rel === '/control-objectives') {
        return { ...parent(OVERVIEW_LABEL, overview.to!), crumbs: [overview, { label: STEP2_LABEL }] };
    }
    if (CONTROL_SUBPAGES[rel]) {
        return {
            parent: { label: 'Control objectives', to: `${root}/control-objectives` },
            crumbs: [overview, step2, { label: CONTROL_SUBPAGES[rel] }],
        };
    }
    if (rel.startsWith('/control-objectives/')) {
        const label = humanizeSegment(rel.split('/').filter(Boolean).pop() ?? '') || 'Control objectives';
        return {
            parent: { label: 'Control objectives', to: `${root}/control-objectives` },
            crumbs: [overview, step2, { label }],
        };
    }
    if (rel === '/evidence') {
        return { ...parent(OVERVIEW_LABEL, overview.to!), crumbs: [overview, { label: STEP4_LABEL }] };
    }
    if (STEP4_CHILDREN[rel]) {
        return {
            parent: { label: 'AI Assessment Sandbox', to: `${root}/evidence` },
            crumbs: [overview, step4, { label: STEP4_CHILDREN[rel] }],
        };
    }
    if (rel.startsWith('/checklists/')) {
        return {
            parent: { label: 'Answer checklists', to: `${root}/checklists` },
            crumbs: [
                overview,
                step4,
                { label: 'Answer checklists', to: `${root}/checklists` },
                { label: 'Answer checklist' },
            ],
        };
    }
    if (rel === '/plugins/evaluation') {
        return {
            parent: { label: 'Run tests', to: `${root}/evaluations-overview` },
            crumbs: [
                overview,
                step4,
                { label: 'Run tests', to: `${root}/evaluations-overview` },
                { label: 'Start Evaluations' },
            ],
        };
    }
    if (rel === '/plugins/evaluations') {
        return {
            parent: { label: 'Run tests', to: `${root}/evaluations-overview` },
            crumbs: [
                overview,
                step4,
                { label: 'Run tests', to: `${root}/evaluations-overview` },
                { label: 'Evaluations' },
            ],
        };
    }
    if (rel === '/plugins/evaluations/tasks') {
        return {
            parent: { label: 'Evaluations', to: `${root}/plugins/evaluations` },
            crumbs: [
                overview,
                step4,
                { label: 'Run tests', to: `${root}/evaluations-overview` },
                { label: 'Evaluations', to: `${root}/plugins/evaluations` },
                { label: 'Tasks' },
            ],
        };
    }
    if (KNOWN_PAGES[rel]) {
        return {
            parent: { label: OVERVIEW_LABEL, to: `${root}/overview` },
            crumbs: [overview, { label: KNOWN_PAGES[rel] }],
        };
    }
    if (rel.startsWith('/plugins/evaluations/')) {
        return {
            parent: { label: 'Evaluations', to: `${root}/plugins/evaluations` },
            crumbs: [
                overview,
                step4,
                { label: 'Run tests', to: `${root}/evaluations-overview` },
                { label: 'Evaluations', to: `${root}/plugins/evaluations` },
                { label: 'Evaluation' },
            ],
        };
    }
    if (rel.startsWith('/plugins/')) {
        const label =
            humanizeSegment(rel.slice('/plugins/'.length).split('/')[0] ?? '') || 'Plugin';
        return {
            parent: { label: 'Plugins', to: `${root}/plugins` },
            crumbs: [overview, { label: 'Plugins', to: `${root}/plugins` }, { label }],
        };
    }

    // Any other in-project guided page still gets a way back to the overview.
    const segments = rel.split('/').filter(Boolean);
    const label = humanizeSegment(segments[segments.length - 1] ?? '') || 'Project';
    return {
        parent: { label: OVERVIEW_LABEL, to: `${root}/overview` },
        crumbs: [overview, { label }],
    };
}

export default function AssessmentShell({ children }: { children: React.ReactNode }) {
    const AUTH_ENABLED = String(import.meta.env.VITE_AUTH_ENABLED || 'true').toLowerCase() !== 'false';
    const SHOW_CELERY_TASKS = String(import.meta.env.VITE_SHOW_CELERY_TASKS).toLowerCase() === 'true';
    const location = useLocation();
    const navigate = useNavigate();
    const { projectName, setProjectUUID, setProjectName } = useProject();
    const { authenticated, username, roles, login, logout } = useAuth();

    const isRoot = location.pathname === '/';
    const inProject = Boolean(projectName) && !isRoot;
    const { isEmbedded, navigation } = useInterface();
    const embeddedArea = isEmbedded(location.pathname);
    const base = projectName ? `/projects/${projectName}` : null;
    const crumbs = inProject && base ? guidedNavigation(location.pathname, base) : null;

    // Same admin gate the standard shell uses (realm role `admin`, or auth disabled).
    const isAdmin = roles.includes('admin') || !AUTH_ENABLED;
    const showMonitoring = SHOW_CELERY_TASKS && isAdmin;
    const extraNavigation = filterInterfaceNavigation(navigation, {
        embedded: false,
        showMonitoring,
    });

    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef<HTMLDetailsElement>(null);

    // Close the Manage disclosure on outside click / Escape (as the launcher does).
    useEffect(() => {
        if (!menuOpen) return;
        const onClick = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setMenuOpen(false);
            }
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setMenuOpen(false);
        };
        document.addEventListener('click', onClick);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('click', onClick);
            document.removeEventListener('keydown', onKey);
        };
    }, [menuOpen]);

    const leaveProject = () => {
        setProjectUUID(null);
        setProjectName(null);
        navigate('/');
    };

    const closeMenu = () => setMenuOpen(false);
    const accountUrl = keycloakAccountUrl();
    const showManage = Boolean((inProject && base) || isRoot);

    return (
        <div className="assessment-shell">
            <header className="assessment-topbar">
                {inProject && (
                    <button
                        type="button"
                        className="assessment-back"
                        onClick={leaveProject}
                        aria-label="Back to the projects"
                    >
                        &larr; Projects
                    </button>
                )}
                <Link to="/" onClick={closeMenu} aria-label="Luxembourg AI Factory">
                    <img src="/laif-logo.svg" alt="Luxembourg AI Factory" />
                </Link>
                <span className="assessment-rule" aria-hidden="true" />
                <h1 className="assessment-title">AI Assessment Sandbox Configurator</h1>

                <span className="assessment-session">
                    {AUTH_ENABLED ? (
                        authenticated ? (
                            <>
                                <b>{username ?? 'user'}</b>
                                <button type="button" onClick={logout}>
                                    sign out
                                </button>
                            </>
                        ) : (
                            <button type="button" onClick={login}>
                                sign in
                            </button>
                        )
                    ) : (
                        <b>local</b>
                    )}
                </span>

                {showManage && (
                    <details
                        className="assessment-manage"
                        ref={menuRef}
                        open={menuOpen}
                        onToggle={(e) => setMenuOpen((e.currentTarget as HTMLDetailsElement).open)}
                    >
                        <summary>
                            Manage
                            <Chevron />
                        </summary>
                        <div className="assessment-menu">
                            {inProject && base ? (
                                <>
                                    <span className="assessment-menu-group">Project</span>
                                    <Link to={`${base}/overview`} onClick={closeMenu}>
                                        Project overview
                                    </Link>
                                    <Link to={`${base}/settings#components`} onClick={closeMenu}>
                                        Components &amp; connections
                                    </Link>
                                    <Link to={`${base}/settings#assistant-models`} onClick={closeMenu}>
                                        Assistant models &amp; keys
                                    </Link>
                                    <span className="assessment-menu-sep" />
                                    <span className="assessment-menu-group">People</span>
                                    <Link to={`${base}/settings#members`} onClick={closeMenu}>
                                        Members
                                    </Link>
                                    <span className="assessment-menu-sep" />
                                    <span className="assessment-menu-group">Danger</span>
                                    <Link to={`${base}/settings#delete-project`} onClick={closeMenu}>
                                        Delete project
                                    </Link>
                                    <span className="assessment-menu-sep" />
                                    <span className="assessment-menu-group">Inspect</span>
                                    <Link to={`${base}/settings#view-interface`} onClick={closeMenu}>
                                        View / Interface
                                    </Link>
                                    <Link to={`${base}/logs`} onClick={closeMenu}>
                                        Activity log
                                    </Link>
                                    {showMonitoring && (
                                        <>
                                            <span className="assessment-menu-sep" />
                                            <span className="assessment-menu-group">Admin tools</span>
                                            <Link to={`${base}/tasks`} onClick={closeMenu}>
                                                Background tasks
                                            </Link>
                                        </>
                                    )}
                                </>
                            ) : (
                                <a href={accountUrl || undefined} onClick={closeMenu}>
                                    My account
                                </a>
                            )}
                            <InterfaceNavExtras
                                entries={extraNavigation}
                                variant="menu"
                                onNavigate={closeMenu}
                            />
                        </div>
                    </details>
                )}
            </header>

            {crumbs && (
                <div className="assessment-crumbs-bar">
                    <nav className="assessment-crumbs" aria-label="Breadcrumb">
                        <Link
                            className="assessment-crumb-back"
                            to={crumbs.parent.to}
                            onClick={closeMenu}
                        >
                            &larr; {crumbs.parent.label}
                        </Link>
                        <ol className="assessment-crumb-list">
                            {crumbs.crumbs.map((crumb, index) => {
                                const current = index === crumbs.crumbs.length - 1;
                                return (
                                    <li
                                        key={`${crumb.label}-${index}`}
                                        className="assessment-crumb-item"
                                    >
                                        {current || !crumb.to ? (
                                            <span
                                                className="assessment-crumb-current"
                                                aria-current={current ? 'page' : undefined}
                                            >
                                                {crumb.label}
                                            </span>
                                        ) : (
                                            <Link
                                                className="assessment-crumb-link"
                                                to={crumb.to}
                                                onClick={closeMenu}
                                            >
                                                {crumb.label}
                                            </Link>
                                        )}
                                    </li>
                                );
                            })}
                        </ol>
                    </nav>
                </div>
            )}

            <main className={`assessment-main${embeddedArea ? ' assessment-main--embedded' : ''}`}>
                {embeddedArea ? (
                    <div className="assessment-embed">
                        <LeftBar embedded hideCompliance drawerWidth={260} />
                        <div className="assessment-embed-content">{children}</div>
                    </div>
                ) : (
                    children
                )}
            </main>
        </div>
    );
}
