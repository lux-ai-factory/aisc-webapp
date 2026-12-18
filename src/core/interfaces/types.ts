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


/** An extra route contributed by an interface in addition to the shared core route table. */
export interface InterfaceExtraRoute {
    id: string;
    name?: string;
    path: string;
    page?: InterfacePage;
    redirectTo?: string;
    projectScoped?: boolean;
    assessmentPage?: boolean;
    monitoring?: boolean;
}

/**
 * A declarative navigation link contributed by an interface. Use `to` for an
 * absolute path or `projectPath` for a project-relative path
 * (`/projects/<projectName>/<projectPath>`; skipped when outside a project).
 */
export interface InterfaceNavEntry {
    label: string;
    group?: string;
    to?: string;
    projectPath?: string;
    icon?: string;
    monitoring?: boolean;
    embedded?: boolean;
}

/** A resolved navigation entry (projectPath already applied, or skipped at root). */
export interface ResolvedInterfaceNavEntry {
    label: string;
    group: string;
    to: string;
    icon?: string;
    monitoring?: boolean;
    embedded?: boolean;
}

/** Optional interface-owned page scope wrapper (e.g. `.assessment-page`). */
export type InterfacePageScope = ComponentType<{ children: ReactNode }>;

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
    /** Extra routes contributed by this interface (appended for the active interface only). */
    routes: InterfaceExtraRoute[];
    /** Navigation links contributed by this interface (rendered by shared/custom shells). */
    navigation: InterfaceNavEntry[];
    /** Optional page scope wrapper applied to routes marked `assessmentPage`. */
    pageScope?: InterfacePageScope;
}

export type InterfaceInput = Pick<InterfaceDescriptor, "id" | "name" | "look" | "shell"> &
    Partial<Omit<InterfaceDescriptor, "id" | "name" | "look" | "shell">>;
