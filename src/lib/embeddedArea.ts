/**
 * The embedded area — the project routes that render the standard app embedded inside the assessment
 * shell (its left nav + page content, compliance entries hidden).
 *
 * The assessment-flow routes render directly in the assessment shell (no embedded nav): the landing
 * and the Manage pages, plus the assessment front-steps (Qualification, Control objectives, Risk
 * register, Catalogue, Plugins, Checklists), the Step 4 AI Assessment Sandbox hub (evidence) and
 * the Evidence map, and the guided Step 4 Report composer. Everything else —
 * the classic runner routes (sandbox, evaluations/start-evaluation, dashboard,
 * tasks, ...) — is embedded.
 *
 * The route table itself is unchanged (I4): this is a presentation switch only.
 */

// Routes that render directly in the assessment shell (not embedded).
const ASSESSMENT_OWNED = [
    /^\/projects\/[^/]+\/overview\/?$/,
    /^\/projects\/[^/]+\/logs\/?$/,
    // Assessment front-steps (plus the evidence map): direct, no embedded nav.
    /^\/projects\/[^/]+\/qualification\/?$/,
    /^\/projects\/[^/]+\/control-objectives(\/.*)?$/,
    /^\/projects\/[^/]+\/risks\/?$/,
    /^\/projects\/[^/]+\/catalogue\/?$/,
    /^\/projects\/[^/]+\/checklists(\/.*)?$/,
    /^\/projects\/[^/]+\/evidence\/?$/,
    /^\/projects\/[^/]+\/evidence-map\/?$/,
    // Guided Step 4 Report composer (layouts, looks, generated reports).
    /^\/projects\/[^/]+\/report\/?$/,
];

/** True when `pathname` is a project route that renders the embedded app in assessment profile. */
export function isEmbeddedArea(pathname: string): boolean {
    if (!/^\/projects\/[^/]+(\/|$)/.test(pathname)) return false;
    return !ASSESSMENT_OWNED.some((pattern) => pattern.test(pathname));
}
