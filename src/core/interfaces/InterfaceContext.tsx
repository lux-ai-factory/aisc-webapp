/**
 * InterfaceProvider / useInterface — the live source of the active Interface.
 *
 * Exposes the interface descriptor, all registered interfaces, the deployment
 * default, `setInterface` (persists client-side and re-renders live with no
 * reload/route change), embedded route presentation and resolved navigation.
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
import { resolveInterfaceNavigation } from "./navigation";
import {
    getDefaultInterfaceRegistry,
    type InterfaceRegistry,
} from "./registry";
import {
    applyInterfaceAttributes,
    hasStoredInterfacePreference,
    normalizeInterfaceId,
    persistInterfaceId,
} from "./selection";
import type { InterfaceDescriptor, ResolvedInterfaceNavEntry } from "./types";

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
    /** Interface-contributed navigation entries resolved for the current project. */
    navigation: ResolvedInterfaceNavEntry[];
    /** Current project id (pid), if any. */
    projectId: string | null;
    /** Current project name, if any (used to resolve projectPath navigation). */
    projectName: string | null;
};

const InterfaceContext = createContext<InterfaceContextType | undefined>(undefined);

function isEmbeddedFor(descriptor: InterfaceDescriptor, pathname: string): boolean {
    if (!descriptor.embeddedRoutes || descriptor.embeddedRoutes.length === 0) return false;
    const routeId = routeIdForPathname(pathname, descriptor);
    return Boolean(routeId && descriptor.embeddedRoutes.includes(routeId));
}

function contextValue(
    descriptor: InterfaceDescriptor,
    registry: InterfaceRegistry,
    projectId: string | null,
    projectName: string | null,
    setInterface: (id: string) => void,
): InterfaceContextType {
    return {
        interface: descriptor,
        interfaces: registry.list(),
        defaultInterface: registry.defaultDescriptor(),
        setInterface,
        isEmbedded: (pathname) => isEmbeddedFor(descriptor, pathname),
        navigation: resolveInterfaceNavigation(descriptor, projectName),
        projectId,
        projectName,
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
    let projectName: string | null = null;
    try {
        const project = useProject();
        projectUUID = project.projectUUID;
        projectName = project.projectName;
    } catch {
        projectUUID = null;
        projectName = null;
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
        () => contextValue(active, activeRegistry, projectUUID, projectName, setInterface),
        [active, activeRegistry, projectUUID, projectName, setInterface],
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
    return contextValue(fallback, defaultRegistry, null, null, () => {});
}
