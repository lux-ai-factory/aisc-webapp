// @vitest-environment jsdom
import { it, expect, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import { DataShapeFeaturesEditor, FeatureDraft } from './AISystemSettings';

let container: HTMLElement;
let root: Root;
let latest: { features: { name: string; semantic_type?: string; samples?: unknown[] }[] } = { features: [] };

beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
});

async function render(features: FeatureDraft[]) {
    await act(async () => {
        root.render(
            <DataShapeFeaturesEditor value={{ features }} onChange={(v) => { latest = v as typeof latest; }} />,
        );
    });
}

it('shows example values per feature and keeps them when the type changes', async () => {
    await render([
        { name: 'age', dtype: 'int64', semantic_type: 'numeric', role: 'feature', samples: [34, 41, 29] },
        { name: 'city', dtype: 'object', semantic_type: 'text', role: 'feature' },
    ]);

    const text = document.body.textContent ?? '';
    // The sampled feature shows its examples; the unsampled one still renders.
    expect(text).toContain('Examples:');
    expect(text).toContain('34, 41, 29');
    expect(text).toContain('city');

    // Change the first feature's Type; the samples are preserved on the edit.
    const combos = Array.from(document.body.querySelectorAll<HTMLElement>('[role="combobox"]'));
    await act(async () => {
        combos[0].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });
    await act(async () => {});
    const option = Array.from(document.body.querySelectorAll<HTMLElement>('[role="option"]'))
        .find((o) => (o.textContent ?? '').trim() === 'categorical');
    await act(async () => { option!.click(); });
    await act(async () => {});

    expect(latest.features[0].semantic_type).toBe('categorical');
    expect(latest.features[0].samples).toEqual([34, 41, 29]);
});
