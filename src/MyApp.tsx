import CssBaseline from '@mui/material/CssBaseline';

import { Route, Routes, Navigate } from 'react-router-dom';
import NotFound from './pages/NotFound';
import StartEvaluation from './pages/StartEvaluation';
import SettingsPage from './pages/Settings';
import GlobalHome from './pages/GlobalHome';
import ProjectHome from './pages/ProjectHome';
import EvaluationsOverviewPage from './pages/EvaluationsOverviewPage';
import React, { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useProject } from './context/ProjectContext';
import { useAuth } from './context/AuthContext';
import { useUiMode } from './context/UiModeContext';
import { API_VERSION_PREFIX } from './config';
import Plugins from "./pages/Plugins.tsx";
import CataloguePage from "./pages/CataloguePage.tsx";
import PluginConfig from "./pages/PluginsConfig.tsx";
import PluginStartEvaluation from "./pages/PluginStartEvaluation.tsx";
import PluginEvaluations from "./pages/PluginEvaluations.tsx";
import PluginEvaluationMeasurements from "./pages/PluginEvaluationMeasurements.tsx";
import PluginEvaluationsTasks from "./pages/PluginEvaluationsTasks.tsx";
import PluginInstallDialog from "./components/PluginInstallDialog.tsx";
import ProtocolRegisterPrompt from "./components/ProtocolRegisterPrompt.tsx";
import CeleryTasks from "./pages/CeleryTasks.tsx";
import QualificationPage from "./pages/QualificationPage.tsx";
import {
    AssessmentControlObjectivesAssessments,
    AssessmentObjectiveCataloguePage,
    AssessmentObjectiveProfilesPage,
    AssessmentObjectiveSetsPage,
} from "./pages/AssessmentControlObjectives.tsx";
import ChecklistsPage from "./pages/ChecklistsPage.tsx";
import SandboxPage from "./pages/SandboxPage.tsx";
import DashboardPage from "./pages/DashboardPage.tsx";
import ReportPage from "./pages/ReportPage.tsx";
import LogsPage from "./pages/LogsPage.tsx";
import RiskRegister from "./pages/RiskRegister.tsx";
import EvidenceHub from "./pages/EvidenceHub.tsx";
import EvidenceMapPage from "./pages/EvidenceMapPage.tsx";
import AppShell from './components/AppShell.tsx';
import AssessmentShell from './components/AssessmentShell.tsx';
import AssessmentPage from './components/AssessmentPage.tsx';
import './App.css';

const API_URL = import.meta.env.VITE_API_URL + API_VERSION_PREFIX;

const SHOW_CELERY_TASKS =
    String(import.meta.env.VITE_SHOW_CELERY_TASKS).toLowerCase() === 'true';

const AUTH_ENABLED =
    String(import.meta.env.VITE_AUTH_ENABLED || 'true').toLowerCase() !== 'false';


type ProjectContextWrapperProps = {
    children: React.ReactNode;
};

const ProjectContextWrapper: React.FC<ProjectContextWrapperProps> = ({ children }) => {
    const { setProjectUUID, setProjectName } = useProject();
    const { project_name } = useParams();
    const { authenticated } = useAuth();

    useEffect(() => {
        if (!authenticated) return;
        if (!project_name) return;

        fetch(`${API_URL}/projects/by-name/${project_name}`).then((res) => {
            if (!res.ok) throw new Error("Network response was not ok");
            return res.json();
        })
            .then((data) => {
                setProjectName(data.name)
                setProjectUUID(data.pid);
            })


    }, [authenticated, project_name]);

    if (!authenticated) return <Navigate to="/" replace />;

    return <>{children}</>;
};


/**
 * Main application component.
 *
 * Builds the one route table (shared by both shells) and selects the chrome by `uiProfile`:
 * `assessment` renders {@link AssessmentShell}, anything else renders {@link AppShell}. The route table is
 * identical across profiles, so switching the profile swaps only the shell — no reload, no route
 * change (I4).
 */
export default function PermanentDrawerLeft() {
    const { roles } = useAuth();
    const { uiProfile } = useUiMode();

    // Admin-only monitoring shows when SHOW_CELERY_TASKS is on; without auth,
    // roles is empty, so treat a disabled AUTH_ENABLED as "admin" for the gate.
    const showMonitoring =
        SHOW_CELERY_TASKS && (roles.includes('admin') || !AUTH_ENABLED);

    /**
     * Navigation configuration array: all available routes and their components.
     */
    const navs = [
        { id: 1, name: 'Home', path: '/', element: <GlobalHome /> },
        { id: 2, name: 'Project', path: '/projects/:project_name', element: <ProjectContextWrapper><Navigate to="overview" replace /></ProjectContextWrapper> },
        { id: 11, name: 'Overview', path: '/projects/:project_name/overview', element: <ProjectContextWrapper><ProjectHome /></ProjectContextWrapper> },
        { id: 35, name: 'Evaluations overview', path: '/projects/:project_name/evaluations-overview', element: <ProjectContextWrapper><EvaluationsOverviewPage /></ProjectContextWrapper> },
        { id: 3, name: 'Start evaluation', path: '/projects/:project_name/start-eval', element: <ProjectContextWrapper><StartEvaluation /></ProjectContextWrapper> },
        { id: 4, name: 'Settings', path: '/projects/:project_name/settings', element: <ProjectContextWrapper><SettingsPage /></ProjectContextWrapper> },
        { id: 32, name: 'Catalogue', path: '/projects/:project_name/catalogue', element: <ProjectContextWrapper><AssessmentPage><CataloguePage /></AssessmentPage></ProjectContextWrapper> },
        { id: 5, name: 'Plugins', path: '/projects/:project_name/plugins', element: <ProjectContextWrapper><Plugins /></ProjectContextWrapper> },
        { id: 6, name: 'Plugin Config', path: '/projects/:project_name/plugins/:plugin_name', element: <ProjectContextWrapper><PluginConfig /></ProjectContextWrapper> },
        { id: 7, name: 'Plugin Start Evaluation', path: '/projects/:project_name/plugins/evaluation', element: <ProjectContextWrapper><PluginStartEvaluation /></ProjectContextWrapper> },
        { id: 8, name: 'Plugin Evaluations', path: '/projects/:project_name/plugins/evaluations', element: <ProjectContextWrapper><PluginEvaluations /></ProjectContextWrapper> },
        { id: 9, name: 'Plugin Evaluation Measurements', path: '/projects/:project_name/plugins/evaluations/:evaluation_uuid', element: <ProjectContextWrapper><PluginEvaluationMeasurements /></ProjectContextWrapper> },
        { id: 10, name: 'Plugin Evaluations Tasks', path: '/projects/:project_name/plugins/evaluations/tasks', element: <ProjectContextWrapper><PluginEvaluationsTasks /></ProjectContextWrapper> },
        ...(showMonitoring ? [{ id: 12, name: 'Tasks', path: '/projects/:project_name/tasks', element: <ProjectContextWrapper><CeleryTasks /></ProjectContextWrapper> }] : []),
        { id: 20, name: 'Qualification', path: '/projects/:project_name/qualification', element: <ProjectContextWrapper><AssessmentPage><QualificationPage /></AssessmentPage></ProjectContextWrapper> },
        { id: 26, name: 'Control objectives', path: '/projects/:project_name/control-objectives', element: <ProjectContextWrapper><AssessmentPage><AssessmentControlObjectivesAssessments /></AssessmentPage></ProjectContextWrapper> },
        { id: 30, name: 'Objective catalogue', path: '/projects/:project_name/control-objectives/catalogue', element: <ProjectContextWrapper><AssessmentPage><AssessmentObjectiveCataloguePage /></AssessmentPage></ProjectContextWrapper> },
        { id: 31, name: 'Custom objective sets', path: '/projects/:project_name/control-objectives/sets', element: <ProjectContextWrapper><AssessmentPage><AssessmentObjectiveSetsPage /></AssessmentPage></ProjectContextWrapper> },
        { id: 33, name: 'Objective profiles', path: '/projects/:project_name/control-objectives/profiles', element: <ProjectContextWrapper><AssessmentPage><AssessmentObjectiveProfilesPage /></AssessmentPage></ProjectContextWrapper> },
        { id: 28, name: 'Risk register', path: '/projects/:project_name/risks', element: <ProjectContextWrapper><AssessmentPage><RiskRegister /></AssessmentPage></ProjectContextWrapper> },
        { id: 21, name: 'Checklists', path: '/projects/:project_name/checklists', element: <ProjectContextWrapper><AssessmentPage><ChecklistsPage /></AssessmentPage></ProjectContextWrapper> },
        { id: 34, name: 'Answer checklist', path: '/projects/:project_name/checklists/:checklist_pid', element: <ProjectContextWrapper><AssessmentPage><ChecklistsPage /></AssessmentPage></ProjectContextWrapper> },
        { id: 22, name: 'Sandbox', path: '/projects/:project_name/sandbox', element: <ProjectContextWrapper><SandboxPage /></ProjectContextWrapper> },
        { id: 23, name: 'Dashboard', path: '/projects/:project_name/dashboard', element: <ProjectContextWrapper><DashboardPage /></ProjectContextWrapper> },
        { id: 24, name: 'Report', path: '/projects/:project_name/report', element: <ProjectContextWrapper><AssessmentPage><ReportPage /></AssessmentPage></ProjectContextWrapper> },
        { id: 25, name: 'Logs', path: '/projects/:project_name/logs', element: <ProjectContextWrapper><AssessmentPage><LogsPage /></AssessmentPage></ProjectContextWrapper> },
        { id: 27, name: 'Collect evidence', path: '/projects/:project_name/evidence', element: <ProjectContextWrapper><AssessmentPage><EvidenceHub /></AssessmentPage></ProjectContextWrapper> },
        { id: 29, name: 'Evidence map', path: '/projects/:project_name/evidence-map', element: <ProjectContextWrapper><AssessmentPage><EvidenceMapPage /></AssessmentPage></ProjectContextWrapper> },
    ];

    // The one route table, shared by both shells.
    const routes = (
        <Routes>
            {navs.map((nav) => (
                <Route key={nav.id} path={nav.path} element={nav.element} />
            ))}
            {/* Route the protocol-handler /receiver through to the app root. The URI is consumed on
                boot by PluginInstallProvider (which sets the install modal and strips the query), so
                no NotFound is shown here. */}
            <Route path="/receiver" element={<Navigate to="/" replace />} />
            <Route path="/protocol-receiver" element={<Navigate to="/" replace />} />
            <Route path='*' element={<NotFound />} />
        </Routes>
    );

    return (
        <>
            <CssBaseline />
            {uiProfile === 'assessment' ? (
                <AssessmentShell>{routes}</AssessmentShell>
            ) : (
                <AppShell>{routes}</AppShell>
            )}
            <PluginInstallDialog />
            <ProtocolRegisterPrompt />
        </>
    );
}
