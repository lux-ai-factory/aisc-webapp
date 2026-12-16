// @vitest-environment jsdom
//
// The Delete project section: typed confirmation, DELETE /projects/{pid}, navigation to the
// projects list, and API error surfacing.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import DeleteProjectSection from './DeleteProjectSection';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
    cleared: [] as string[],
}));

vi.mock('../context/ProjectContext', () => ({
    useProject: () => ({
        projectUUID: 'p1',
        projectName: 'demo',
        setProjectUUID: (pid: string | null) => h.cleared.push(`pid:${pid}`),
        setProjectName: (name: string | null) => h.cleared.push(`name:${name}`),
        fileUploadingPids: new Set<string>(),
        addFileUploadingPid: () => {},
        removeFileUploadingPid: () => {},
    }),
}));

let container: HTMLElement;
let root: Root;
let calls: { url: string; method: string }[];
let deleteResult: { ok: boolean; status: number; detail?: string };

beforeEach(() => {
    h.cleared = [];
    calls = [];
    deleteResult = { ok: true, status: 204 };
    vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string, init?: RequestInit) => {
            calls.push({ url, method: init?.method ?? 'GET' });
            if (!deleteResult.ok) {
                return Promise.resolve({
                    ok: false,
                    status: deleteResult.status,
                    json: async () => ({ detail: deleteResult.detail }),
                });
            }
            return Promise.resolve({ ok: true, status: 204, json: async () => ({}) });
        }),
    );
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
});

async function render() {
    await act(async () => {
        root.render(
            <MemoryRouter initialEntries={['/projects/demo/settings']}>
                <Routes>
                    <Route path="/" element={<div data-testid="projects-list">Projects list</div>} />
                    <Route path="/projects/demo/settings" element={<DeleteProjectSection />} />
                </Routes>
            </MemoryRouter>,
        );
    });
}

function confirmButton() {
    return document.querySelector('.delete-project-confirm') as HTMLButtonElement;
}

async function openDialog() {
    await act(async () => {
        (container.querySelector('.delete-project-open') as HTMLButtonElement).click();
    });
    await act(async () => {});
}

async function typeConfirm(value: string) {
    const input = document.querySelector('input[aria-label="Confirm project name"]') as HTMLInputElement;
    if (!input) throw new Error('confirm input not found');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
    await act(async () => {
        setter?.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
    });
}

describe('DeleteProjectSection', () => {
    it('renders the danger-zone warning and the delete button', async () => {
        await render();
        expect(container.querySelector('#delete-project')).toBeTruthy();
        expect(container.textContent).toContain('Delete project');
        expect(container.textContent).toContain('Only an owner can delete a project.');
    });

    it('requires the project name typed before deleting, then navigates to the projects list', async () => {
        await render();
        await openDialog();
        expect(confirmButton().disabled).toBe(true);

        await typeConfirm('wrong');
        expect(confirmButton().disabled).toBe(true);

        await typeConfirm('demo');
        expect(confirmButton().disabled).toBe(false);

        await act(async () => confirmButton().click());
        await act(async () => {});

        const del = calls.find((c) => c.method === 'DELETE');
        expect(del?.url).toMatch(/\/projects\/p1$/);
        expect(h.cleared).toContain('pid:null');
        expect(h.cleared).toContain('name:null');
        expect(document.querySelector('[data-testid="projects-list"]')).toBeTruthy();
    });

    it('surfaces an API error and stays on the project', async () => {
        deleteResult = { ok: false, status: 403, detail: 'this takes owner on this project' };
        await render();
        await openDialog();
        await typeConfirm('demo');
        await act(async () => confirmButton().click());
        await act(async () => {});

        const alert = document.querySelector('[role="alert"]');
        expect(alert?.textContent).toContain('this takes owner on this project');
        expect(document.querySelector('[data-testid="projects-list"]')).toBeNull();
        expect(h.cleared).toEqual([]);
    });
});
