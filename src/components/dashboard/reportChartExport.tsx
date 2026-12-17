import { createLimiter, settledValues } from '../../lib/concurrency';
import { createRoot } from 'react-dom/client';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import type {} from '@mui/x-charts/themeAugmentation';
import type { Measurement, MetricVisualization } from '../../models/models';
import { MeasurementPlot } from '../plots/MeasurementPlot';
import { isGraphicalChart, MeasurementPlotPanel } from '../plots/MeasurementPlotView';
import { chartImage, readLegendItems, serializeChartSurfaceSvg } from './dashboardExport';

const exportTheme = createTheme({
    palette: { mode: 'light' },
    components: { MuiChartDataProvider: { defaultProps: { skipAnimation: true } } },
});
const scheduleChart = createLimiter(2);
const pause = () => new Promise((resolve) => setTimeout(resolve, 50));

async function waitForSurface(host: HTMLElement): Promise<string> {
    let previous = '';
    let stable = 0;
    for (let attempt = 0; attempt < 100; attempt++) {
        await pause();
        const svg = host.querySelector<SVGSVGElement>('svg.MuiChartsSurface-root');
        const bounds = svg?.getBoundingClientRect();
        const markup = serializeChartSurfaceSvg(host);
        const hasMarks = svg?.querySelector('path[d], rect[height], circle[r], ellipse[rx]');
        if (bounds && bounds.width > 0 && bounds.height > 0 && hasMarks && markup) {
            stable = markup === previous ? stable + 1 : 0;
            if (stable >= 3) return markup;
            previous = markup;
        }
    }
    throw new Error('Chart did not finish rendering for export');
}

/** Render each facet independently so no SVG surface is lost during export. */
export async function exportChartPanels(
    data: Measurement[], viz: MetricVisualization,
    options: { title?: string; labelOverrides?: Record<string, string>; seriesOrder?: string[];
        groupByEvaluation?: boolean } = {},
): Promise<Array<{ image: string; svg: string; label?: string }>> {
    if (!isGraphicalChart(viz.chart_type)) return [];
    const plot = new MeasurementPlot(data, viz, options);
    return settledValues(plot.panels.map((panel) => scheduleChart(async () => {
        const host = document.createElement('div');
        host.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px;background:white;';
        document.body.appendChild(host);
        const root = createRoot(host);
        try {
            if (document.fonts) await Promise.race([
                document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 3000)),
            ]);
            root.render(<ThemeProvider theme={exportTheme}>
                <MeasurementPlotPanel plot={plot} panel={panel} labelOverrides={options.labelOverrides}
                    seriesOrder={options.seriesOrder} height={['line', 'bars'].includes(viz.chart_type) ? 430 : 400} />
            </ThemeProvider>);
            const svg = await waitForSurface(host);
            const image = await chartImage(svg, options.title ?? '', readLegendItems(host));
            return { image, svg, label: panel.label };
        } finally {
            root.unmount();
            host.remove();
        }
    })));
}
