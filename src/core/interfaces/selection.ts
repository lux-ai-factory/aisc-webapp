/**
 * Interface selection: which interface is active, per-user preference storage,
 * deployment default and legacy migration.
 *
 * Storage key `aisc.uiInterface.v1` stores an interface id. Precedence:
 *   1. stored custom id (if still registered)
 *   2. deployment default from `VITE_UI_INTERFACE` (runtime placeholder `APP_UI_INTERFACE`)
 *   3. legacy env signals `VITE_UI_PROFILE` / `VITE_ASSESSMENT_MODE`
 *   4. legacy stored signals `aisc.uiMode.v1`, `aisc.uiProfile.v1`,
 *      `aisc.assessmentMode.v1[.<projectId>]` (migrated once)
 *   5. built-in fallback `classic` (or the first registered interface)
 *
 * Unknown/removed stored ids fall back safely to the deployment default.
 */
import type { InterfaceDescriptor } from "./types";

/** Per-user interface preference. */
export const UI_INTERFACE_KEY = "aisc.uiInterface.v1";

/** Legacy single-mode key, read only for migration into `UI_INTERFACE_KEY`. */
export const UI_MODE_KEY = "aisc.uiMode.v1";

/** Legacy look key, read only for migration into `UI_INTERFACE_KEY`. */
export const UI_PROFILE_KEY = "aisc.uiProfile.v1";

/** Legacy per-project workflow key, read only for migration. */
export const assessmentModeKey = (projectId?: string | null): string =>
    `aisc.assessmentMode.v1${projectId ? `.${projectId}` : ""}`;

/** Minimal registry view needed by the resolver. */
export interface RegistryView {
    list(): InterfaceDescriptor[];
    get(id: string): InterfaceDescriptor | undefined;
}

const LEGACY_ALIASES: Record<string, string> = {
    classic: "classic",
    app: "classic",
    current: "classic",
    runner: "classic",
    guided: "guided",
    assessment: "guided",
    pilot: "guided",
    compliance: "guided",
};

function envValue(name: string): string {
    try {
        const env = import.meta.env as unknown as Record<string, unknown>;
        return String(env[name] ?? "").trim().toLowerCase();
    } catch {
        return "";
    }
}

function isUnreplacedPlaceholder(value: string): boolean {
    return !value || value === "app_ui_interface" || value === "app_ui_profile" || value === "app_assessment_mode";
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
        /* storage may be unavailable; in-memory state still applies */
    }
}

function removeLocal(key: string): void {
    try {
        window.localStorage.removeItem(key);
    } catch {
        /* ignore storage errors */
    }
}

/** Normalize an id or legacy value to a registered interface id, or null. */
export function normalizeInterfaceId(
    value: unknown,
    registry: RegistryView,
): string | null {
    if (typeof value !== "string") return null;
    const raw = value.trim().toLowerCase();
    if (!raw) return null;
    if (registry.get(raw)) return raw;
    const alias = LEGACY_ALIASES[raw];
    if (alias && registry.get(alias)) return alias;
    return null;
}

/** Deployment default interface id (resolved to a registered interface). */
export function defaultInterfaceId(registry: RegistryView): string {
    const explicit = envValue("VITE_UI_INTERFACE");
    if (!isUnreplacedPlaceholder(explicit)) {
        const resolved = normalizeInterfaceId(explicit, registry);
        if (resolved) return resolved;
    }
    const profile = envValue("VITE_UI_PROFILE");
    const workflow = envValue("VITE_ASSESSMENT_MODE");
    const guidedSignal =
        profile === "assessment" ||
        profile === "pilot" ||
        profile === "guided" ||
        workflow === "compliance" ||
        workflow === "guided";
    if (guidedSignal) {
        const resolved = normalizeInterfaceId("guided", registry);
        if (resolved) return resolved;
    }
    const classic = normalizeInterfaceId("classic", registry);
    if (classic) return classic;
    const first = registry.list()[0];
    if (first) return first.id;
    throw new Error("No interfaces are registered");
}

export function defaultInterface(registry: RegistryView): InterfaceDescriptor {
    const id = defaultInterfaceId(registry);
    const found = registry.get(id);
    if (!found) throw new Error(`Default interface '${id}' is not registered`);
    return found;
}

/** The stored interface id if present and registered, else null (does not migrate). */
export function readStoredInterfaceId(registry: RegistryView): string | null {
    const raw = readLocal(UI_INTERFACE_KEY);
    if (raw === null) return null;
    const id = normalizeInterfaceId(raw, registry);
    if (id && raw !== id) writeLocal(UI_INTERFACE_KEY, id);
    return id;
}

export function hasStoredInterfacePreference(): boolean {
    return readLocal(UI_INTERFACE_KEY) !== null;
}

function legacyStoredInterfaceId(
    registry: RegistryView,
    projectId?: string | null,
): string | null {
    const signals: string[] = [];
    const add = (value: unknown) => {
        const id = normalizeInterfaceId(value, registry);
        if (id) signals.push(id);
    };
    add(readLocal(UI_MODE_KEY));
    add(readLocal(UI_PROFILE_KEY));
    add(readLocal(assessmentModeKey(projectId)));
    add(readLocal(assessmentModeKey(null)));
    if (signals.length === 0) return null;
    const guided = normalizeInterfaceId("guided", registry);
    if (guided && signals.includes(guided)) return guided;
    return signals[0] ?? null;
}

/** Resolve the effective interface id: stored preference, legacy migration, default. */
export function resolveInterfaceId(
    registry: RegistryView,
    projectId?: string | null,
): string {
    const rawStored = readLocal(UI_INTERFACE_KEY);
    if (rawStored !== null) {
        const stored = normalizeInterfaceId(rawStored, registry);
        if (stored) {
            if (rawStored !== stored) writeLocal(UI_INTERFACE_KEY, stored);
            return stored;
        }
        // A stored id that no longer exists falls back to the deployment default.
        return defaultInterfaceId(registry);
    }
    const migrated = legacyStoredInterfaceId(registry, projectId);
    if (migrated) {
        writeLocal(UI_INTERFACE_KEY, migrated);
        removeLocal(UI_MODE_KEY);
        removeLocal(UI_PROFILE_KEY);
        removeLocal(assessmentModeKey(projectId));
        removeLocal(assessmentModeKey(null));
        return migrated;
    }
    return defaultInterfaceId(registry);
}

export function persistInterfaceId(id: string): void {
    writeLocal(UI_INTERFACE_KEY, id);
    removeLocal(UI_MODE_KEY);
    removeLocal(UI_PROFILE_KEY);
    removeLocal(assessmentModeKey(null));
}

/** Mirror the active interface's look/id onto <html> for CSS/tests. */
export function applyInterfaceAttributes(descriptor: InterfaceDescriptor): void {
    try {
        const root = document.documentElement;
        root.setAttribute("data-ui-profile", descriptor.look.profile);
        root.setAttribute(
            "data-assessment-mode",
            descriptor.look.assessmentMode ?? "runner",
        );
        root.setAttribute("data-ui-interface", descriptor.id);
        root.setAttribute("data-ui-mode", descriptor.id);
    } catch {
        /* no document (e.g. tests without jsdom); nothing to mirror */
    }
}

export const interfaceAssessmentShell = (descriptor: InterfaceDescriptor): boolean =>
    descriptor.look.profile === "assessment";

export const interfaceComplianceFlow = (descriptor: InterfaceDescriptor): boolean =>
    (descriptor.look.assessmentMode ?? "runner") === "compliance";
