/**
 * Presentation and workflow mode for the webapp: one **Classic / Guided** toggle.
 *
 * - `classic` — the standard webapp look (`uiProfile = 'app'`) and runner workflow
 *   (`assessmentMode = 'runner'`): classic shell/LeftBar and classic pages.
 * - `guided` — the assessment/pilot look (`uiProfile = 'assessment'`) and compliance
 *   workflow (`assessmentMode = 'compliance'`): AssessmentShell, landing 4-step plan,
 *   the step 2 control-objectives pages, step 4 hub and embedded classic runner views.
 *
 * The derived `uiProfile` / `assessmentMode` values keep existing `assessmentShell` /
 * `complianceFlow` consumers working; there is never a mixed state.
 *
 * Deployment defaults come from the runtime `VITE_UI_PROFILE` / `VITE_ASSESSMENT_MODE`
 * env vars (the `.env` files map them to `APP_*` placeholders replaced by nginx
 * `env.sh`). Either a guided look signal or a guided workflow signal makes the default
 * `guided`; otherwise `classic`. Unset/unreplaced placeholders fall back to `classic`.
 *
 * The preference is per-user client-side only (`localStorage`). Legacy separate
 * `aisc.uiProfile.v1` / `aisc.assessmentMode.v1[.<pid>]` choices are migrated once on
 * boot into `aisc.uiMode.v1`.
 */

export type UiMode = 'classic' | 'guided';
export type UiProfile = 'app' | 'assessment';
export type AssessmentMode = 'runner' | 'compliance';

/** Per-user single mode preference. Versioned so a future shape can migrate. */
export const UI_MODE_KEY = 'aisc.uiMode.v1';

/** Legacy per-user look key, read only for migration into `UI_MODE_KEY`. */
export const UI_PROFILE_KEY = 'aisc.uiProfile.v1';

/** Legacy per-project workflow key, read only for migration into `UI_MODE_KEY`. */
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

/** Deployment default mode: guided when either env signal says guided, else classic. */
export function defaultUiMode(): UiMode {
    const profile = envValue('VITE_UI_PROFILE');
    const workflow = envValue('VITE_ASSESSMENT_MODE');
    if (
        profile === 'assessment' ||
        profile === 'pilot' ||
        profile === 'guided' ||
        workflow === 'compliance' ||
        workflow === 'guided'
    ) {
        return 'guided';
    }
    return 'classic';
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

function removeLocal(key: string): void {
    try {
        window.localStorage.removeItem(key);
    } catch {
        /* ignore storage errors */
    }
}

/** Map a stored/deployed value to the single mode, accepting legacy vocabulary. */
function normalizeUiMode(value: unknown): UiMode | null {
    if (value === 'classic') return 'classic';
    if (value === 'guided') return 'guided';
    // Legacy/compatibility values from the two-toggle era.
    if (value === 'app' || value === 'current' || value === 'runner') return 'classic';
    if (value === 'assessment' || value === 'pilot' || value === 'compliance') return 'guided';
    return null;
}

export function isUiMode(value: unknown): value is UiMode {
    return value === 'classic' || value === 'guided';
}

export function readStoredUiMode(): UiMode | null {
    const raw = readLocal(UI_MODE_KEY);
    const mode = normalizeUiMode(raw);
    if (mode && raw !== mode) writeLocal(UI_MODE_KEY, mode);
    return mode;
}

/**
 * Derive a mode from the legacy two-toggle keys for the current project (and the
 * project-less fallback). Guided wins when either legacy signal was guided.
 */
function legacyStoredUiMode(projectId?: string | null): UiMode | null {
    const signals: UiMode[] = [];
    const profile = normalizeUiMode(readLocal(UI_PROFILE_KEY));
    if (profile) signals.push(profile);
    const workflowKeys = [assessmentModeKey(projectId), assessmentModeKey(null)];
    for (const key of workflowKeys) {
        const workflow = normalizeUiMode(readLocal(key));
        if (workflow) signals.push(workflow);
    }
    if (signals.includes('guided')) return 'guided';
    if (signals.length > 0) return 'classic';
    return null;
}

/** The effective mode: stored single preference, else migrated legacy choice, else default. */
export function resolveUiMode(projectId?: string | null): UiMode {
    const stored = readStoredUiMode();
    if (stored) return stored;
    const migrated = legacyStoredUiMode(projectId);
    if (migrated) {
        writeLocal(UI_MODE_KEY, migrated);
        // Carry the legacy choice forward and clean up the old keys.
        removeLocal(UI_PROFILE_KEY);
        removeLocal(assessmentModeKey(projectId));
        removeLocal(assessmentModeKey(null));
        return migrated;
    }
    return defaultUiMode();
}

export function persistUiMode(mode: UiMode): void {
    writeLocal(UI_MODE_KEY, mode);
}

/** Derive the look from the single mode (guided = assessment look, classic = app look). */
export const uiProfileForMode = (mode: UiMode): UiProfile =>
    mode === 'guided' ? 'assessment' : 'app';

/** Derive the workflow from the single mode (guided = compliance, classic = runner). */
export const assessmentModeForMode = (mode: UiMode): AssessmentMode =>
    mode === 'guided' ? 'compliance' : 'runner';

export const assessmentShell = (profile: UiProfile): boolean => profile === 'assessment';

export const complianceFlow = (mode: AssessmentMode): boolean => mode === 'compliance';

/** Mirror the derived profile/workflow (and the single mode) onto <html>. */
export function applyUiModeAttributes(
    profile: UiProfile,
    workflow: AssessmentMode,
    mode?: UiMode,
): void {
    try {
        const root = document.documentElement;
        root.setAttribute('data-ui-profile', profile);
        root.setAttribute('data-assessment-mode', workflow);
        if (mode) root.setAttribute('data-ui-mode', mode);
    } catch {
        /* no document (e.g. tests without jsdom); nothing to mirror */
    }
}
