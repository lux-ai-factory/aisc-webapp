import { Box, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useEvidenceHubData } from '../hooks/useEvidenceHubData';
import { getProjectResults } from '../lib/results';
import '../styles/common.css';

const COLUMNS = [
    {
        key: 'checklists',
        svc: 'Checklists',
        title: 'Answer checklists',
        body: 'Work through the installed checklists and record the answers.',
        to: 'checklists',
    },
    {
        key: 'tests',
        svc: 'Tests',
        title: 'Run tests',
        body: 'Execute the installed tests on the system and its components.',
        to: 'sandbox',
    },
    {
        key: 'results',
        svc: 'Results',
        title: 'Results',
        body: 'See the runs for the selected AI card version and their measurements.',
        to: 'dashboard',
    },
    {
        key: 'report',
        svc: 'Report',
        title: 'Report',
        body: 'Compose the report from the evidence collected for this version.',
        to: 'report',
    },
];

/** Classic Collect-evidence hub (interfaces may override the `project-evidence` route). */
const EvidenceHub = () => {
    const { base, pid, version, reports } = useEvidenceHubData();
    const [supersetUrl, setSupersetUrl] = useState<string | null>(null);

    useEffect(() => {
        if (!pid) {
            setSupersetUrl(null);
            return;
        }
        let cancelled = false;
        getProjectResults(pid)
            .then((results) => {
                if (cancelled) return;
                const url = results.dashboards_url || results.dashboard?.url || null;
                setSupersetUrl(url || null);
            })
            .catch(() => {
                if (!cancelled) setSupersetUrl(null);
            });
        return () => {
            cancelled = true;
        };
    }, [pid]);

    return (
        <Box>
            <Box className="page-header" sx={{ mb: 3 }}>
                <Typography variant="h4" className="page-header-title">
                    Collect evidence
                </Typography>
                {version !== null && (
                    <span className="brand-mono" data-testid="card-version">
                        AI card v{version}
                    </span>
                )}
                {base && (
                    <Link to={`${base}/evidence-map`} className="brand-mono" data-testid="evidence-map-link">
                        Open the evidence map →
                    </Link>
                )}
            </Box>
            <Box className="brand-steps">
                {base &&
                    COLUMNS.map((c) => {
                        const externalResultsUrl = c.key === 'results' ? supersetUrl : null;
                        const content = (
                            <>
                                <span className="brand-mono brand-step-svc">{c.svc}</span>
                                <Typography variant="h6" className="brand-step-title">
                                    {c.title}
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                    {c.body}
                                </Typography>
                                <span className="brand-step-open">
                                    {externalResultsUrl ? 'Open ↗' : 'Open →'}
                                </span>
                            </>
                        );
                        if (externalResultsUrl) {
                            return (
                                <Box
                                    key={c.key}
                                    component="a"
                                    href={externalResultsUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="brand-step"
                                    data-testid={`evidence-box-${c.key}`}
                                >
                                    {content}
                                </Box>
                            );
                        }
                        return (
                            <Box
                                key={c.key}
                                component={Link}
                                to={`${base}/${c.to}`}
                                className="brand-step"
                                data-testid={`evidence-box-${c.key}`}
                            >
                                {content}
                            </Box>
                        );
                    })}
            </Box>
            {base && (
                <Box sx={{ mt: 4 }} data-testid="report-history">
                    <Typography variant="h6" className="brand-block" sx={{ mb: 1 }}>
                        Report history
                    </Typography>
                    {reports.length === 0 ? (
                        <Typography variant="body2" color="text.secondary" data-testid="report-history-empty">
                            No report has been generated for this project yet.
                        </Typography>
                    ) : (
                        <Box className="brand-steps">
                            {reports.map((r) => (
                                <Box key={r.pid} component={Link} to={`${base}/report`} className="brand-step">
                                    <span className="brand-mono brand-step-svc">
                                        {r.system_version?.number != null
                                            ? `AI card v${r.system_version.number}`
                                            : 'no version'}
                                    </span>
                                    <Typography variant="body2" color="text.secondary">
                                        {r.format.toUpperCase()} · {r.created_at.slice(0, 10)}
                                    </Typography>
                                </Box>
                            ))}
                        </Box>
                    )}
                </Box>
            )}
        </Box>
    );
};

export default EvidenceHub;
