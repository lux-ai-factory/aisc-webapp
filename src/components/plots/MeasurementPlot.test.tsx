// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Measurement, MetricVisualization } from '../../models/models';
import { EVAL_DIM_KEY, MeasurementPlot } from './MeasurementPlot';
import { MeasurementPlotView } from './MeasurementPlotView';

const { draw } = vi.hoisted(() => ({ draw: vi.fn<(props: { data: Measurement[] }) => null>(() => null) }));
vi.mock('../plugin/MeasurementsLineChart', () => ({ default: draw }));
vi.mock('../plugin/MeasurementsBarsChart', () => ({ default: draw }));
vi.mock('../plugin/MeasurementsDataGrid', () => ({ default: draw }));
vi.mock('../plugin/MeasurementsScatterChart', () => ({ default: draw }));
vi.mock('../plugin/MeasurementsPieChart', () => ({ default: draw }));
vi.mock('../plugin/MeasurementsRadarChart', () => ({ default: draw }));
vi.mock('../plugin/MeasurementsKDEChart', () => ({ default: draw }));

function row(name: string, dimensions: Measurement['dimensions'], time: string): Measurement {
    return { name, dimensions, time, created_at: time, score: 1 };
}
const rows = [
    row('a', { fold: 2, eligible: true, model: 'X' }, 't1'),
    row('a', { fold: 1, eligible: true, model: 'X' }, 't1'),
    row('b', { fold: '1', eligible: true, model: 'Y' }, 't2'),
    row('a', { fold: 2, eligible: true, model: 'X' }, 't2'),
    row('a', { fold: 3, eligible: false }, 't1'),
    row('a', { eligible: true }, 't1'),
    row('unused', { fold: 1, eligible: true }, 't0'),
];
const viz: MetricVisualization = {
    chart_type: 'line', metrics: ['a', 'b'], facet_by_dimension: ['fold'],
    metric_label_dimension: 'model', filter_dimensions: { eligible: ['true'] },
};

describe('measurement plots', () => {
    it.each(['line', 'bars', 'scatter', 'kde', 'radar', 'pie', 'table'])(
        'passes the same ordered facet rows to each %s panel', chart_type => {
            draw.mockClear();
            const plot = new MeasurementPlot(rows, { ...viz, chart_type });
            renderToStaticMarkup(<MeasurementPlotView plot={plot} />);
            expect(plot.panels.map(p => p.label)).toEqual(['fold: 1', 'fold: 2']);
            expect(draw).toHaveBeenCalledTimes(2);
            expect(draw.mock.calls.map(([props]) => props.data))
                .toEqual([[rows[1], rows[2]], [rows[0], rows[3]]]);
        },
    );

    it('uses one panel when a facet is absent and none when the selection is empty', () => {
        expect(new MeasurementPlot(rows, { ...viz, facet_by_dimension: ['missing'] }).panels)
            .toEqual([{ key: '', rows: rows.filter(r => r.name !== 'unused' && r.dimensions?.eligible) }]);
        expect(new MeasurementPlot(rows, { ...viz, metrics: ['missing'] }).panels).toEqual([]);
    });

    it('groups evaluations only when requested and keeps the supplied specification intact', () => {
        const spec = { ...viz, group_by_dimensions: ['model'] };
        expect(new MeasurementPlot(rows, spec).groupBy).toEqual(['model']);
        expect(new MeasurementPlot(rows, spec, { groupByEvaluation: true }).groupBy).toEqual(['model', EVAL_DIM_KEY]);
        expect(spec.group_by_dimensions).toEqual(['model']);
    });
});
