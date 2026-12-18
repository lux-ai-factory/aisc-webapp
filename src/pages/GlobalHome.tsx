import { Box, Card, CardActionArea, CardContent, Typography } from "@mui/material";
import Grid from "@mui/material/Grid2";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useProjectsList } from "../hooks/useProjectsList";
import "../styles/common.css";
import "./GlobalHome.css";

/** Classic home page: standard project cards (interfaces may override the `home` route). */
const ProjectsList = () => {
    const navigate = useNavigate();
    const { projects, loading, error } = useProjectsList();

    if (loading) return <Typography sx={{ textAlign: 'center', mt: 4 }}>Loading...</Typography>;
    if (error) return <Typography color="error" sx={{ textAlign: 'center', mt: 4 }}>Error: {error}</Typography>;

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
