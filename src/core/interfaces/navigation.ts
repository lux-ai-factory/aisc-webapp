import type {
    InterfaceDescriptor,
    InterfaceNavEntry,
    ResolvedInterfaceNavEntry,
} from "./types";

/** Resolve an interface's navigation entries for the current project context. */
export function resolveInterfaceNavigation(
    descriptor: Pick<InterfaceDescriptor, "navigation">,
    projectName?: string | null,
): ResolvedInterfaceNavEntry[] {
    const out: ResolvedInterfaceNavEntry[] = [];
    for (const entry of descriptor.navigation ?? []) {
        let to: string | undefined;
        if (entry.to) {
            to = entry.to;
        } else if (entry.projectPath) {
            if (!projectName) continue;
            const relative = entry.projectPath.replace(/^\/+/, "");
            to = `/projects/${projectName}/${relative}`;
        }
        if (!to) continue;
        out.push({
            label: entry.label,
            group: entry.group?.trim() || "Interface",
            to,
            icon: entry.icon,
            monitoring: entry.monitoring,
            embedded: entry.embedded,
        });
    }
    return out;
}

/** Filter resolved navigation entries by embedded workspace and monitoring visibility. */
export function filterInterfaceNavigation(
    entries: ResolvedInterfaceNavEntry[],
    options: { embedded?: boolean; showMonitoring: boolean },
): ResolvedInterfaceNavEntry[] {
    return entries.filter((entry) => {
        if (entry.monitoring && !options.showMonitoring) return false;
        if (options.embedded !== undefined && Boolean(entry.embedded) !== options.embedded) {
            return false;
        }
        return true;
    });
}

/** Group resolved entries by their declared group, preserving order. */
export function groupInterfaceNavigation(
    entries: ResolvedInterfaceNavEntry[],
): Array<{ title: string; entries: ResolvedInterfaceNavEntry[] }> {
    const groups: Array<{ title: string; entries: ResolvedInterfaceNavEntry[] }> = [];
    for (const entry of entries) {
        let group = groups.find((g) => g.title === entry.group);
        if (!group) {
            group = { title: entry.group, entries: [] };
            groups.push(group);
        }
        group.entries.push(entry);
    }
    return groups;
}

export type { InterfaceNavEntry };
