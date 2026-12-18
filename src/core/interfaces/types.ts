/**
 * The interface contract: a webapp Interface is a plain typed composition
 * object (shell, route-page overrides, embedded-route presentation and look).
 *
 * Interfaces are auto-discovered from `src/interfaces/<id>/index.{ts,tsx}`.
 * Core, routing and Settings never name a specific interface.
 */
import type { ComponentType, ReactNode } from "react";

export type InterfaceShellProps = { children: ReactNode };

/** A route page component (shared default or interface override). */
export type InterfacePage = ComponentType;

/**
 * Visual profile of an interface. `profile` mirrors `<html data-ui-profile>`
 * (e.g. `app` | `assessment`); `assessmentMode` mirrors
 * `<html data-assessment-mode>` (e.g. `runner` | `compliance`).
 */
export interface InterfaceLook {
    profile: string;
    assessmentMode?: string;
}

/** A first-class interface descriptor. */
export interface InterfaceDescriptor {
    /** URL/storage-safe id; also `<html data-ui-interface>` and the default folder name. */
    id: string;
    name: string;
    description: string;
    /** Deterministic Settings ordering (lower first, then name/id). */
    order: number;
    look: InterfaceLook;
    /** Chrome composition root; receives the one shared route tree as children. */
    shell: ComponentType<InterfaceShellProps>;
    /** Logical route id -> page override; absent routes use shared defaults. */
    pages: Record<string, InterfacePage>;
    /** Logical route ids presented inside the interface's embedded workspace. */
    embeddedRoutes: string[];
}

export type InterfaceInput = Pick<InterfaceDescriptor, "id" | "name" | "look" | "shell"> &
    Partial<Omit<InterfaceDescriptor, "id" | "name" | "look" | "shell">>;
