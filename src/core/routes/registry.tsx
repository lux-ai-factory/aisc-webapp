/**
 * Maps the shared route definitions to their default (shared) page components.
 * Interface page overrides are resolved at render time from the active
 * interface descriptor; this map never names an interface.
 */
import type { ComponentType } from "react";
import GlobalHome from "../../pages/GlobalHome";
import ProjectHome from "../../pages/ProjectHome";
import EvaluationsOverviewPage from "../../pages/EvaluationsOverviewPage";
import StartEvaluation from "../../pages/StartEvaluation";
import SettingsPage from "../../pages/Settings";
import CataloguePage from "../../pages/CataloguePage";
import Plugins from "../../pages/Plugins";
import PluginConfig from "../../pages/PluginsConfig";
import PluginStartEvaluation from "../../pages/PluginStartEvaluation";
import PluginEvaluations from "../../pages/PluginEvaluations";
import PluginEvaluationMeasurements from "../../pages/PluginEvaluationMeasurements";
import PluginEvaluationsTasks from "../../pages/PluginEvaluationsTasks";
import CeleryTasks from "../../pages/CeleryTasks";
import QualificationPage from "../../pages/QualificationPage";
import ControlObjectivesPage from "../../pages/ControlObjectivesPage";
import RiskRegister from "../../pages/RiskRegister";
import ChecklistsPage from "../../pages/ChecklistsPage";
import SandboxPage from "../../pages/SandboxPage";
import DashboardPage from "../../pages/DashboardPage";
import ReportPage from "../../pages/ReportPage";
import LogsPage from "../../pages/LogsPage";
import EvidenceHub from "../../pages/EvidenceHub";
import EvidenceMapPage from "../../pages/EvidenceMapPage";
import { ROUTE_DEFS, type RouteDef } from "./defs";
import type { InterfaceDescriptor, InterfaceExtraRoute } from "../interfaces/types";

const DEFAULT_PAGES: Record<string, ComponentType> = {
    home: GlobalHome,
    "project-overview": ProjectHome,
    "project-evaluations-overview": EvaluationsOverviewPage,
    "project-start-eval": StartEvaluation,
    "project-settings": SettingsPage,
    "project-catalogue": CataloguePage,
    "project-plugins": Plugins,
    "project-plugin-config": PluginConfig,
    "project-plugin-start-evaluation": PluginStartEvaluation,
    "project-plugin-evaluations": PluginEvaluations,
    "project-plugin-evaluation": PluginEvaluationMeasurements,
    "project-plugin-evaluation-tasks": PluginEvaluationsTasks,
    "project-tasks": CeleryTasks,
    "project-qualification": QualificationPage,
    "project-control-objectives": ControlObjectivesPage,
    "project-control-objectives-catalogue": ControlObjectivesPage,
    "project-control-objectives-sets": ControlObjectivesPage,
    "project-control-objectives-profiles": ControlObjectivesPage,
    "project-risks": RiskRegister,
    "project-checklists": ChecklistsPage,
    "project-checklist-detail": ChecklistsPage,
    "project-sandbox": SandboxPage,
    "project-dashboard": DashboardPage,
    "project-report": ReportPage,
    "project-logs": LogsPage,
    "project-evidence": EvidenceHub,
    "project-evidence-map": EvidenceMapPage,
};

export interface RouteEntry extends RouteDef {
    defaultPage?: ComponentType;
}

export const ROUTES: RouteEntry[] = ROUTE_DEFS.map((def) => ({
    ...def,
    defaultPage: DEFAULT_PAGES[def.id],
}));

/** Core routes plus the active interface's contributed routes (with their pages). */
export function routesFor(descriptor?: InterfaceDescriptor | null): RouteEntry[] {
    if (!descriptor) return ROUTES;
    const extras = (descriptor.routes ?? []).map((route: InterfaceExtraRoute): RouteEntry => ({
        ...route,
        name: route.name ?? route.id,
        defaultPage: route.page,
    }));
    const extraIds = new Set(extras.map((route) => route.id));
    const extraPaths = new Set(extras.map((route) => route.path));
    // defineInterface validates uniqueness; guard defensively for injected descriptors.
    if (extras.some((route) => ROUTES.some((r) => r.id === route.id || r.path === route.path)) ||
        extraIds.size !== extras.length || extraPaths.size !== extras.length) {
        throw new Error("Interface routes collide with core routes or each other");
    }
    return [...ROUTES, ...extras];
}

/** Resolve a route's page for an interface: override first, else shared default. */
export function resolveRoutePage(
    route: RouteEntry,
    descriptor: InterfaceDescriptor,
): ComponentType | undefined {
    return descriptor.pages[route.id] ?? route.defaultPage;
}
