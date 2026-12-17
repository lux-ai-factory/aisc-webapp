import type { Measurement, MetricVisualization } from '../../models/models';
import { buildDistinctSeriesKeys, getGroupLabel, labelFromSeriesKey } from '../plugin/ChartUtils';

export const EVAL_DIM_KEY = '__eval';

export interface PlotPanel {
    key: string;
    label?: string;
    rows: Measurement[];
}

export function selectMeasurements(
    data: Measurement[], metrics: string[], filters: NonNullable<MetricVisualization['filter_dimensions']>,
): Measurement[] {
    const names = new Set(metrics);
    const rules = Object.entries(filters).filter(([, values]) => values.length)
        .map(([key, values]) => [key, new Set(values.map(String))] as const);
    if (!names.size && !rules.length) return data;
    return data.filter((row) => (!names.size || names.has(row.name)) && rules.every(([key, values]) => {
        const value = row.dimensions?.[key];
        return value != null && values.has(String(value));
    }));
}

export class MeasurementPlot {
    readonly rows: Measurement[];
    readonly panels: PlotPanel[];
    readonly groupBy: string[];

    constructor(data: Measurement[], readonly visualization: MetricVisualization,
        options: { groupByEvaluation?: boolean } = {}) {
        this.groupBy = [...(visualization.group_by_dimensions ?? [])];
        if (options.groupByEvaluation && !this.groupBy.includes(EVAL_DIM_KEY)) this.groupBy.push(EVAL_DIM_KEY);
        this.rows = selectMeasurements(data, visualization.metrics, visualization.filter_dimensions ?? {});

        const facet = visualization.facet_by_dimension?.[0];
        const byValue = new Map<string, Measurement[]>();
        if (facet) {
            for (const row of this.rows) {
                const value = row.dimensions?.[facet];
                if (value == null) continue;
                const key = String(value);
                const bucket = byValue.get(key);
                if (bucket) bucket.push(row);
                else byValue.set(key, [row]);
            }
        }
        if (byValue.size) {
            this.panels = Array.from(byValue.keys()).sort().map(key => ({
                key, label: `${facet}: ${key}`, rows: byValue.get(key)!,
            }));
        } else {
            this.panels = this.rows.length ? [{ key: '', rows: this.rows }] : [];
        }
    }

    seriesLabels(rows: Measurement[] = this.rows): string[] {
        const { chart_type, metric_label_dimension } = this.visualization;
        const labels = chart_type === 'bars' || chart_type === 'radar'
            ? rows.map(row => getGroupLabel(row, this.groupBy))
            : buildDistinctSeriesKeys(rows, this.groupBy, metric_label_dimension ?? undefined).map(labelFromSeriesKey);
        return Array.from(new Set(labels)).sort();
    }
}
