import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useProject } from "../context/ProjectContext";
import { getOverview } from "../lib/overview";
import { listReports, type PastReport } from "../lib/report";

/** Shared evidence-hub data (latest card version + report history) for hub variants. */
export function useEvidenceHubData() {
    const { project_name } = useParams();
    const { projectUUID: pid } = useProject();
    const [version, setVersion] = useState<number | null>(null);
    const [reports, setReports] = useState<PastReport[]>([]);

    useEffect(() => {
        if (!pid) return;
        getOverview(pid)
            .then((o) => setVersion(o.latestCardVersion))
            .catch(() => setVersion(null));
    }, [pid]);

    useEffect(() => {
        if (!pid) return;
        listReports(pid)
            .then((all) =>
                setReports(
                    [...all].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
                ),
            )
            .catch(() => setReports([]));
    }, [pid]);

    const base = project_name ? `/projects/${project_name}` : null;
    return { project_name, pid, base, version, reports };
}
