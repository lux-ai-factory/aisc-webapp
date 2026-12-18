import React, { useEffect } from "react";
import { Navigate, useParams } from "react-router-dom";
import { useProject } from "../../context/ProjectContext";
import { useAuth } from "../../context/AuthContext";
import { API_VERSION_PREFIX } from "../../config";

const API_URL = import.meta.env.VITE_API_URL + API_VERSION_PREFIX;

type ProjectContextWrapperProps = {
    children: React.ReactNode;
};

/** Resolve `:project_name` to the project pid for every project-scoped route. */
const ProjectContextWrapper: React.FC<ProjectContextWrapperProps> = ({ children }) => {
    const { setProjectUUID, setProjectName } = useProject();
    const { project_name } = useParams();
    const { authenticated } = useAuth();

    useEffect(() => {
        if (!authenticated) return;
        if (!project_name) return;

        fetch(`${API_URL}/projects/by-name/${project_name}`).then((res) => {
            if (!res.ok) throw new Error("Network response was not ok");
            return res.json();
        })
            .then((data) => {
                setProjectName(data.name);
                setProjectUUID(data.pid);
            });
    }, [authenticated, project_name, setProjectName, setProjectUUID]);

    if (!authenticated) return <Navigate to="/" replace />;

    return <>{children}</>;
};

export default ProjectContextWrapper;
