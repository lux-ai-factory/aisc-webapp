/**
 * Classic — the standard webapp look and runner workflow.
 *
 * Owns its shell; uses the shared route pages unchanged (no page overrides,
 * no embedded routes). Adding/altering interfaces never edits core/Settings.
 */
import { defineInterface } from "../../core/interfaces/defineInterface";
import AppShell from "./AppShell";

export default defineInterface({
    id: "classic",
    name: "Classic",
    description: "The standard webapp look and runner workflow.",
    order: 1,
    look: { profile: "app", assessmentMode: "runner" },
    shell: AppShell,
    pages: {},
    embeddedRoutes: [],
});
