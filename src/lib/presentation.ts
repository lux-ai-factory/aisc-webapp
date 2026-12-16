/**
 * Presentation and workflow profiles for the webapp.
 *
 * Two knobs, both read once at boot and then overridable in-app:
 *
 * - `uiProfile` (`app` | `assessment`) — presentation only (shell/nav/theme). Per-user.
 *   `app` is the standard shell (left navigation); `assessment` is the guided landing/compliance look.
 * - `assessmentMode` (`runner` | `compliance`) — workflow only. Per-project.
 *
 * Deployment defaults come from the runtime `APP_UI_PROFILE` / `APP_ASSESSMENT_MODE` environment
 * variables through the existing nginx `env.sh` injection: `.env` maps `VITE_*` to an `APP_*`
 * placeholder, Vite bakes the placeholder into the bundle, and the container entrypoint replaces it.
 * An unset (or unreplaced) placeholder falls back to the safe default below.
 *
 * Overrides are client-side only (localStorage): no backend call, no new model/table/API. Legacy
 * stored look values (`current` / `pilot`) are migrated to `app` / `assessment` on read.
 */

export type UiProfile = 'app' | 'assessment';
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

/** Deployment default look. `assessment` only when explicitly injected; otherwise `app`. */
export function defaultUiProfile(): UiProfile {
    const raw = envValue('VITE_UI_PROFILE');
    return raw === 'assessment' || raw === 'pilot' ? 'assessment' : 'app';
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

/** Map a stored/deployed look value, including the legacy `current`/`pilot`, to the current pair. */
function normalizeUiProfile(value: unknown): UiProfile | null {
    if (value === 'app' || value === 'current') return 'app';
    if (value === 'assessment' || value === 'pilot') return 'assessment';
    return null;
}

export function isUiProfile(value: unknown): value is UiProfile {
    return value === 'app' || value === 'assessment';
}

export function isAssessmentMode(value: unknown): value is AssessmentMode {
    return value === 'runner' || value === 'compliance';
}

export function readStoredUiProfile(): UiProfile | null {
    const raw = readLocal(UI_PROFILE_KEY);
    const profile = normalizeUiProfile(raw);
    // Carry a legacy choice forward by rewriting it in the current vocabulary.
    if (profile && raw !== profile) writeLocal(UI_PROFILE_KEY, profile);
    return profile;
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

export const assessmentShell = (profile: UiProfile): boolean => profile === 'assessment';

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
