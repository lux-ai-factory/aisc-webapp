/**
 * The embedded area — the project routes that render the standard app embedded inside the assessment
 * shell (its left nav + page content, compliance entries hidden).
 *
 * The assessment-flow routes render directly in the assessment shell (no embedded nav): the landing
 * and the Manage pages, plus the assessment front-steps (Qualification, Control objectives, Risk
 * register, Catalogue, Plugins, Checklists) and the Evidence map. Everything else — step 4 / the runner
 * routes (sandbox, evidence, evaluations/start-evaluation, dashboard, tasks, report, ...) — is
 * embedded.
 *
 * The route table itself is unchanged (I4): this is a presentation switch only.
 */

// Routes that render directly in the assessment shell (not embedded).
const ASSESSMENT_OWNED = [
    /^\/projects\/[^/]+\/overview\/?$/,
    /^\/projects\/[^/]+\/settings\/?$/,
    /^\/projects\/[^/]+\/logs\/?$/,
    // Assessment front-steps (plus the evidence map): direct, no embedded nav.
    /^\/projects\/[^/]+\/qualification\/?$/,
    /^\/projects\/[^/]+\/control-objectives(\/.*)?$/,
    /^\/projects\/[^/]+\/risks\/?$/,
    /^\/projects\/[^/]+\/catalogue\/?$/,
    /^\/projects\/[^/]+\/plugins\/?$/,
    /^\/projects\/[^/]+\/checklists\/?$/,
    /^\/projects\/[^/]+\/evidence-map\/?$/,
];

/** True when `pathname` is a project route that renders the embedded app in assessment profile. */
export function isEmbeddedArea(pathname: string): boolean {
    if (!/^\/projects\/[^/]+(\/|$)/.test(pathname)) return false;
    return !ASSESSMENT_OWNED.some((pattern) => pattern.test(pathname));
}
