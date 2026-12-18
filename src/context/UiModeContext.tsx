/**
 * Compatibility wrapper over the interface runtime.
 *
 * `UiModeProvider` is an alias for `InterfaceProvider`; `useUiMode()` exposes
 * the derived presentation facade (`mode` = interface id, `uiProfile`,
 * `assessmentMode`, `assessmentShell`, `complianceFlow`, `projectId`,
 * `setMode`) so shared components can migrate gradually to `useInterface()`.
 */
import { useCallback, type ReactNode } from "react";
import {
    InterfaceProvider,
    useInterface,
} from "../core/interfaces/InterfaceContext";

export function UiModeProvider({ children }: { children: ReactNode }) {
    return <InterfaceProvider>{children}</InterfaceProvider>;
}

export function useUiMode() {
    const value = useInterface();
    const setMode = useCallback(
        (next: string) => value.setInterface(next),
        [value],
    );
    return {
        mode: value.mode,
        uiProfile: value.uiProfile,
        assessmentMode: value.assessmentMode,
        assessmentShell: value.assessmentShell,
        complianceFlow: value.complianceFlow,
        projectId: value.projectId,
        setMode,
    };
}
