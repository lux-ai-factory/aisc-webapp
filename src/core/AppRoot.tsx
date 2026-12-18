/**
 * The composition root: one shared route table, rendered through the active
 * interface's shell, resolving each route's page via the interface's `pages`
 * override map (falling back to shared defaults).
 *
 * Core does not branch on any interface id: switching the active interface
 * swaps its shell/pages live with no reload and no route change (I4).
 */
import CssBaseline from "@mui/material/CssBaseline";
import { Navigate, Route, Routes } from "react-router-dom";

import NotFound from "../pages/NotFound";
import PluginInstallDialog from "../components/PluginInstallDialog";
import ProtocolRegisterPrompt from "../components/ProtocolRegisterPrompt";
import { useAuth } from "../context/AuthContext";
import { useInterface } from "./interfaces/InterfaceContext";
import ProjectContextWrapper from "./routes/ProjectContextWrapper";
import { resolveRoutePage, routesFor } from "./routes/registry";
import "../App.css";

const SHOW_CELERY_TASKS =
    String(import.meta.env.VITE_SHOW_CELERY_TASKS).toLowerCase() === "true";

const AUTH_ENABLED =
    String(import.meta.env.VITE_AUTH_ENABLED || "true").toLowerCase() !== "false";

export default function AppRoot() {
    const { roles } = useAuth();
    const { interface: activeInterface } = useInterface();
    const PageScope = activeInterface.pageScope;

    const showMonitoring =
        SHOW_CELERY_TASKS && (roles.includes("admin") || !AUTH_ENABLED);

    const routes = (
        <Routes>
            {routesFor(activeInterface)
                .filter((route) => !route.monitoring || showMonitoring)
                .map((route) => {
                    const Page = resolveRoutePage(route, activeInterface);
                    let element = route.redirectTo ? (
                        <Navigate to={route.redirectTo} replace />
                    ) : Page ? (
                        <Page />
                    ) : null;
                    if (route.assessmentPage && PageScope) {
                        element = <PageScope>{element}</PageScope>;
                    }
                    if (route.projectScoped) {
                        element = <ProjectContextWrapper>{element}</ProjectContextWrapper>;
                    }
                    return <Route key={route.id} path={route.path} element={element} />;
                })}
            <Route path="/receiver" element={<Navigate to="/" replace />} />
            <Route path="/protocol-receiver" element={<Navigate to="/" replace />} />
            <Route path="*" element={<NotFound />} />
        </Routes>
    );

    const Shell = activeInterface.shell;
    return (
        <>
            <CssBaseline />
            <Shell>{routes}</Shell>
            <PluginInstallDialog />
            <ProtocolRegisterPrompt />
        </>
    );
}
