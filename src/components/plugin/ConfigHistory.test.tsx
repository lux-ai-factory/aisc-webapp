// @vitest-environment jsdom
// Config History shows the plugin's current configuration selected, by the name its author gave it,
// and marks it "(Current)" in the menu (picking another entry restores it).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ConfigHistory from './ConfigHistory';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const HISTORY = [
    { id: 2, name: '', config: {}, created_at: '2026-10-28T16:03:01Z', last_used_at: null },
    { id: 3, name: 'format check', config: {}, created_at: '2026-11-02T15:06:36Z', last_used_at: '2026-11-05T10:00:00Z' },
];

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/configs')) {
            return { ok: true, json: async () => HISTORY } as Response;
        }
        throw new Error(`Unexpected fetch: ${url}`);
    }));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
});

async function render(currentId: number | null) {
    await act(async () => {
        root.render(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <ConfigHistory pluginPID="plg-1" plugin_config_id={currentId} onRestore={() => {}} />
            </QueryClientProvider>,
        );
    });
    for (let i = 0; i < 40 && !/format check/.test(container.textContent ?? ''); i++) {
        await act(async () => { await new Promise(r => setTimeout(r, 10)); });
    }
}

describe('ConfigHistory', () => {
    it('shows the current configuration by name in the closed select', async () => {
        await render(3);
        expect(container.textContent).toContain('format check');
    });

    it('marks the current configuration (Current) in the menu', async () => {
        await render(3);
        const combo = container.querySelector('[role="combobox"]') as HTMLElement;
        await act(async () => {
            // MUI opens a select on mousedown, not click
            combo.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        });
        const option = Array.from(document.querySelectorAll('[role="option"]')).find((li) =>
            (li.textContent ?? '').includes('format check'),
        ) as HTMLElement;
        expect(option).toBeTruthy();
        expect(option.textContent).toContain('(Current)');
    });
});
