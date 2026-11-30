// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import ChartBuilderDialog from './ChartBuilderDialog';
import type { ChartFields } from '../../lib/dashboardCharts';

// Mirror the picker's chart mocks so the live preview stays cheap in jsdom.
vi.mock('../plugin/MeasurementsDataGrid', () => ({ default: () => null }));
vi.mock('../plugin/MeasurementsLineChart', () => ({ default: () => null }));
vi.mock('../plugin/MeasurementsScatterChart', () => ({ default: () => null }));
vi.mock('../plugin/MeasurementsRadarChart', () => ({ default: () => null }));
vi.mock('../plugin/MeasurementsKDEChart', () => ({ default: () => null }));
vi.mock('../plugin/MeasurementsPieChart', () => ({ default: () => null }));
vi.mock('../plugin/MeasurementsBarsChart', () => ({ default: () => null }));

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

type Row = { name: string; score: number; time: string; created_at: string; dimensions: Record<string, string> };

/** Scores all equal 0.5; the auto domain for that is [-0.5, 1.5] (10% of max(1, range)). */
function rows(values: string[]): Row[] {
    return values.map((fold) => ({ name: 'acc', score: 0.5, time: 't', created_at: 't', dimensions: { fold } }));
}

let suppliedRows: Row[] = [];
let submissions: ChartFields[] = [];

function DialogHarness() {
    return (
        <ChartBuilderDialog
            open
            plugins={[{ name: 'Tool', displayName: 'Tool' }]}
            evals={[{
                pid: 'e1', status: 'Done', name: 'Run', created_at: '2026-10-01',
                evaluation_plugins: [{ pid: 'ep1', name: 'Tool', display_name: 'Tool' }],
            }]}
            dataFor={() => suppliedRows}
            requestData={() => {}}
            visualizationsFor={() => []}
            initial={null}
            onClose={() => {}}
            onSubmit={(fields) => submissions.push(fields)}
        />
    );
}

let container: HTMLElement;
let root: Root;

async function render() {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => { root.render(<DialogHarness />); });
    await act(async () => {});
}

async function pickOption(label: string, value: string) {
    const combo = Array.from(document.body.querySelectorAll<HTMLElement>('[role="combobox"]')).find((c) =>
        (c.closest('.MuiFormControl-root')?.querySelector('label')?.textContent ?? '') === label,
    );
    await act(async () => {
        combo!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        combo!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    const option = Array.from(document.body.querySelectorAll('.MuiMenuItem-root')).find(
        (m) => (m.textContent ?? '').trim() === value,
    );
    await act(async () => { (option as HTMLElement).click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
}

/** Pick the Chart type select option, e.g. "Line" or "Bars". */
function pickChartType(value: string) {
    return pickOption('Chart type', value);
}

/** Choose a facet dimension via its own labeled select. */
async function pickFacetDimension(name: string) {
    const combo = Array.from(document.body.querySelectorAll<HTMLElement>('[role="combobox"]')).find((c) =>
        (c.closest('.MuiFormControl-root')?.querySelector('label')?.textContent ?? '').includes('Facet (iterate) by dim'),
    );
    await act(async () => {
        combo!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        combo!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    const option = Array.from(document.body.querySelectorAll('.MuiMenuItem-root')).find(
        (m) => (m.textContent ?? '').trim() === name,
    );
    await act(async () => { (option as HTMLElement).click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
}

function boundsInputs(label: string): HTMLInputElement[] {
    return Array.from(document.querySelectorAll<HTMLInputElement>('input'))
        .filter((input) => input.labels?.[0]?.textContent === label);
}

async function setInput(input: HTMLInputElement, value: string) {
    await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
    });
}

async function submit() {
    const add = Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent === 'Add chart')!;
    await act(async () => { add.click(); });
}

beforeEach(() => {
    document.body.innerHTML = '';
    suppliedRows = [];
    submissions = [];
});

afterEach(async () => {
    await act(async () => { root.unmount(); });
    container.remove();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
});

describe('ChartBuilderDialog y-axis bounds', () => {
    it('only offers y bounds for line/bars, prefilled with the computed domain', async () => {
        suppliedRows = rows(['a']);
        await render();
        expect(boundsInputs('Y min (auto)')).toHaveLength(0);

        await pickChartType('Line');
        expect(boundsInputs('Y min (auto)')).toHaveLength(1);
        expect(boundsInputs('Y min (auto)')[0].value).toBe('-0.5');
        expect(boundsInputs('Y max (auto)')[0].value).toBe('1.5');

        await pickChartType('Radar');
        expect(boundsInputs('Y min (auto)')).toHaveLength(0);
    });

    it('submits parsed numbers when edited, and nothing when left empty', async () => {
        suppliedRows = rows(['a']);
        await render();
        await pickChartType('Line');

        // untouched → auto (no pinned bounds persisted)
        await submit();
        expect(submissions[0].yMin).toBeUndefined();
        expect(submissions[0].yMax).toBeUndefined();

        // edited → pinned values parsed through
        const min = boundsInputs('Y min (auto)')[0];
        await setInput(min, '0');
        await submit();
        expect(submissions[1].yMin).toBe(0);
        expect(submissions[1].yMax).toBeUndefined();
    });

    it('collects per-facet bounds keyed by facet value', async () => {
        suppliedRows = rows(['a', 'b']);
        await render();
        await pickChartType('Bars');
        await pickFacetDimension('fold');
        const mins = boundsInputs('Y min (auto)');
        expect(mins).toHaveLength(2);
        const maxes = boundsInputs('Y max (auto)');
        expect(maxes).toHaveLength(2);

        await setInput(mins[0], '0');
        await setInput(maxes[1], '1.25');
        await submit();
        expect(submissions[0].facetYMin).toEqual({ a: 0 });
        expect(submissions[0].facetYMax).toEqual({ b: 1.25 });
    });
});
