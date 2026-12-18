import { Box, Typography } from '@mui/material';
import { Link, useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useProject } from '../context/ProjectContext';
import { useUiMode } from '../context/UiModeContext';
import { getOverview } from '../lib/overview';
import { listReports, type PastReport } from '../lib/report';
import { getProjectResults } from '../lib/results';
import '../styles/common.css';

/**
 * Collect evidence hub: four columns — answer checklists, run tests, results
 * and report — scoped to the latest AI card version. Each column opens the page that holds it.
 *
 * In the assessment profile the same hub is Step 4, the AI Assessment Sandbox,
 * rendered in the assessment look; the standard app profile keeps the
 * original presentation unchanged.
 */
const EvidenceHub = () => {
    const { project_name } = useParams();
    const { projectUUID: pid } = useProject();
    const { assessmentShell } = useUiMode();
    const [version, setVersion] = useState<number | null>(null);
    const [reports, setReports] = useState<PastReport[]>([]);
    const [supersetUrl, setSupersetUrl] = useState<string | null>(null);

    useEffect(() => {
        if (!pid) return;
        getOverview(pid)
            .then((o) => setVersion(o.latestCardVersion))
            .catch(() => setVersion(null));
    }, [pid]);

    // The report column's version and history: every past report with the
    // AI-card version it snapshotted, newest first.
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

    // Guided Step 4's Results box opens the Superset analytics dashboard when the
    // backend can mint a scoped link; otherwise it falls back to the internal
    // dashboard page (which explains how to configure the bridge).
    useEffect(() => {
        if (!assessmentShell || !pid) {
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
    }, [assessmentShell, pid]);

    const base = project_name ? `/projects/${project_name}` : null;
    const columns = [
        {
            key: 'checklists',
            svc: 'Checklists',
            title: 'Answer checklists',
            body: 'Work through the installed checklists and record the answers.',
            assessmentBody:
                'Work through the checklists installed and enabled through the public catalogue, and record the answers.',
            to: 'checklists',
        },
        {
            key: 'tests',
            svc: 'Tests',
            title: 'Run tests',
            body: 'Execute the installed tests on the system and its components.',
            assessmentBody:
                'Open the classic assessment workspace to configure and run the installed tests.',
            assessmentTo: 'evaluations-overview',
            to: 'sandbox',
        },
        {
            key: 'results',
            svc: 'Results',
            title: 'Results',
            body: 'See the runs for the selected AI card version and their measurements.',
            assessmentBody:
                "Open the Superset dashboard for this project's runs and results.",
            to: 'dashboard',
        },
        {
            key: 'report',
            svc: 'Report',
            title: 'Report',
            body: 'Compose the report from the evidence collected for this version.',
            assessmentBody: 'Open the reporting setup and report generator.',
            to: 'report',
        },
    ];

    if (assessmentShell) {
        return (
            <div className="assessment-qual-page assessment-evidence-page">
                <div className="assessment-qual-top">
                    <div>
                        <span className="assessment-qual-kicker">
                            Step 4 · AI Assessment Sandbox
                        </span>
                        <h2 className="assessment-qual-title">AI Assessment Sandbox</h2>
                        <p className="assessment-qual-sub">
                            {project_name ?? 'Project'}
                            {version !== null && (
                                <>
                                    {' · '}
                                    <span data-testid="card-version">AI card v{version}</span>
                                </>
                            )}
                        </p>
                    </div>
                    {base && (
                        <div
                            className="assessment-qual-actions"
                            role="toolbar"
                            aria-label="Sandbox actions"
                        >
                            <Link
                                to={`${base}/evidence-map`}
                                className="assessment-qual-action assessment-evidence-map-link"
                                data-testid="evidence-map-link"
                            >
                                Open the evidence map →
                            </Link>
                        </div>
                    )}
                </div>

                <div className="assessment-evidence-grid">
                    {base &&
                        columns.map((c) => {
                            const externalResultsUrl =
                                c.key === 'results' ? supersetUrl : null;
                            const content = (
                                <>
                                    <span className="assessment-step-svc">{c.svc}</span>
                                    <h3>{c.title}</h3>
                                    <p>{c.assessmentBody}</p>
                                    <span className="assessment-step-open">
                                        {externalResultsUrl ? 'Open ↗' : 'Open →'}
                                    </span>
                                </>
                            );
                            if (externalResultsUrl) {
                                return (
                                    <a
                                        key={c.key}
                                        href={externalResultsUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="assessment-step assessment-evidence-box"
                                        data-testid={`evidence-box-${c.key}`}
                                    >
                                        {content}
                                    </a>
                                );
                            }
                            return (
                                <Link
                                    key={c.key}
                                    to={`${base}/${c.assessmentTo ?? c.to}`}
                                    className="assessment-step assessment-evidence-box"
                                    data-testid={`evidence-box-${c.key}`}
                                >
                                    {content}
                                </Link>
                            );
                        })}
                </div>

                {base && (
                    <section
                        className="assessment-evidence-history"
                        aria-label="Report history"
                        data-testid="report-history"
                    >
                        <h3 className="assessment-qual-section-title">Report history</h3>
                        {reports.length === 0 ? (
                            <p
                                className="assessment-qual-hint"
                                data-testid="report-history-empty"
                            >
                                No report has been generated for this project yet.
                            </p>
                        ) : (
                            <ul className="assessment-evidence-history-list">
                                {reports.map((r) => (
                                    <li key={r.pid}>
                                        <Link
                                            to={`${base}/report`}
                                            className="assessment-evidence-history-link"
                                        >
                                            <span className="assessment-qual-field-chip">
                                                {r.system_version?.number != null
                                                    ? `AI card v${r.system_version.number}`
                                                    : 'no version'}
                                            </span>
                                            <span className="assessment-qual-caption">
                                                {r.format.toUpperCase()} ·{' '}
                                                {r.created_at.slice(0, 10)}
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                )}
            </div>
        );
    }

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
                    columns.map((c) => (
                        <Box key={c.key} component={Link} to={`${base}/${c.to}`} className="brand-step">
                            <span className="brand-mono brand-step-svc">{c.svc}</span>
                            <Typography variant="h6" className="brand-step-title">
                                {c.title}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                {c.body}
                            </Typography>
                            <span className="brand-step-open">Open →</span>
                        </Box>
                    ))}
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
