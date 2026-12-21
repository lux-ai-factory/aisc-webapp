// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import AppCard from './AppCard';

it('supports keyboard activation without intercepting child controls', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    const clicked = vi.fn();
    await act(async () => root.render(<AppCard onClick={clicked}><button>Child</button></AppCard>));
    const card = host.querySelector('[role="button"]')!;
    expect(card.getAttribute('tabindex')).toBe('0');
    for (const key of ['Enter', ' ']) card.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    host.querySelector('button')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(clicked).toHaveBeenCalledTimes(2);
    await act(async () => root.unmount());
});

it('renders the standard header (icon, title, actions) and footer chips', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    await act(async () => root.render(
        <AppCard
            icon={<span data-testid="icon" />}
            title="Card title"
            actions={<span data-testid="action" />}
            footer={<span data-testid="chip">v1</span>}
        />,
    ));
    const text = host.textContent ?? '';
    expect(text).toContain('Card title');
    expect(text).toContain('v1');
    expect(host.querySelector('[data-testid="icon"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="action"]')).toBeTruthy();
    await act(async () => root.unmount());
});

it('favours a fully-custom header over the standard one', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    await act(async () => root.render(
        <AppCard title="standard" header={<span data-testid="custom">custom header</span>} />,
    ));
    expect(host.textContent).toContain('custom header');
    expect(host.textContent).not.toContain('standard');
    await act(async () => root.unmount());
});

it('truncates the title by default and wraps fully when told to', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    await act(async () => root.render(<AppCard title="A long objective text" />));
    expect(host.querySelector('.app-card-title')).toBeTruthy();
    expect(host.querySelector('.app-card-title--wrap')).toBeFalsy();
    await act(async () => root.unmount());

    const host2 = document.createElement('div');
    const root2 = createRoot(host2);
    await act(async () => root2.render(<AppCard title="A long objective text" truncateTitle={false} />));
    expect(host2.querySelector('.app-card-title--wrap')).toBeTruthy();
    await act(async () => root2.unmount());
});

it('does not open the card when clicking an action, even a disabled one', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    const clicked = vi.fn();
    await act(async () => root.render(
        <AppCard
            onClick={clicked}
            title="Card title"
            actions={<button type="button" disabled>Disabled action</button>}
        />,
    ));
    const button = host.querySelector('button') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    // a disabled button fires no own handler, but the click still bubbles;
    // the actions container must isolate it so the card does not open
    await act(async () => {
        button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    expect(clicked).not.toHaveBeenCalled();
    await act(async () => root.unmount());
});
