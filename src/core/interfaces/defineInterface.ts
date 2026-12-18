import type { InterfaceDescriptor, InterfaceInput } from "./types";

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
