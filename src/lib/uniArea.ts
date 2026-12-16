/**
 * The "uni area" — the project routes the LIST (pilot) flow enters at step 4.
 *
 * In pilot profile, these routes render the uni app **nested** inside the LIST shell (uni left nav +
 * page content, compliance entries hidden) rather than the plain LIST presentation. The LIST-owned
 * routes (the landing, the Manage pages) render directly in the LIST shell.
 *
 * The route table itself is unchanged (I4): this is a presentation switch only.
 */

// Routes the LIST flow owns directly: the project landing and the Manage destinations.
const LIST_OWNED = [
    /^\/projects\/[^/]+\/overview\/?$/,
    /^\/projects\/[^/]+\/settings\/?$/,
    /^\/projects\/[^/]+\/logs\/?$/,
];

/** True when `pathname` is a project route that should render the nested uni app in pilot profile. */
export function isUniArea(pathname: string): boolean {
    if (!/^\/projects\/[^/]+(\/|$)/.test(pathname)) return false;
    return !LIST_OWNED.some((pattern) => pattern.test(pathname));
}
