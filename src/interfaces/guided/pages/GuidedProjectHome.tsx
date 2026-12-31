import { Fragment } from "react";
import { Typography, Box, CircularProgress } from "@mui/material";
import { Link } from "react-router-dom";
import { useProject } from "../../../context/ProjectContext";
import { useProjectOverview } from "../../../hooks/useProjectOverview";
import { projectCreatedDate, projectSlug } from "../../../lib/overview";
import { PUBLIC_CATALOGUE_URL } from "../../../config";
import ProjectStatusCards from "../../../components/ProjectStatusCards";
import "../../../styles/common.css";

/** Guided project overview: the assessment header + four-step plan. */
export default function GuidedProjectHome() {
    const { projectUUID: pid, projectName } = useProject();
    const { overview, error } = useProjectOverview(pid);

    if (!pid) {
        return <Typography color="text.secondary">Select a project to open the overview.</Typography>;
    }

    const base = projectName ? `/projects/${projectName}` : null;
    const steps = base
        ? [
              {
                  n: '1',
                  svc: 'Qualification',
                  title: 'Qualify the AI system',
                  body: 'Describe the system, its components and its risks in a versioned AI card.',
                  to: `${base}/qualification`,
              },
              {
                  n: '2',
                  svc: 'Control objectives',
                  title: 'Set control objectives',
                  body: "Rate the system's risks and link them to the control objectives it must meet.",
                  to: `${base}/control-objectives`,
              },
              {
                  n: '3',
                  svc: 'Catalogue',
                  title: 'Choose tests and checklists',
                  body: 'Browse tests and checklists and install them in one click.',
                  to: `${base}/plugins`,
              },
              {
                  n: '4',
                  svc: 'Evidence',
                  title: 'Collect evidence',
                  body: 'Answer the checklists, run the tests, see the results and compose the report, in one place.',
                  to: `${base}/sandbox`,
              },
          ]
        : [];

    return (
        <Box>
            <div className="assessment-project-head">
                <h1 className="assessment-project-title">{projectName ?? 'Project'}</h1>
                <p className="assessment-project-subtitle">
                    {projectSlug(projectName) || projectName}
                    {overview?.projectCreatedAt
                        ? ` · created ${projectCreatedDate(overview.projectCreatedAt)}`
                        : ''}
                </p>
                {overview?.projectDescription && (
                    <p className="assessment-project-desc">{overview.projectDescription}</p>
                )}
            </div>
            {steps.length === 4 && (
                <div className="assessment-landing">
                    <section className="assessment-plan-block">
                        <h2 className="assessment-landing-title">Plan the assessment</h2>
                        <div className="assessment-landing-plan">
                            {steps.slice(0, 3).map((s, i) => {
                                const content = (
                                    <>
                                        <span className="assessment-step-svc">{s.svc}</span>
                                        <h3>{s.n}. {s.title}</h3>
                                        <p>{s.body}</p>
                                        <span className="assessment-step-open">Open →</span>
                                    </>
                                );
                                return (
                                    <Fragment key={s.n}>
                                        {i > 0 && <div className="assessment-arrow" aria-hidden="true" />}
                                        {s.n === '3' ? (
                                            <a
                                                className="assessment-step"
                                                href={PUBLIC_CATALOGUE_URL}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                aria-label={`${s.n}. ${s.title} (opens the public catalogue in a new tab)`}
                                                title="Opens the public catalogue in a new tab"
                                            >
                                                {content}
                                            </a>
                                        ) : (
                                            <Link className="assessment-step" to={s.to}>
                                                {content}
                                            </Link>
                                        )}
                                    </Fragment>
                                );
                            })}
                        </div>
                    </section>
                    <div className="assessment-down" aria-hidden="true" />
                    <Link className="assessment-step assessment-step--sandbox" to={`${base}/evidence`}>
                        <span className="assessment-step-svc">Evidence</span>
                        <h3>4. AI Assessment Sandbox</h3>
                        <p>Answer the checklists, run the tests, see the results and compose the report, in one place.</p>
                        <span className="assessment-step-open">Open →</span>
                    </Link>
                </div>
            )}
            <ProjectStatusCards overview={overview} base={base} presentation="assessment" />
            {error && <Typography color="error">{error}</Typography>}
            {overview === null && !error && <CircularProgress />}
        </Box>
    );
}
