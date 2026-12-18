/**
 * The one route table: logical route ids, paths and wrappers, independent of
 * any interface. Interfaces override pages by route id; path/wrapper/auth
 * gating stays here (I4: one app graph).
 */
import type { InterfaceDescriptor, InterfaceExtraRoute } from "../interfaces/types";

export interface RouteDef {
    id: string;
    name: string;
    path: string;
    /** Wrap in ProjectContextWrapper (resolves :project_name -> project pid). */
    projectScoped?: boolean;
    /** Wrap in AssessmentPage (look-specific page scope; renders transparent when inactive). */
    assessmentPage?: boolean;
    /** Admin-only monitoring route, shown when VITE_SHOW_CELERY_TASKS is on. */
    monitoring?: boolean;
    /** Relative redirect target instead of a page component. */
    redirectTo?: string;
}

export const ROUTE_DEFS: RouteDef[] = [
    { id: "home", name: "Home", path: "/" },
    {
        id: "project-redirect",
        name: "Project",
        path: "/projects/:project_name",
        projectScoped: true,
        redirectTo: "overview",
    },
    { id: "project-overview", name: "Overview", path: "/projects/:project_name/overview", projectScoped: true },
    {
        id: "project-evaluations-overview",
        name: "Evaluations overview",
        path: "/projects/:project_name/evaluations-overview",
        projectScoped: true,
    },
    { id: "project-start-eval", name: "Start evaluation", path: "/projects/:project_name/start-eval", projectScoped: true },
    { id: "project-settings", name: "Settings", path: "/projects/:project_name/settings", projectScoped: true },
    {
        id: "project-catalogue",
        name: "Catalogue",
        path: "/projects/:project_name/catalogue",
        projectScoped: true,
        assessmentPage: true,
    },
    { id: "project-plugins", name: "Plugins", path: "/projects/:project_name/plugins", projectScoped: true },
    {
        id: "project-plugin-config",
        name: "Plugin Config",
        path: "/projects/:project_name/plugins/:plugin_name",
        projectScoped: true,
    },
    {
        id: "project-plugin-start-evaluation",
        name: "Plugin Start Evaluation",
        path: "/projects/:project_name/plugins/evaluation",
        projectScoped: true,
    },
    {
        id: "project-plugin-evaluations",
        name: "Plugin Evaluations",
        path: "/projects/:project_name/plugins/evaluations",
        projectScoped: true,
    },
    {
        id: "project-plugin-evaluation",
        name: "Plugin Evaluation Measurements",
        path: "/projects/:project_name/plugins/evaluations/:evaluation_uuid",
        projectScoped: true,
    },
    {
        id: "project-plugin-evaluation-tasks",
        name: "Plugin Evaluations Tasks",
        path: "/projects/:project_name/plugins/evaluations/tasks",
        projectScoped: true,
    },
    {
        id: "project-tasks",
        name: "Tasks",
        path: "/projects/:project_name/tasks",
        projectScoped: true,
        monitoring: true,
    },
    {
        id: "project-qualification",
        name: "Qualification",
        path: "/projects/:project_name/qualification",
        projectScoped: true,
        assessmentPage: true,
    },
    {
        id: "project-control-objectives",
        name: "Control objectives",
        path: "/projects/:project_name/control-objectives",
        projectScoped: true,
        assessmentPage: true,
    },
    {
        id: "project-control-objectives-catalogue",
        name: "Objective catalogue",
        path: "/projects/:project_name/control-objectives/catalogue",
        projectScoped: true,
        assessmentPage: true,
    },
    {
        id: "project-control-objectives-sets",
        name: "Custom objective sets",
        path: "/projects/:project_name/control-objectives/sets",
        projectScoped: true,
        assessmentPage: true,
    },
    {
        id: "project-control-objectives-profiles",
        name: "Objective profiles",
        path: "/projects/:project_name/control-objectives/profiles",
        projectScoped: true,
        assessmentPage: true,
    },
    {
        id: "project-risks",
        name: "Risk register",
        path: "/projects/:project_name/risks",
        projectScoped: true,
        assessmentPage: true,
    },
    {
        id: "project-checklists",
        name: "Checklists",
        path: "/projects/:project_name/checklists",
        projectScoped: true,
        assessmentPage: true,
    },
    {
        id: "project-checklist-detail",
        name: "Answer checklist",
        path: "/projects/:project_name/checklists/:checklist_pid",
        projectScoped: true,
        assessmentPage: true,
    },
    { id: "project-sandbox", name: "Sandbox", path: "/projects/:project_name/sandbox", projectScoped: true },
    { id: "project-dashboard", name: "Dashboard", path: "/projects/:project_name/dashboard", projectScoped: true },
    {
        id: "project-report",
        name: "Report",
        path: "/projects/:project_name/report",
        projectScoped: true,
        assessmentPage: true,
    },
    {
        id: "project-logs",
        name: "Logs",
        path: "/projects/:project_name/logs",
        projectScoped: true,
        assessmentPage: true,
    },
    {
        id: "project-evidence",
        name: "Collect evidence",
        path: "/projects/:project_name/evidence",
        projectScoped: true,
        assessmentPage: true,
    },
    {
        id: "project-evidence-map",
        name: "Evidence map",
        path: "/projects/:project_name/evidence-map",
        projectScoped: true,
        assessmentPage: true,
    },
];

/** An interface's extra routes as RouteDef metadata (without page components). */
export function interfaceRouteDefs(descriptor: InterfaceDescriptor): RouteDef[] {
    return (descriptor.routes ?? []).map((route: InterfaceExtraRoute) => ({
        id: route.id,
        name: route.name ?? route.id,
        path: route.path,
        projectScoped: route.projectScoped,
        assessmentPage: route.assessmentPage,
        monitoring: route.monitoring,
        redirectTo: route.redirectTo,
    }));
}

/** The core route defs plus the active interface's extra routes. */
export function routeDefsFor(descriptor?: InterfaceDescriptor | null): RouteDef[] {
    return descriptor ? [...ROUTE_DEFS, ...interfaceRouteDefs(descriptor)] : ROUTE_DEFS;
}
