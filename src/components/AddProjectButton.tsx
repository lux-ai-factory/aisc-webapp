/**
 * Create-project affordance for the assessment shell, where the standard `TopBar` (and its Add-project
 * button) is not shown. Opens the same Add-project wizard and reuses the one creation path.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useProject } from '../context/ProjectContext';
import AddProjectWizard from './addProjectWizard';
import { createProjectFromWizard } from '../lib/createProject';

export default function AddProjectButton({ label = 'Create project' }: { label?: string }) {
    const [open, setOpen] = useState(false);
    const { setProjectUUID, setProjectName, addFileUploadingPid, removeFileUploadingPid } = useProject();
    const navigate = useNavigate();

    const onFinish = async (data: unknown) => {
        await createProjectFromWizard(data as never, {
            setProjectUUID,
            setProjectName,
            addFileUploadingPid,
            removeFileUploadingPid,
            navigate,
        });
    };

    return (
        <>
            <button type="button" className="assessment-newbtn" onClick={() => setOpen(true)}>
                {label}
            </button>
            <AddProjectWizard open={open} onClose={() => setOpen(false)} onFinish={onFinish} />
        </>
    );
}
