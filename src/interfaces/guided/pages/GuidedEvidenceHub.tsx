import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { getProjectResults } from '../../../lib/results';
import { useEvidenceHubData } from '../../../hooks/useEvidenceHubData';
import '../../../styles/common.css';

const COLUMNS = [
    {
        key: 'checklists',
        svc: 'Checklists',
        title: 'Answer checklists',
        body: 'Work through the checklists installed and enabled through the public catalogue, and record the answers.',
        to: 'checklists',
    },
    {
        key: 'tests',
        svc: 'Tests',
        title: 'Run tests',
        body: 'Open the classic assessment workspace to configure and run the installed tests.',
        to: 'evaluations-overview',
    },
    {
        key: 'results',
        svc: 'Results',
        title: 'Results',
        body: "Open the Superset dashboard for this project's runs and results.",
        to: 'dashboard',
    },
    {
        key: 'report',
        svc: 'Report',
        title: 'Report',
        body: 'Open the reporting setup and report generator.',
        to: 'report',
    },
];

/** Guided Step 4 hub: the AI Assessment Sandbox with four boxes and report history. */
export default function GuidedEvidenceHub() {
    const { project_name, pid, base, version, reports } = useEvidenceHubData();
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
                    COLUMNS.map((c) => {
                        const externalResultsUrl = c.key === 'results' ? supersetUrl : null;
                        const content = (
                            <>
                                <span className="assessment-step-svc">{c.svc}</span>
                                <h3>{c.title}</h3>
                                <p>{c.body}</p>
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
                                to={`${base}/${c.to}`}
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
                        <p className="assessment-qual-hint" data-testid="report-history-empty">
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
                                            {r.format.toUpperCase()} · {r.created_at.slice(0, 10)}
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
