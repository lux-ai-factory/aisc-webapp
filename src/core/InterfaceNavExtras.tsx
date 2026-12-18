/**
 * Shared presentational helper for interface-contributed navigation entries
 * (descriptor `navigation`). Shells may render this directly or use
 * `useInterface().navigation` with their own markup.
 */
import { Link } from "react-router-dom";
import { groupInterfaceNavigation } from "./interfaces/navigation";
import type { ResolvedInterfaceNavEntry } from "./interfaces/types";

export default function InterfaceNavExtras({
    entries,
    variant = "menu",
    onNavigate,
}: {
    entries: ResolvedInterfaceNavEntry[];
    variant?: "menu" | "drawer";
    onNavigate?: () => void;
}) {
    if (entries.length === 0) return null;
    const groups = groupInterfaceNavigation(entries);
    return (
        <div className={`interface-nav-extras interface-nav-extras--${variant}`} data-testid="interface-nav-extras">
            {groups.map((group) => (
                <div key={group.title} className="interface-nav-extras-group">
                    <span className={variant === "menu" ? "assessment-menu-group" : "interface-nav-extras-title"}>
                        {group.title}
                    </span>
                    {group.entries.map((entry) => (
                        <Link
                            key={`${entry.group}:${entry.to}:${entry.label}`}
                            to={entry.to}
                            className="interface-nav-extras-link"
                            onClick={onNavigate}
                        >
                            {entry.label}
                        </Link>
                    ))}
                </div>
            ))}
        </div>
    );
}
