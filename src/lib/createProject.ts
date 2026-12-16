/**
 * Create a project from the Add-project wizard payload: create the project, create its component
 * rows, schedule the file uploads in the background, then select and open it.
 *
 * Shared by the standard `TopBar` (app shell) and the assessment-shell "Create project" button, so
 * there is one creation path.
 */
import toast from 'react-hot-toast';
import { API_VERSION_PREFIX } from '../config';

const API_URL = import.meta.env.VITE_API_URL + API_VERSION_PREFIX;

export type WizardComponent = { name: string; type: string; file?: File | null; pid?: string };
export type WizardData = { name: string; components?: WizardComponent[] };

export type CreateProjectDeps = {
    setProjectUUID: (pid: string | null) => void;
    setProjectName: (name: string | null) => void;
    addFileUploadingPid: (pid: string) => void;
    removeFileUploadingPid: (pid: string) => void;
    navigate: (path: string) => void;
};

export async function createProjectFromWizard(
    wizardData: WizardData,
    deps: CreateProjectDeps,
): Promise<{ pid: string; name: string } | null> {
    const { name, components } = wizardData;

    // 1. Create project
    const res = await fetch(`${API_URL}/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
    });
    if (!res.ok) return null;
    const newProject = await res.json();
    if (!newProject) return null;

    const uploads: Promise<unknown>[] = [];

    // 2. Create component rows (dataset/model) and schedule background file uploads
    for (const c of components ?? []) {
        if (!c.name || c.name.trim().length < 1) continue;
        const created = await fetch(`${API_URL}/projects/${newProject.pid}/components`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: c.name, component_type: c.type }),
        }).then((r) => r.json());

        c.pid = created.pid;

        if (c.file) {
            deps.addFileUploadingPid(c.pid!);
            const formData = new FormData();
            formData.append('file', c.file);
            uploads.push(
                fetch(`${API_URL}/components/${c.pid}/data`, { method: 'PUT', body: formData })
                    .then(() => {
                        toast.success(`Component \`${c.name}\` uploaded`, { position: 'bottom-right' });
                    })
                    .finally(() => deps.removeFileUploadingPid(c.pid!)),
            );
        }
    }

    deps.setProjectUUID(newProject.pid);
    deps.setProjectName(newProject.name);

    // 3. Navigate
    deps.navigate(`/projects/${newProject.name}/plugins`);

    // 4. Upload files in background
    await Promise.allSettled(uploads);

    return newProject;
}
