import { matchPath } from "react-router-dom";
import type { InterfaceDescriptor } from "../interfaces/types";
import { ROUTE_DEFS, routeDefsFor, type RouteDef } from "./defs";

/** Static path characters, so a concrete route beats a parameterised one. */
function specificity(route: RouteDef): number {
    return route.path
        .split("/")
        .filter((segment) => segment && !segment.startsWith(":"))
        .join("/").length;
}

/** The logical route id matching a pathname (exact), or null. */
export function routeIdForPathname(
    pathname: string,
    descriptor?: InterfaceDescriptor | null,
): string | null {
    let best: RouteDef | null = null;
    let bestScore = -1;
    for (const route of descriptor ? routeDefsFor(descriptor) : ROUTE_DEFS) {
        if (!matchPath({ path: route.path, end: true }, pathname)) continue;
        const score = specificity(route);
        if (score > bestScore) {
            best = route;
            bestScore = score;
        }
    }
    return best?.id ?? null;
}

/** True for a pathname under a project (`/projects/<name>...`). */
export function isProjectPath(pathname: string): boolean {
    return /^\/projects\/[^/]+(\/|$)/.test(pathname);
}
