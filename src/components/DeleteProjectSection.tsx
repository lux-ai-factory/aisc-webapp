/**
 * DeleteProjectSection — the project danger zone.
 *
 * Deletion is permanent and owner-only (the backend enforces owner_or_403; the
 * dialog requires typing the project name before it calls `DELETE /projects/{pid}`).
 * On success the project context is cleared and the user returns to the projects
 * list; any API error is shown in the dialog.
 */
import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { deleteProject } from '../api/api';
import { useProject } from '../context/ProjectContext';
import AppDialog from './AppDialog';

export default function DeleteProjectSection() {
    const { projectUUID: pid, projectName, setProjectUUID, setProjectName } = useProject();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [typed, setTyped] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    if (!pid || !projectName) return null;

    const matches = typed.trim() === projectName.trim();

    const openDialog = () => {
        setTyped('');
        setError(null);
        setOpen(true);
    };

    const closeDialog = () => {
        if (busy) return;
        setOpen(false);
        setError(null);
    };

    const confirm = async () => {
        if (!matches || busy) return;
        setBusy(true);
        setError(null);
        try {
            await deleteProject(pid);
            toast.success('Project deleted', { position: 'bottom-right' });
            setProjectUUID(null);
            setProjectName(null);
            setOpen(false);
            navigate('/');
        } catch (e) {
            const message = e instanceof Error ? e.message : 'Could not delete project';
            setError(message);
            toast.error(message, { position: 'bottom-right' });
        } finally {
            setBusy(false);
        }
    };

    return (
        <Box className="delete-project-section" id="delete-project" sx={{ mt: 4 }}>
            <Typography component="h3" variant="h5" className="delete-project-title" gutterBottom>
                Delete project
            </Typography>
            <p className="delete-project-note">
                Deleting <strong>{projectName}</strong> permanently removes the project and everything
                that belongs to it — its components and connections, plugins and configurations,
                qualifications and AI-card versions, control objectives, checklists, runs, reports and
                members. Only an owner can delete a project.
            </p>
            <Button
                variant="outlined"
                color="error"
                className="delete-project-open"
                onClick={openDialog}
            >
                Delete project
            </Button>

            <AppDialog
                open={open}
                onClose={closeDialog}
                maxWidth="sm"
                fullWidth
                title="Delete project"
                actions={
                    <>
                        <Button onClick={closeDialog} disabled={busy}>
                            Cancel
                        </Button>
                        <Button
                            variant="contained"
                            color="error"
                            className="delete-project-confirm"
                            disabled={!matches || busy}
                            onClick={() => void confirm()}
                        >
                            {busy ? 'Deleting…' : 'Delete project'}
                        </Button>
                    </>
                }
            >
                <p className="delete-project-dialog-note">
                    This permanently deletes <strong>{projectName}</strong> and its project-owned
                    data. This cannot be undone.
                </p>
                <TextField
                    fullWidth
                    autoFocus
                    size="small"
                    label={`Type "${projectName}" to confirm`}
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    disabled={busy}
                    slotProps={{ htmlInput: { 'aria-label': 'Confirm project name' } }}
                />
                {error && (
                    <Typography color="error" role="alert" className="delete-project-error">
                        {error}
                    </Typography>
                )}
            </AppDialog>
        </Box>
    );
}
