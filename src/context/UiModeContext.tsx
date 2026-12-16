/**
 * UiModeProvider — the live source of the two presentation/workflow profiles.
 *
 * Reads the effective `uiProfile` / `assessmentMode` once at boot (stored override, else the
 * deployment default), exposes setters that update React state immediately (so the shell re-renders
 * live, with no page reload and no route change), persists overrides client-side, and mirrors the
 * values onto <html> for CSS-only use.
 *
 * Must sit inside `ProjectProvider`: `assessmentMode` is keyed per project.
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
    complianceFlow,
    persistAssessmentMode,
    persistUiProfile,
    assessmentShell,
    resolveAssessmentMode,
    resolveUiProfile,
    type AssessmentMode,
    type UiProfile,
} from "../lib/presentation";

type UiModeContextType = {
    uiProfile: UiProfile;
    assessmentMode: AssessmentMode;
    /** True when the assessment (guided) look is selected; the shell swap. */
    assessmentShell: boolean;
    /** True when the compliance workflow (a superset of runner) is selected. */
    complianceFlow: boolean;
    /** The project the assessmentMode is (or would be) stored under, if any. */
    projectId: string | null;
    setUiProfile: (profile: UiProfile) => void;
    setAssessmentMode: (mode: AssessmentMode) => void;
};

const UiModeContext = createContext<UiModeContextType | undefined>(undefined);

/** The value used when no provider is present (e.g. a component rendered standalone in a test). */
const FALLBACK_UI_MODE: UiModeContextType = {
    uiProfile: 'app',
    assessmentMode: 'runner',
    assessmentShell: false,
    complianceFlow: false,
    projectId: null,
    setUiProfile: () => {},
    setAssessmentMode: () => {},
};

export function UiModeProvider({ children }: { children: ReactNode }) {
    const { projectUUID } = useProject();
    const [uiProfile, setUiProfileState] = useState<UiProfile>(() => resolveUiProfile());
    const [assessmentMode, setAssessmentModeState] = useState<AssessmentMode>(() =>
        resolveAssessmentMode(projectUUID),
    );

    // Re-resolve the workflow when the selected project changes (the override is per project).
    useEffect(() => {
        setAssessmentModeState(resolveAssessmentMode(projectUUID));
    }, [projectUUID]);

    // Mirror the live values onto <html> for CSS-only differences.
    useEffect(() => {
        applyUiModeAttributes(uiProfile, assessmentMode);
    }, [uiProfile, assessmentMode]);

    const setUiProfile = useCallback((profile: UiProfile) => {
        persistUiProfile(profile);
        setUiProfileState(profile);
    }, []);

    const setAssessmentMode = useCallback(
        (mode: AssessmentMode) => {
            persistAssessmentMode(mode, projectUUID);
            setAssessmentModeState(mode);
        },
        [projectUUID],
    );

    return (
        <UiModeContext.Provider
            value={{
                uiProfile,
                assessmentMode,
                assessmentShell: assessmentShell(uiProfile),
                complianceFlow: complianceFlow(assessmentMode),
                projectId: projectUUID,
                setUiProfile,
                setAssessmentMode,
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
