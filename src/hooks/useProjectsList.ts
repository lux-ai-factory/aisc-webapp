import { useEffect, useState } from "react";
import { API_VERSION_PREFIX } from "../config";

const API_URL = import.meta.env.VITE_API_URL + API_VERSION_PREFIX;

export interface ProjectListRow {
    pid: string;
    name: string;
    description?: string;
    created_at?: string;
}

/** Shared project-list fetch used by the classic and interface-owned home pages. */
export function useProjectsList() {
    const [projects, setProjects] = useState<ProjectListRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        fetch(`${API_URL}/projects`)
            .then((res) => {
                if (!res.ok) throw new Error("Network response was not ok");
                return res.json();
            })
            .then((data) => {
                if (!active) return;
                setProjects(data as ProjectListRow[]);
                setLoading(false);
            })
            .catch((err) => {
                if (!active) return;
                setError(err instanceof Error ? err.message : String(err));
                setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    return { projects, loading, error };
}
