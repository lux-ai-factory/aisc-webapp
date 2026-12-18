import { Box, Typography } from "@mui/material";
import { Link } from "react-router-dom";
import { useAuth } from "../../../context/AuthContext";
import AddProjectButton from "../../../components/AddProjectButton";
import { projectCreatedDate, projectSlug } from "../../../lib/overview";
import { useProjectsList } from "../../../hooks/useProjectsList";
import "../../../styles/common.css";

/** Guided home: the assessment project list. */
export default function GuidedGlobalHome() {
    const { authenticated } = useAuth();
    const { projects, loading, error } = useProjectsList();

    if (!authenticated) {
        return (
            <Box className="auth-message">
                <Typography variant="h4" fontWeight={700} gutterBottom>
                    AISC
                </Typography>
                <Typography variant="body1" color="text.secondary">
                    Please sign in to get started.
                </Typography>
            </Box>
        );
    }
    if (loading) return <Typography sx={{ textAlign: 'center', mt: 4 }}>Loading...</Typography>;
    if (error) return <Typography color="error" sx={{ textAlign: 'center', mt: 4 }}>Error: {error}</Typography>;

    return (
        <div className="assessment-home">
            <div className="assessment-home-head">
                <h2 className="assessment-home-title">Projects</h2>
                <AddProjectButton label="Create project" />
            </div>
            {projects.length === 0 ? (
                <div className="assessment-empty">No projects yet. Create one to begin an assessment.</div>
            ) : (
                <div className="assessment-projects">
                    {projects.map((project) => {
                        const date = projectCreatedDate(project.created_at);
                        return (
                            <Link key={project.pid} to={`/projects/${project.name}`} className="assessment-project">
                                <span className="brand-mono assessment-project-slug">
                                    {projectSlug(project.name) || project.pid}
                                </span>
                                <h3 className="assessment-project-name">{project.name}</h3>
                                {project.description && (
                                    <p className="assessment-project-desc">{project.description}</p>
                                )}
                                {date && <span className="assessment-project-date">{date}</span>}
                            </Link>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
