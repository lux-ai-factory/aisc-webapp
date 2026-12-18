/**
 * UiModeProvider — the live source of the single Classic / Guided mode.
 *
 * Reads the effective mode once at boot (stored preference, else migrated legacy
 * preference, else deployment default), exposes `setMode` which persists and updates
 * React state immediately (live switch with no reload and no route change), and derives
 * `uiProfile` / `assessmentMode` so existing `assessmentShell` / `complianceFlow`
 * consumers keep working. Guided always means assessment look + compliance flow;
 * Classic always means app look + runner flow. The derived values are mirrored onto
 * <html> for CSS-only use.
 */
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from "react";
import { useProject } from "./ProjectContext";
import {
    applyUiModeAttributes,
    assessmentModeForMode,
    assessmentShell,
    complianceFlow,
    persistUiMode,
    readStoredUiMode,
    resolveUiMode,
    uiProfileForMode,
    type AssessmentMode,
    type UiMode,
    type UiProfile,
} from "../lib/presentation";

type UiModeContextType = {
    /** The single Classic / Guided mode. */
    mode: UiMode;
    /** Derived presentation profile (`app` | `assessment`). */
    uiProfile: UiProfile;
    /** Derived workflow (`runner` | `compliance`). */
    assessmentMode: AssessmentMode;
    /** True when the assessment (guided) look is selected; the shell swap. */
    assessmentShell: boolean;
    /** True when the compliance workflow is selected. */
    complianceFlow: boolean;
    /** The project the mode is currently viewed under, if any. */
    projectId: string | null;
    setMode: (mode: UiMode) => void;
};

const UiModeContext = createContext<UiModeContextType | undefined>(undefined);

/** The value used when no provider is present (e.g. a component rendered standalone in a test). */
const FALLBACK_UI_MODE: UiModeContextType = {
    mode: 'classic',
    uiProfile: 'app',
    assessmentMode: 'runner',
    assessmentShell: false,
    complianceFlow: false,
    projectId: null,
    setMode: () => {},
};

export function UiModeProvider({ children }: { children: ReactNode }) {
    const { projectUUID } = useProject();
    const [mode, setModeState] = useState<UiMode>(() => resolveUiMode(projectUUID));

    // Project changes only matter while no single preference has been stored yet:
    // a legacy per-project `aisc.assessmentMode.v1.<pid>` choice is migrated when
    // that project first becomes current. Once `aisc.uiMode.v1` exists, the single
    // per-user mode stays put across projects.
    useEffect(() => {
        if (readStoredUiMode() !== null) return;
        setModeState(resolveUiMode(projectUUID));
    }, [projectUUID]);

    const uiProfile = uiProfileForMode(mode);
    const assessmentMode = assessmentModeForMode(mode);

    // Mirror the live derived values onto <html> for CSS-only differences.
    useEffect(() => {
        applyUiModeAttributes(uiProfile, assessmentMode, mode);
    }, [uiProfile, assessmentMode, mode]);

    const setMode = useCallback((next: UiMode) => {
        persistUiMode(next);
        setModeState(next);
    }, []);

    return (
        <UiModeContext.Provider
            value={{
                mode,
                uiProfile,
                assessmentMode,
                assessmentShell: assessmentShell(uiProfile),
                complianceFlow: complianceFlow(assessmentMode),
                projectId: projectUUID,
                setMode,
            }}
        >
            {children}
        </UiModeContext.Provider>
    );
}

export function useUiMode(): UiModeContextType {
    const context = useContext(UiModeContext);
    // Tolerate a missing provider (rendered standalone) — fall back to the safe defaults.
    return context ?? FALLBACK_UI_MODE;
}
