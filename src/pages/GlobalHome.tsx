import { Box, Card, CardActionArea, CardContent, Typography } from "@mui/material";
import Grid from "@mui/material/Grid2";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { API_VERSION_PREFIX } from "../config";
import { useAuth } from "../context/AuthContext";
import { useUiMode } from "../context/UiModeContext";
import AddProjectButton from "../components/AddProjectButton";
import { projectCreatedDate, projectSlug } from "../lib/overview";
import "../styles/common.css";
import "./GlobalHome.css";



const API_URL = import.meta.env.VITE_API_URL + API_VERSION_PREFIX;

interface Project {
    pid: string;
    name: string;
    description?: string;
    created_at?: string;
}

const ProjectsList = () => {
    const [projects, setProjects] = useState<Project[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const navigate = useNavigate();
    const { assessmentShell } = useUiMode();

    useEffect(() => {
        fetch(`${API_URL}/projects`)
            .then((res) => {
                if (!res.ok) throw new Error("Network response was not ok");
                return res.json();
            })
            .then((data) => {
                setProjects(data);
                setLoading(false);
            })
            .catch((err) => {
                setError(err.message);
                setLoading(false);
            });
    }, []);

    if (loading) return <Typography sx={{ textAlign: 'center', mt: 4 }}>Loading...</Typography>;
    if (error) return <Typography color="error" sx={{ textAlign: 'center', mt: 4 }}>Error: {error}</Typography>;

    if (assessmentShell) {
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

    return (
        <Box sx={{ width: 1, maxWidth: 900, mx: 'auto', px: 2 }}>
            <Typography variant="h3" sx={{ fontWeight: 700, mb: 5 }}>
                Projects
            </Typography>
            <Grid container spacing={3}>
                {projects.map((project) => (
                    <Grid key={project.pid} size={{ xs: 12, sm: 6, md: 4 }}>
                        <Card
                            variant="outlined"
                            onClick={() => navigate(`/projects/${project.name}`)}
                            className="brand-project"
                            sx={{ height: '100%' }}
                        >
                            <CardActionArea sx={{ height: '100%' }}>
                                <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1, minHeight: 140 }}>
                                    <span className="brand-mono brand-project-slug">project</span>
                                    <Typography variant="h5" className="brand-project-name" fontWeight={600}>
                                        {project.name}
                                    </Typography>
                                </CardContent>
                            </CardActionArea>
                        </Card>
                    </Grid>
                ))}
            </Grid>
            {projects.length === 0 && (
                <Typography variant="body1" color="text.secondary" sx={{ textAlign: 'center', mt: 4 }}>
                    No projects yet.
                </Typography>
            )}
        </Box>
    );
};


/**
 * Home page component
 * Main dashboard page of the AISC application
 * Displays the dashboard title and a summary table of metrics
 *
 * @returns {JSX.Element} The home page with dashboard title and summary table
 */
const GlobalHome = () => {
    const { authenticated } = useAuth();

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

    return <ProjectsList />;
};

export default GlobalHome;
