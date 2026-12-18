/**
 * Interface registry with automatic discovery.
 *
 * Every folder `src/interfaces/<id>/index.ts` or `index.tsx` whose default
 * export is an interface descriptor is picked up by Vite's eager glob. Adding a
 * folder is the whole registration step; there is no central list to edit.
 */
import { defineInterface, isInterfaceDescriptor } from "./defineInterface";
import {
    defaultInterfaceId,
    normalizeInterfaceId,
    resolveInterfaceId,
} from "./selection";
import type { InterfaceDescriptor } from "./types";

export interface InterfaceRegistry {
    list(): InterfaceDescriptor[];
    get(id: string): InterfaceDescriptor | undefined;
    has(id: string): boolean;
    /** Normalize a raw id/legacy value to a registered id, or null. */
    resolveIdentifier(value: unknown): string | null;
    /** Deployment default interface id (registered). */
    defaultId(): string;
    /** Deployment default interface descriptor. */
    defaultDescriptor(): InterfaceDescriptor;
    /** Effective interface id for this user/project (stored -> migrated -> default). */
    resolveId(projectId?: string | null): string;
}

function sortDescriptors(descriptors: InterfaceDescriptor[]): InterfaceDescriptor[] {
    return [...descriptors].sort(
        (a, b) =>
            (a.order ?? 100) - (b.order ?? 100) ||
            a.name.localeCompare(b.name) ||
            a.id.localeCompare(b.id),
    );
}

/** Build a registry from descriptors (or module objects with a default export). */
export function createInterfaceRegistry(
    inputs: Array<InterfaceDescriptor | { default?: unknown }>,
): InterfaceRegistry {
    const byId = new Map<string, InterfaceDescriptor>();
    for (const input of inputs) {
        const raw =
            input && typeof input === "object" && "default" in input
                ? (input as { default?: unknown }).default
                : input;
        if (!isInterfaceDescriptor(raw)) continue;
        const descriptor = defineInterface(raw);
        if (byId.has(descriptor.id)) {
            throw new Error(`Duplicate interface id '${descriptor.id}'`);
        }
        byId.set(descriptor.id, descriptor);
    }
    const ordered = sortDescriptors(Array.from(byId.values()));
    if (ordered.length === 0) {
        throw new Error("No interface modules found under src/interfaces/*/index.{ts,tsx}");
    }
    const registry: InterfaceRegistry = {
        list: () => ordered,
        get: (id) => byId.get(String(id).trim().toLowerCase()),
        has: (id) => byId.has(String(id).trim().toLowerCase()),
        resolveIdentifier: (value) => normalizeInterfaceId(value, registry),
        defaultId: () => defaultInterfaceId(registry),
        defaultDescriptor: () => {
            const descriptor = registry.get(registry.defaultId());
            if (!descriptor) throw new Error("Default interface is not registered");
            return descriptor;
        },
        resolveId: (projectId) => resolveInterfaceId(registry, projectId),
    };
    return registry;
}

const DISCOVERED_MODULES = import.meta.glob("../../interfaces/*/index.{ts,tsx}", {
    eager: true,
}) as Record<string, { default?: unknown }>;

let defaultRegistry: InterfaceRegistry | null = null;

/** The auto-discovered registry for this build. */
export function getDefaultInterfaceRegistry(): InterfaceRegistry {
    if (!defaultRegistry) {
        defaultRegistry = createInterfaceRegistry(Object.values(DISCOVERED_MODULES));
    }
    return defaultRegistry;
}
