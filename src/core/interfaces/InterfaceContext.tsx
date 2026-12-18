/**
 * InterfaceProvider / useInterface — the live source of the active Interface.
 *
 * Exposes the interface descriptor, all registered interfaces, the deployment
 * default and `setInterface` (persists client-side and re-renders live with no
 * reload/route change). It also exposes the derived presentation facade used
 * by shared components (`uiProfile`, `assessmentMode`, `assessmentShell`,
 * `complianceFlow`, `mode`) plus route presentation (`isEmbedded`).
 */
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from "react";
import { useProject } from "../../context/ProjectContext";
import { routeIdForPathname } from "../routes/matcher";
import {
    getDefaultInterfaceRegistry,
    type InterfaceRegistry,
} from "./registry";
import {
    applyInterfaceAttributes,
    hasStoredInterfacePreference,
    interfaceAssessmentShell,
    interfaceComplianceFlow,
    normalizeInterfaceId,
    persistInterfaceId,
} from "./selection";
import type { InterfaceDescriptor } from "./types";

export type InterfaceContextType = {
    /** The active interface descriptor. */
    interface: InterfaceDescriptor;
    /** All registered interfaces (deterministic order). */
    interfaces: InterfaceDescriptor[];
    /** Deployment default interface (from VITE_UI_INTERFACE / legacy env / fallback). */
    defaultInterface: InterfaceDescriptor;
    /** Switch interface live and persist the per-user choice. */
    setInterface: (id: string) => void;
    /** True when the active interface presents `pathname` inside its embedded workspace. */
    isEmbedded: (pathname: string) => boolean;
    /** Derived compatibility facade. */
    mode: string;
    uiProfile: string;
    assessmentMode: string;
    assessmentShell: boolean;
    complianceFlow: boolean;
    projectId: string | null;
};

const InterfaceContext = createContext<InterfaceContextType | undefined>(undefined);

function isEmbeddedFor(descriptor: InterfaceDescriptor, pathname: string): boolean {
    if (!descriptor.embeddedRoutes || descriptor.embeddedRoutes.length === 0) return false;
    const routeId = routeIdForPathname(pathname);
    return Boolean(routeId && descriptor.embeddedRoutes.includes(routeId));
}

function contextValue(
    descriptor: InterfaceDescriptor,
    registry: InterfaceRegistry,
    projectId: string | null,
    setInterface: (id: string) => void,
): InterfaceContextType {
    const uiProfile = descriptor.look.profile;
    const assessmentMode = descriptor.look.assessmentMode ?? "runner";
    return {
        interface: descriptor,
        interfaces: registry.list(),
        defaultInterface: registry.defaultDescriptor(),
        setInterface,
        isEmbedded: (pathname) => isEmbeddedFor(descriptor, pathname),
        mode: descriptor.id,
        uiProfile,
        assessmentMode,
        assessmentShell: interfaceAssessmentShell(descriptor),
        complianceFlow: interfaceComplianceFlow(descriptor),
        projectId,
    };
}

export function InterfaceProvider({
    children,
    registry,
}: {
    children: ReactNode;
    /** Test/embedding seam: override the auto-discovered registry. */
    registry?: InterfaceRegistry;
}) {
    const activeRegistry = registry ?? getDefaultInterfaceRegistry();
    // ProjectContext may be absent in isolated component tests; tolerate it.
    let projectUUID: string | null = null;
    try {
        projectUUID = useProject().projectUUID;
    } catch {
        projectUUID = null;
    }

    const [interfaceId, setInterfaceIdState] = useState<string>(() =>
        activeRegistry.resolveId(projectUUID),
    );

    // Re-resolve when the project changes while only a legacy per-project
    // preference exists; once `aisc.uiInterface.v1` is stored the choice stays.
    useEffect(() => {
        if (hasStoredInterfacePreference()) return;
        setInterfaceIdState(activeRegistry.resolveId(projectUUID));
    }, [activeRegistry, projectUUID]);

    const active =
        activeRegistry.get(interfaceId) ?? activeRegistry.defaultDescriptor();

    useEffect(() => {
        applyInterfaceAttributes(active);
    }, [active]);

    const setInterface = useCallback(
        (next: string) => {
            const resolved = normalizeInterfaceId(next, activeRegistry) ?? activeRegistry.resolveId();
            persistInterfaceId(resolved);
            setInterfaceIdState(resolved);
        },
        [activeRegistry],
    );

    const value = useMemo(
        () => contextValue(active, activeRegistry, projectUUID, setInterface),
        [active, activeRegistry, projectUUID, setInterface],
    );

    return (
        <InterfaceContext.Provider value={value}>
            {children}
        </InterfaceContext.Provider>
    );
}

export function useInterface(): InterfaceContextType {
    const context = useContext(InterfaceContext);
    if (context) return context;
    // Standalone render fallback: the deployment default interface.
    const defaultRegistry = getDefaultInterfaceRegistry();
    const fallback = defaultRegistry.defaultDescriptor();
    return contextValue(fallback, defaultRegistry, null, () => {});
}
