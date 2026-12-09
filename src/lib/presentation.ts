/**
 * Presentation and workflow profiles for the webapp.
 *
 * Two knobs, both read once at boot and then overridable in-app:
 *
 * - `uiProfile` (`current` | `pilot`) — presentation only (shell/nav/theme). Per-user.
 * - `assessmentMode` (`runner` | `compliance`) — workflow only. Per-project.
 *
 * Deployment defaults come from the runtime `APP_UI_PROFILE` / `APP_ASSESSMENT_MODE` environment
 * variables through the existing nginx `env.sh` injection: `.env` maps `VITE_*` to an `APP_*`
 * placeholder, Vite bakes the placeholder into the bundle, and the container entrypoint replaces it.
 * An unset (or unreplaced) placeholder falls back to the safe default below.
 *
 * Overrides are client-side only (localStorage): no backend call, no new model/table/API.
 */

export type UiProfile = 'current' | 'pilot';
export type AssessmentMode = 'runner' | 'compliance';

/** Per-user look preference. Versioned so a future shape can migrate. */
export const UI_PROFILE_KEY = 'aisc.uiProfile.v1';

/** Per-project workflow preference. Falls back to a project-less key when no project is selected. */
export const assessmentModeKey = (projectId?: string | null): string =>
    `aisc.assessmentMode.v1${projectId ? `.${projectId}` : ''}`;

function envValue(name: string): string {
    try {
        const env = import.meta.env as unknown as Record<string, unknown>;
        return String(env[name] ?? '').trim().toLowerCase();
    } catch {
        return '';
    }
}

/** Deployment default look. `pilot` only when explicitly injected; otherwise `current`. */
export function defaultUiProfile(): UiProfile {
    return envValue('VITE_UI_PROFILE') === 'pilot' ? 'pilot' : 'current';
}

/** Deployment default workflow. `compliance` only when explicitly injected; otherwise `runner`. */
export function defaultAssessmentMode(): AssessmentMode {
    return envValue('VITE_ASSESSMENT_MODE') === 'compliance' ? 'compliance' : 'runner';
}

function readLocal(key: string): string | null {
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

function writeLocal(key: string, value: string): void {
    try {
        window.localStorage.setItem(key, value);
    } catch {
        /* storage may be unavailable (private mode); the in-memory state still applies */
    }
}

export function isUiProfile(value: unknown): value is UiProfile {
    return value === 'current' || value === 'pilot';
}

export function isAssessmentMode(value: unknown): value is AssessmentMode {
    return value === 'runner' || value === 'compliance';
}

export function readStoredUiProfile(): UiProfile | null {
    const value = readLocal(UI_PROFILE_KEY);
    return isUiProfile(value) ? value : null;
}

export function readStoredAssessmentMode(projectId?: string | null): AssessmentMode | null {
    const value = readLocal(assessmentModeKey(projectId));
    return isAssessmentMode(value) ? value : null;
}

/** The effective look: the stored per-user override, else the deployment default. */
export function resolveUiProfile(): UiProfile {
    return readStoredUiProfile() ?? defaultUiProfile();
}

/** The effective workflow: the stored per-project override, else the deployment default. */
export function resolveAssessmentMode(projectId?: string | null): AssessmentMode {
    return readStoredAssessmentMode(projectId) ?? defaultAssessmentMode();
}

export function persistUiProfile(profile: UiProfile): void {
    writeLocal(UI_PROFILE_KEY, profile);
}

export function persistAssessmentMode(mode: AssessmentMode, projectId?: string | null): void {
    writeLocal(assessmentModeKey(projectId), mode);
}

export const pilotShell = (profile: UiProfile): boolean => profile === 'pilot';

export const complianceFlow = (mode: AssessmentMode): boolean => mode === 'compliance';

/** Mirror the profiles onto <html> so CSS-only differences need no re-mount. */
export function applyUiModeAttributes(profile: UiProfile, mode: AssessmentMode): void {
    try {
        const root = document.documentElement;
        root.setAttribute('data-ui-profile', profile);
        root.setAttribute('data-assessment-mode', mode);
    } catch {
        /* no document (e.g. tests without jsdom); nothing to mirror */
    }
}
