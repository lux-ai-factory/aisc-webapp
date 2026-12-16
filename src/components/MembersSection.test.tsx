// @vitest-environment jsdom
//
// The Members section: the project's members list, role explainer, account id, add-member form,
// role edit, remove, and the role gate + API error surfacing.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import MembersSection from './MembersSection';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
    auth: {
        authenticated: true,
        username: 'owner@aisc.local',
        roles: [] as string[],
        token: undefined as string | undefined,
    },
}));

vi.mock('../context/AuthContext', () => ({
    useAuth: () => ({
        ...h.auth,
        login: () => {},
        logout: () => {},
    }),
}));

vi.mock('../context/ProjectContext', () => ({
    useProject: () => ({
        projectUUID: 'p1',
        setProjectUUID: () => {},
        projectName: 'demo',
        setProjectName: () => {},
        fileUploadingPids: new Set<string>(),
        addFileUploadingPid: () => {},
        removeFileUploadingPid: () => {},
    }),
}));

let container: HTMLElement;
let root: Root;
let calls: { url: string; method: string; body: unknown }[];
let members: { subject: string; email: string; role: string }[];
let fail: { method: string; status: number; detail: string } | null;

beforeEach(() => {
    calls = [];
    fail = null;
    members = [
        { subject: 'sub-owner', email: 'owner@aisc.local', role: 'owner' },
        { subject: 'sub-viewer', email: 'viewer@aisc.local', role: 'viewer' },
    ];
    h.auth = { authenticated: true, username: 'owner@aisc.local', roles: [], token: undefined };
    vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string, init?: RequestInit) => {
            const method = init?.method ?? 'GET';
            const body = init?.body ? JSON.parse(String(init.body)) : undefined;
            calls.push({ url, method, body });
            const currentFail = fail;
            if (currentFail && currentFail.method === method) {
                return Promise.resolve({
                    ok: false,
                    status: currentFail.status,
                    json: async () => ({ detail: currentFail.detail }),
                });
            }
            if (method === 'GET') {
                return Promise.resolve({ ok: true, status: 200, json: async () => members });
            }
            if (method === 'POST') {
                const created = { subject: body.subject, email: body.email ?? '', role: body.role };
                members = [...members, created];
                return Promise.resolve({ ok: true, status: 200, json: async () => created });
            }
            if (method === 'PUT') {
                const subject = decodeURIComponent(url.split('/members/')[1]);
                members = members.map((m) => (m.subject === subject ? { ...m, role: body.role } : m));
                return Promise.resolve({ ok: true, status: 200, json: async () => ({ subject, email: '', role: body.role }) });
            }
            if (method === 'DELETE') {
                const subject = decodeURIComponent(url.split('/members/')[1]);
                members = members.filter((m) => m.subject !== subject);
                return Promise.resolve({ ok: true, status: 204, json: async () => ({}) });
            }
            return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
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
        root.render(<MembersSection />);
    });
    await act(async () => {});
}

function typeInto(label: string, value: string) {
    const input = container.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement;
    if (!input) throw new Error(`input not found: ${label}`);
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function changeCombobox(label: string, optionText: string) {
    const combo = Array.from(container.querySelectorAll<HTMLElement>('[role="combobox"]')).find(
        (el) => el.getAttribute('aria-label') === label,
    );
    if (!combo) throw new Error(`combobox not found: ${label}`);
    await act(async () => {
        combo.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });
    const option = Array.from(document.body.querySelectorAll<HTMLElement>('[role="option"]')).find(
        (el) => (el.textContent ?? '').trim() === optionText,
    );
    if (!option) throw new Error(`option not found: ${optionText}`);
    await act(async () => {
        option.click();
    });
    await act(async () => {});
}

describe('MembersSection', () => {
    it('lists the project members, the role explainer and the account id from the token', async () => {
        const payload = btoa(JSON.stringify({ sub: 'sub-owner' })).replace(/=+$/, '');
        h.auth.token = `x.${payload}.y`;
        await render();

        const text = container.textContent ?? '';
        expect(text).toContain('Members');
        expect(text).toContain('A viewer reads the project');
        expect(text).toContain('owner@aisc.local');
        expect(text).toContain('viewer@aisc.local');
        expect(text).toContain('sub-owner');
        expect(text).toContain('sub-viewer');
        expect(text).toContain('Add a member');
        expect(calls[0].url).toContain('/projects/p1/members');
        expect(calls[0].method).toBe('GET');
    });

    it('adds a member with the account id, email and role', async () => {
        await render();

        await act(async () => {
            typeInto('Account id', 'sub-new');
            typeInto('Email (shown in this list)', 'new@aisc.local');
        });
        await changeCombobox('New member role', 'Editor');
        await act(async () => {
            (container.querySelector('.members-add-btn') as HTMLButtonElement).click();
        });
        await act(async () => {});

        const post = calls.find((c) => c.method === 'POST');
        expect(post?.url).toContain('/projects/p1/members');
        expect(post?.body).toEqual({
            subject: 'sub-new',
            email: 'new@aisc.local',
            role: 'editor',
        });
        expect(container.textContent).toContain('new@aisc.local');
    });

    it('changes a member role and removes a member', async () => {
        await render();

        await changeCombobox('Role for viewer@aisc.local', 'Editor');

        const put = calls.find((c) => c.method === 'PUT');
        expect(put?.url).toContain('/projects/p1/members/sub-viewer');
        expect(put?.body).toEqual({ role: 'editor' });

        const remove = Array.from(container.querySelectorAll('button')).find(
            (b) => (b.textContent ?? '').trim() === 'Remove' && !b.hasAttribute('disabled'),
        ) as HTMLButtonElement;
        expect(remove).toBeTruthy();
        await act(async () => {
            remove.click();
        });
        await act(async () => {});

        expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
    });

    it('surfaces the API error when adding a member is refused', async () => {
        fail = { method: 'POST', status: 403, detail: 'this takes owner on this project' };
        await render();

        await act(async () => {
            typeInto('Account id', 'sub-new');
        });
        await act(async () => {
            (container.querySelector('.members-add-btn') as HTMLButtonElement).click();
        });
        await act(async () => {});

        const alert = container.querySelector('[role="alert"]');
        expect(alert?.textContent).toContain('this takes owner on this project');
    });

    it('is read-only when the caller is a known non-owner', async () => {
        h.auth.username = 'viewer@aisc.local';
        await render();

        expect(container.textContent).toContain('Only an owner can add, change or remove members.');
        expect(container.querySelector('.members-add-card')).toBeNull();
        const removeButtons = Array.from(container.querySelectorAll('button')).filter(
            (b) => (b.textContent ?? '').trim() === 'Remove',
        );
        expect(removeButtons.length).toBeGreaterThan(0);
        expect(removeButtons.every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    });

    it('keeps the last owner protected and visible', async () => {
        members = [{ subject: 'sub-owner', email: 'owner@aisc.local', role: 'owner' }];
        h.auth.roles = ['admin'];
        h.auth.username = 'someone-else';
        await render();

        const remove = Array.from(container.querySelectorAll('button')).find(
            (b) => (b.textContent ?? '').trim() === 'Remove',
        ) as HTMLButtonElement;
        expect(remove.disabled).toBe(true);
        expect(remove.getAttribute('title')).toContain('at least one owner');
        expect(container.textContent).toContain('Add a member');
    });
});
