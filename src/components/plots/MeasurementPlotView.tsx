import { useMemo } from 'react';
import { Alert, Box, Typography } from '@mui/material';
import type { Measurement, MetricVisualization } from '../../models/models';
import MeasurementsDataGrid from '../plugin/MeasurementsDataGrid';
import MeasurementsLineChart from '../plugin/MeasurementsLineChart';
import MeasurementsScatterChart from '../plugin/MeasurementsScatterChart';
import MeasurementsRadarChart from '../plugin/MeasurementsRadarChart';
import MeasurementsKDEChart from '../plugin/MeasurementsKDEChart';
import MeasurementsBarsChart from '../plugin/MeasurementsBarsChart';
import MeasurementsPieChart from '../plugin/MeasurementsPieChart';
import { MeasurementPlot, type PlotPanel } from './MeasurementPlot';

const charts = {
    line: MeasurementsLineChart, scatter: MeasurementsScatterChart, radar: MeasurementsRadarChart,
    kde: MeasurementsKDEChart, bars: MeasurementsBarsChart, pie: MeasurementsPieChart,
};

export function isGraphicalChart(type: string): type is keyof typeof charts {
    return Object.prototype.hasOwnProperty.call(charts, type);
}

interface DisplayOptions {
    labelOverrides?: Record<string, string>;
    seriesOrder?: string[];
    height?: number;
    compact?: boolean;
    yMin?: number;
    yMax?: number;
}

export function MeasurementPlotPanel({ plot, panel, ...display }: DisplayOptions & {
    plot: MeasurementPlot; panel: PlotPanel;
}) {
    if (!panel.rows.length) return <Alert severity="warning">No matching measurements for the selected metrics or filters.</Alert>;
    const viz = plot.visualization;
    if (!isGraphicalChart(viz.chart_type)) return <MeasurementsDataGrid data={panel.rows} />;
    const Chart = charts[viz.chart_type];
    return <Chart data={panel.rows} metricLabelDimension={viz.metric_label_dimension ?? undefined}
        groupByDimensions={plot.groupBy} fallbackSeriesLabel={panel.label}
        yMin={viz.y_min ?? undefined} yMax={viz.y_max ?? undefined} {...display} />;
}

export function MeasurementPlotView({ plot, ...display }: DisplayOptions & { plot: MeasurementPlot }) {
    if (!plot.panels.length) return <Alert severity="warning">No matching measurements for the selected metrics or filters.</Alert>;
    const { title, description } = plot.visualization;
    return <Box sx={{ width: '100%', minWidth: 0 }}>
        {title && <Typography variant="h6" gutterBottom>{title}</Typography>}
        {description && <Typography variant="body2" color="text.secondary">{description}</Typography>}
        {plot.panels.map(panel => <Box key={panel.key} sx={{ width: '100%', minWidth: 0, mb: panel.label ? 1.5 : 0 }}>
            {panel.label && <Typography variant="subtitle1" fontWeight={600}>
                {panel.label}
                <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                    ({panel.rows.length} measurements)
                </Typography>
            </Typography>}
            <MeasurementPlotPanel plot={plot} panel={panel} {...display} />
        </Box>)}
    </Box>;
}

export function MeasurementChart({ data, visualization, groupByEvaluation = false, ...display }: DisplayOptions & {
    data: Measurement[]; visualization: MetricVisualization; groupByEvaluation?: boolean;
}) {
    const plot = useMemo(() => new MeasurementPlot(data, visualization, { groupByEvaluation }),
        [data, visualization, groupByEvaluation]);
    return <MeasurementPlotView plot={plot} {...display} />;
}
