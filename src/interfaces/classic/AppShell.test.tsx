// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

import AppShell from './AppShell';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// The chrome's own bar/sidebar are not under test; stub them to markers.
vi.mock('../../components/TopBar', () => ({ default: () => <div data-testid="topbar" /> }));
vi.mock('../../components/LeftBar', () => ({ default: () => <div data-testid="leftbar" /> }));

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    // jsdom has no matchMedia; MUI useMediaQuery needs it.
    window.matchMedia =
        window.matchMedia ||
        ((query: string) =>
            ({
                matches: false,
                media: query,
                onchange: null,
                addListener: () => {},
                removeListener: () => {},
                addEventListener: () => {},
                removeEventListener: () => {},
                dispatchEvent: () => false,
            }) as unknown as MediaQueryList);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
});

async function render(path: string) {
    await act(async () => {
        root.render(
            <MemoryRouter initialEntries={[path]}>
                <AppShell>
                    <div data-testid="page">page-content</div>
                </AppShell>
            </MemoryRouter>,
        );
    });
    await act(async () => {});
}

describe('AppShell', () => {
    it('renders TopBar + LeftBar and the page inside, off the root', async () => {
        await render('/projects/demo/overview');
        expect(document.querySelector('[data-testid="topbar"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="leftbar"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="page"]')?.textContent).toBe('page-content');
        // no assessment chrome
        expect(document.querySelector('.assessment-shell')).toBeNull();
    });

    it('hides the sidebar on the root page', async () => {
        await render('/');
        expect(document.querySelector('[data-testid="topbar"]')).toBeTruthy();
        expect(document.querySelector('[data-testid="leftbar"]')).toBeNull();
    });
});
