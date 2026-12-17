import { useMemo, useState } from "react";
import { BarChart } from "@mui/x-charts/BarChart";
import { Measurement } from "../../models/models.tsx";
import { getColorFromIndex } from "../../util/util.ts";
import { Box, Typography } from "@mui/material";
import {
    getMetricLabel,
    getGroupLabel,
    applyHiddenToSeries,
    computeYDomainFromVisible,
    toggleHidden,
} from "./ChartUtils";

interface MeasurementsBarChartProps {
    title?: string;
    description?: string;
    data: Measurement[];
    metricLabelDimension?: string;
    groupByDimensions?: string[];
    /** If true, stack the series instead of grouping them side-by-side */
    stacked?: boolean;
    /** Split the data into one chart per value of this dimension ("facets");
     *  within each facet the remaining groupByDimensions become the series.
     *  This is the "iterate" counterpart of grouping: e.g. group by d2 inside
     *  each value of d1. A chart per facet value. */
    facetByDimension?: string;
    fallbackSeriesLabel?: string;
    /** Shared chart height for both faceted and non-faceted plots. */
    height?: number;
    /** Compact preview mode: omit the toolbar and shrink the x-axis band. */
    compact?: boolean;
    /** Rename legend labels (key = original group label, value = displayed label). */
    labelOverrides?: Record<string, string>;
    /** Display series in this order (list of original group labels). */
    seriesOrder?: string[];
    /** Optional pinned y-axis bounds; undefined = fit to the visible data. */
    yMin?: number;
    yMax?: number;
}

/** One bar chart: metric labels on the X axis, one series per group. */
function BarChartBody({
    title, description, data, metricLabelDimension, groupByDimensions, stacked = false, fallbackSeriesLabel, height, compact, labelOverrides, seriesOrder, yMin: pinnedMin, yMax: pinnedMax,
}: Omit<MeasurementsBarChartProps, "facetByDimension"> & { fallbackSeriesLabel?: string }) {
    const [hidden, setHidden] = useState<string[]>([]);

    const metricLabels: string[] = Array.from(new Set(data.map(m => getMetricLabel(m, metricLabelDimension))));
    const groupLabels: string[] = Array.from(new Set(data.map(m => getGroupLabel(m, groupByDimensions))));

    // Reorder groups to match the user's legend order.
    const orderedGroupLabels = useMemo(() => {
        if (!seriesOrder || seriesOrder.length === 0) return groupLabels;
        const rank = new Map(seriesOrder.map((label, i) => [label, i]));
        return [...groupLabels].sort((a, b) => {
            const ia = rank.has(a) ? rank.get(a)! : Number.MAX_SAFE_INTEGER;
            const ib = rank.has(b) ? rank.get(b)! : Number.MAX_SAFE_INTEGER;
            return ia - ib;
        });
    }, [groupLabels, seriesOrder]);

    const baseSeries = useMemo(
        () =>
            orderedGroupLabels.map((groupLabel, index) => ({
                id: groupLabel || fallbackSeriesLabel || "__ungrouped__",
                label: labelOverrides?.[groupLabel] || groupLabel || fallbackSeriesLabel || "All measurements",
                color: getColorFromIndex(index),
                data: metricLabels.map(metricLabel =>
                    data.find(m => getGroupLabel(m, groupByDimensions) === groupLabel && getMetricLabel(m, metricLabelDimension) === metricLabel)?.score ?? null,
                ),
                ...(stacked ? { stack: "total" as const } : {}),
            })),
        [data, orderedGroupLabels, metricLabels, groupByDimensions, metricLabelDimension, stacked, fallbackSeriesLabel, labelOverrides],
    );
    const seriesForChart = useMemo(
        () => applyHiddenToSeries(baseSeries, hidden),
        [baseSeries, hidden],
    );
    const { yMin: autoYMin, yMax: autoYMax } = useMemo(
        () => computeYDomainFromVisible(baseSeries, hidden),
        [baseSeries, hidden]
    );
    const yMin = pinnedMin ?? autoYMin;
    const yMax = pinnedMax ?? autoYMax;

    type TickLabelStyle = NonNullable<React.ComponentProps<typeof BarChart>['xAxis']>[number]['tickLabelStyle'];
    const xAxisTick: TickLabelStyle = {
        angle: -60,
        textAnchor: 'end',
        dominantBaseline: 'auto',
        fontSize: 10,
    };

    // Auto-size the x-axis band to the longest category label (measured in chars),
    // so short labels hug the bars instead of leaving an empty band under them,
    // while long labels still get room to breathe. The 0.87 factor matches the
    // vertical extent of the fixed -60° label angle.
    const longestLabelChars = metricLabels.reduce((max, l) => Math.max(max, l.length), 0);
    const axisHeight = Math.min(160, Math.max(44, Math.round(longestLabelChars * 6 * 0.87) + 6));

    return (
        <Box sx={{ width: '100%', minWidth: 0 }}>
            {title && (
                <Typography variant="h6" gutterBottom>
                    {title}
                </Typography>
            )}
            {description && (
                <Typography variant="body2" color="text.secondary" sx={{mb: 1}}>
                    {description}
                </Typography>
            )}
            <BarChart
                height={height ?? 600}
                series={seriesForChart}
                showToolbar={!compact}
                xAxis={[
                    {
                        data: metricLabels,
                        scaleType: "band",
                        valueFormatter: (value: string) => value,
                        height: axisHeight,
                        tickLabelStyle: xAxisTick,
                    },
                ]}
                yAxis={[
                    {
                        width: 50,
                        min: yMin,
                        max: yMax,
                    },
                ]}
                grid={{ vertical: true, horizontal: true }}
                slotProps={{
                    legend: {
                        toggleVisibilityOnClick: true,
                        onItemClick: (_evt: object, item: { seriesId: string | number }) => {
                            setHidden((prev) => toggleHidden(prev, String(item.seriesId)));
                        },
                    },
                }}
            />
        </Box>
    );
}

/** Bar plot with optional "facets": when facetByDimension is set, one chart is
 *  drawn per facet value, each plotting the groups inside it. */
export const MeasurementsBarChart = (props: MeasurementsBarChartProps) => {
    const { title, data, facetByDimension } = props;

    if (!facetByDimension) {
        return <BarChartBody {...props} />;
    }

    const facetValues: string[] = Array.from(
        new Set(
            data
                .map(m => m.dimensions?.[facetByDimension])
                .filter(v => v !== undefined && v !== null)
                .map(String),
        ),
    ).sort();

    if (facetValues.length === 0) {
        return <BarChartBody {...props} />;
    }

    return (
        <Box sx={{ width: '100%', minWidth: 0 }}>
            {title && (
                <Typography variant="h6" gutterBottom>
                    {title}
                </Typography>
            )}
            {facetValues.map((value) => (
                <Box key={value} sx={{ mb: 1.5, width: '100%', minWidth: 0 }}>
                    <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 0.5 }}>
                        {facetByDimension}: {value}
                        <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                            ({data.filter(m => String(m.dimensions?.[facetByDimension]) === value).length} measurements)
                        </Typography>
                    </Typography>
                    <BarChartBody
                        {...props}
                        height={props.height}
                        data={data.filter(m => String(m.dimensions?.[facetByDimension]) === value)}
                        fallbackSeriesLabel={`${facetByDimension}: ${value}`}
                    />
                </Box>
            ))}
        </Box>
    );
};

export default MeasurementsBarChart;
