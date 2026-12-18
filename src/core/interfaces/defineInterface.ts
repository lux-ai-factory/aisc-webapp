import { ROUTE_DEFS } from "../routes/defs";
import type { InterfaceDescriptor, InterfaceInput, InterfaceExtraRoute, InterfaceNavEntry } from "./types";

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

/**
 * Define and validate an interface descriptor.
 *
 * Keep descriptors declarative: composition (shell/pages/embedded routes/look),
 * not a mini-language or DSL.
 */
export function defineInterface(input: InterfaceInput): InterfaceDescriptor {
    if (!input || typeof input !== "object") {
        throw new Error("defineInterface: descriptor must be an object");
    }
    if (typeof input.id !== "string" || !ID_PATTERN.test(input.id)) {
        throw new Error(
            `defineInterface: id must be a lowercase slug (got ${String(input.id)})`,
        );
    }
    if (typeof input.name !== "string" || !input.name.trim()) {
        throw new Error(`defineInterface(${input.id}): name is required`);
    }
    if (!input.look || typeof input.look.profile !== "string" || !input.look.profile.trim()) {
        throw new Error(`defineInterface(${input.id}): look.profile is required`);
    }
    if (typeof input.shell !== "function" && typeof input.shell !== "object") {
        throw new Error(`defineInterface(${input.id}): shell component is required`);
    }
    const pages = input.pages ?? {};
    if (typeof pages !== "object" || Array.isArray(pages)) {
        throw new Error(`defineInterface(${input.id}): pages must be a map of route id -> component`);
    }
    const embeddedRoutes = input.embeddedRoutes ?? [];
    if (!Array.isArray(embeddedRoutes)) {
        throw new Error(`defineInterface(${input.id}): embeddedRoutes must be an array`);
    }
    const coreIds = new Set(ROUTE_DEFS.map((route) => route.id));
    const corePaths = new Set(ROUTE_DEFS.map((route) => route.path));
    const routeIds = new Set<string>();
    const routePaths = new Set<string>();
    const routes: InterfaceExtraRoute[] = [];
    for (const route of input.routes ?? []) {
        if (!route || typeof route !== "object") {
            throw new Error(`defineInterface(${input.id}): each route must be an object`);
        }
        if (typeof route.id !== "string" || !ID_PATTERN.test(route.id)) {
            throw new Error(`defineInterface(${input.id}): route id must be a lowercase slug (got ${String(route.id)})`);
        }
        if (coreIds.has(route.id) || routeIds.has(route.id)) {
            throw new Error(`defineInterface(${input.id}): duplicate route id '${route.id}'`);
        }
        if (typeof route.path !== "string" || !route.path.startsWith("/")) {
            throw new Error(`defineInterface(${input.id}): route '${route.id}' path must start with '/'`);
        }
        if (corePaths.has(route.path) || routePaths.has(route.path)) {
            throw new Error(`defineInterface(${input.id}): duplicate route path '${route.path}'`);
        }
        const hasPage = route.page !== undefined;
        const hasRedirect = typeof route.redirectTo === "string" && route.redirectTo.length > 0;
        if (hasPage === hasRedirect) {
            throw new Error(`defineInterface(${input.id}): route '${route.id}' needs either page or redirectTo`);
        }
        if (hasPage && typeof route.page !== "function" && typeof route.page !== "object") {
            throw new Error(`defineInterface(${input.id}): route '${route.id}' page must be a component`);
        }
        if (route.redirectTo !== undefined && !hasRedirect) {
            throw new Error(`defineInterface(${input.id}): route '${route.id}' redirectTo must be a non-empty string`);
        }
        routeIds.add(route.id);
        routePaths.add(route.path);
        routes.push({ ...route, name: route.name ?? route.id });
    }
    const navigation: InterfaceNavEntry[] = [];
    for (const entry of input.navigation ?? []) {
        if (!entry || typeof entry !== "object") {
            throw new Error(`defineInterface(${input.id}): each navigation entry must be an object`);
        }
        if (typeof entry.label !== "string" || !entry.label.trim()) {
            throw new Error(`defineInterface(${input.id}): navigation label is required`);
        }
        const hasTo = typeof entry.to === "string" && entry.to.length > 0;
        const hasProjectPath = typeof entry.projectPath === "string" && entry.projectPath.length > 0;
        if (hasTo === hasProjectPath) {
            throw new Error(`defineInterface(${input.id}): navigation '${entry.label}' needs exactly one of to or projectPath`);
        }
        if (hasTo && !entry.to!.startsWith("/")) {
            throw new Error(`defineInterface(${input.id}): navigation '${entry.label}' to must start with '/'`);
        }
        if (entry.group !== undefined && typeof entry.group !== "string") {
            throw new Error(`defineInterface(${input.id}): navigation group must be a string`);
        }
        navigation.push({ ...entry, label: entry.label.trim() });
    }
    if (input.pageScope !== undefined && typeof input.pageScope !== "function" && typeof input.pageScope !== "object") {
        throw new Error(`defineInterface(${input.id}): pageScope must be a component`);
    }
    return {
        id: input.id,
        name: input.name.trim(),
        description: input.description ?? "",
        order: input.order ?? 100,
        look: {
            profile: input.look.profile,
            assessmentMode: input.look.assessmentMode ?? "runner",
        },
        shell: input.shell,
        pages: { ...pages },
        embeddedRoutes: [...embeddedRoutes],
        routes,
        navigation,
        pageScope: input.pageScope,
    };
}

export function isInterfaceDescriptor(value: unknown): value is InterfaceDescriptor {
    if (!value || typeof value !== "object") return false;
    const candidate = value as Partial<InterfaceDescriptor>;
    return (
        typeof candidate.id === "string" &&
        typeof candidate.name === "string" &&
        Boolean(candidate.look) &&
        typeof candidate.look?.profile === "string" &&
        Boolean(candidate.shell)
    );
}
