/**
 * PilotShell — the pilot launcher chrome: a branded sticky topbar with a role-aware Manage menu.
 *
 * Rendered when `uiProfile === 'pilot'`. Provides the chrome only; the route table lives in `MyApp`
 * and is passed as `children`, so the same routes render under whichever shell is selected. There is
 * no permanent left sidebar — the project landing is the primary navigation, and the Manage menu
 * reaches the project's management pages.
 *
 * Menu visibility mirrors the authz the frontend can see (realm roles via `useAuth`); the server
 * still enforces project scope per route.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../context/AuthContext';
import { useProject } from '../context/ProjectContext';
import LeftBar from './LeftBar';
import { isUniArea } from '../lib/uniArea';
import './PilotShell.css';

const AUTH_ENABLED = String(import.meta.env.VITE_AUTH_ENABLED || 'true').toLowerCase() !== 'false';
const SHOW_CELERY_TASKS = String(import.meta.env.VITE_SHOW_CELERY_TASKS).toLowerCase() === 'true';

function Chevron() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
        </svg>
    );
}

export default function PilotShell({ children }: { children: React.ReactNode }) {
    const location = useLocation();
    const navigate = useNavigate();
    const { projectName, setProjectUUID, setProjectName } = useProject();
    const { authenticated, username, roles, login, logout } = useAuth();

    const isRoot = location.pathname === '/';
    const inProject = Boolean(projectName) && !isRoot;
    const uniArea = isUniArea(location.pathname);
    const base = projectName ? `/projects/${projectName}` : null;

    // Same admin gate the current shell uses (realm role `admin`, or auth disabled).
    const isAdmin = roles.includes('admin') || !AUTH_ENABLED;
    const showMonitoring = SHOW_CELERY_TASKS && isAdmin;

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

    return (
        <div className="pilot-shell">
            <header className="pilot-topbar">
                {inProject && (
                    <button
                        type="button"
                        className="pilot-back"
                        onClick={leaveProject}
                        aria-label="Back to the projects"
                    >
                        &larr; Projects
                    </button>
                )}
                <Link to="/" onClick={closeMenu} aria-label="Luxembourg AI Factory">
                    <img src="/laif-logo.svg" alt="Luxembourg AI Factory" />
                </Link>
                <span className="pilot-rule" aria-hidden="true" />
                <h1 className="pilot-title">AI Assessment Sandbox Configurator</h1>

                <span className="pilot-session">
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

                {inProject && base && (
                    <details
                        className="pilot-manage"
                        ref={menuRef}
                        open={menuOpen}
                        onToggle={(e) => setMenuOpen((e.currentTarget as HTMLDetailsElement).open)}
                    >
                        <summary>
                            Manage
                            <Chevron />
                        </summary>
                        <div className="pilot-menu">
                            <span className="pilot-menu-group">Project</span>
                            <Link to={`${base}/overview`} onClick={closeMenu}>
                                Project overview
                            </Link>
                            <Link to={`${base}/settings#components`} onClick={closeMenu}>
                                Components &amp; connections
                            </Link>
                            <Link to={`${base}/settings#assistant-models`} onClick={closeMenu}>
                                Assistant models &amp; keys
                            </Link>
                            <span className="pilot-menu-sep" />
                            <span className="pilot-menu-group">Inspect</span>
                            <Link to={`${base}/settings#view-interface`} onClick={closeMenu}>
                                View / Interface
                            </Link>
                            <Link to={`${base}/logs`} onClick={closeMenu}>
                                Activity log
                            </Link>
                            {showMonitoring && (
                                <>
                                    <span className="pilot-menu-sep" />
                                    <span className="pilot-menu-group">Admin tools</span>
                                    <Link to={`${base}/tasks`} onClick={closeMenu}>
                                        Background tasks
                                    </Link>
                                </>
                            )}
                        </div>
                    </details>
                )}
            </header>

            <main className="pilot-main">
                {uniArea ? (
                    <div className="pilot-uni-embed">
                        <LeftBar embedded hideCompliance drawerWidth={260} />
                        <div className="pilot-uni-content">{children}</div>
                    </div>
                ) : (
                    children
                )}
            </main>
        </div>
    );
}
