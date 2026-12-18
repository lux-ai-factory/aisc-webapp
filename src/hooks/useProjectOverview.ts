import { useCallback, useEffect, useState } from "react";
import { getOverview, type OverviewData } from "../lib/overview";

/** Shared project overview fetch used by the classic and interface-owned overview pages. */
export function useProjectOverview(pid: string | null | undefined) {
    const [overview, setOverview] = useState<OverviewData | null>(null);
    const [error, setError] = useState<string | null>(null);

    const refresh = useCallback(async () => {
        if (!pid) return;
        setError(null);
        try {
            setOverview(await getOverview(pid));
        } catch (e) {
            setError(e instanceof Error ? e.message : 'failed to load overview');
        }
    }, [pid]);

    useEffect(() => {
        setOverview(null);
        void refresh();
    }, [refresh]);

    return { overview, error, refresh };
}
