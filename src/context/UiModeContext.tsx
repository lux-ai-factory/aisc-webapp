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
    pilotShell,
    resolveAssessmentMode,
    resolveUiProfile,
    type AssessmentMode,
    type UiProfile,
} from "../lib/presentation";

type UiModeContextType = {
    uiProfile: UiProfile;
    assessmentMode: AssessmentMode;
    /** True when the pilot look is selected (the shell swap lands in a later increment). */
    pilotShell: boolean;
    /** True when the compliance workflow (a superset of runner) is selected. */
    complianceFlow: boolean;
    /** The project the assessmentMode is (or would be) stored under, if any. */
    projectId: string | null;
    setUiProfile: (profile: UiProfile) => void;
    setAssessmentMode: (mode: AssessmentMode) => void;
};

const UiModeContext = createContext<UiModeContextType | undefined>(undefined);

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
                pilotShell: pilotShell(uiProfile),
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
    if (!context) {
        throw new Error("useUiMode must be used within a UiModeProvider");
    }
    return context;
}
