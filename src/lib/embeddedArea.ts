/**
 * The embedded area — the project routes the assessment flow enters at step 4.
 *
 * In assessment profile, these routes render the standard app **embedded** inside the assessment shell
 * (left nav + page content, compliance entries hidden) rather than the plain assessment presentation.
 * The assessment-owned routes (the landing, the Manage pages) render directly in the assessment shell.
 *
 * The route table itself is unchanged (I4): this is a presentation switch only.
 */

// Routes the assessment flow owns directly: the project landing and the Manage destinations.
const ASSESSMENT_OWNED = [
    /^\/projects\/[^/]+\/overview\/?$/,
    /^\/projects\/[^/]+\/settings\/?$/,
    /^\/projects\/[^/]+\/logs\/?$/,
];

/** True when `pathname` is a project route that should render the embedded app in assessment profile. */
export function isEmbeddedArea(pathname: string): boolean {
    if (!/^\/projects\/[^/]+(\/|$)/.test(pathname)) return false;
    return !ASSESSMENT_OWNED.some((pattern) => pattern.test(pathname));
}
