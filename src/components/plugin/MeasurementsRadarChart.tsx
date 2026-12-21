import { RadarChart, useDrawingArea, useRadarAxis, useSvgRef } from '@mui/x-charts';
import {Measurement} from "../../models/models.tsx";
import { getColorFromIndex } from "../../util/util";
import { Box, Typography } from "@mui/material";
import { getMetricLabel, getGroupLabel } from "./ChartUtils.tsx";
import { useLayoutEffect, useMemo, useState } from 'react';
import { wrapLegendLabel } from '../dashboard/dashboardExport';

function measureRadarLabels(label: SVGTSpanElement, names: string[], width: number, height: number) {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return;
    const style = getComputedStyle(label);
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ctx.letterSpacing = style.letterSpacing;
    const gap = Math.ceil(label.getBBox().height || parseFloat(style.fontSize));
    const available = width - 2 * gap;
    // Share the width between the plot and both label columns. Short plots leave extra room.
    const sideWidth = Math.max(available / 3, (available - Math.max(height, gap)) / 2);
    const labels = new Map<string, string>();
    let widestSide = 0;
    let rows = 0;
    names.forEach((name, index) => {
        const centered = index === 0 || index * 2 === names.length;
        const lines = wrapLegendLabel(ctx, name, centered ? available : sideWidth);
        labels.set(name, lines.join('\n'));
        if (!centered) widestSide = Math.max(widestSide, ...lines.map(line => ctx.measureText(line).width));
        rows = Math.max(rows, centered ? lines.length : lines.length / 2);
    });
    const x = Math.ceil(widestSide + ctx.measureText(' ').width) + gap;
    const y = Math.ceil(rows * gap) + gap;
    return { labels, gap, margin: { left: x, right: x, top: y, bottom: y } };
}

function RadarAxes({ names, onLayout }: {
    names: string[]; onLayout: (layout: ReturnType<typeof measureRadarLabels>) => void;
}) {
    const axis = useRadarAxis({ metric: names[0], divisions: 5 });
    const svg = useSvgRef();
    const area = useDrawingArea();
    // The full SVG dimensions stay stable when the measured margins change.
    const width = area.left + area.width + area.right;
    const height = area.top + area.height + area.bottom;
    useLayoutEffect(() => {
        const label = svg.current?.querySelector<SVGTSpanElement>(':scope > text > tspan');
        if (!label || !width || !height) return;
        const measure = () => onLayout(measureRadarLabels(label, names, width, height));
        measure();
        document.fonts?.addEventListener('loadingdone', measure);
        return () => document.fonts?.removeEventListener('loadingdone', measure);
    }, [svg, names, width, height, onLayout]);

    return <Box component="g" sx={{ typography: 'caption', color: 'text.primary' }} fill="currentColor" pointerEvents="none">
        {axis?.labels.map(({ x, y, value }, index) => (
            <text key={index} x={x} y={y}>{Math.round(Number(value) * 100) / 100}</text>
        ))}
    </Box>;
}

interface MeasurementsRadarChartProps {
    title?: string;
    height?: number;
    description?: string;
    data: Measurement[];
    metricLabelDimension?: string;
    groupByDimensions?: string[];
    labelOverrides?: Record<string, string>;
    seriesOrder?: string[];
}

export const MeasurementsRadarChart = ({title, description, data, metricLabelDimension, groupByDimensions, labelOverrides, seriesOrder, height}: MeasurementsRadarChartProps) => {
    const [layout, setLayout] = useState<ReturnType<typeof measureRadarLabels>>();
    // Distinct axis labels: one radar axis per label
    const axisLabels = useMemo(() => Array.from(new Set(data.map(m => getMetricLabel(m, metricLabelDimension)))),
        [data, metricLabelDimension]);

    // Distinct group labels: one radar series (polygon) per group, in user order
    const rawGroupLabels: string[] = Array.from(new Set(data.map(m => getGroupLabel(m, groupByDimensions))));
    const groupLabels = (() => {
        if (!seriesOrder || seriesOrder.length === 0) return rawGroupLabels;
        const rank = new Map(seriesOrder.map((label, i) => [label, i]));
        return [...rawGroupLabels].sort((a, b) => {
            const ia = rank.has(a) ? rank.get(a)! : Number.MAX_SAFE_INTEGER;
            const ib = rank.has(b) ? rank.get(b)! : Number.MAX_SAFE_INTEGER;
            return ia - ib;
        });
    })();

    const series = groupLabels.map((groupLabel, index) => {
        const color = getColorFromIndex ? getColorFromIndex(index) : undefined;
        const base = {
            data: axisLabels.map(axisLabel => {
                const measurement = data.find(m =>
                    getGroupLabel(m, groupByDimensions) === groupLabel &&
                    getMetricLabel(m, metricLabelDimension) === axisLabel
                );
                return measurement ? measurement.score : 0;
            }),
            color,
            strokeWidth: 3,
            fillArea: true,
        };
        const shouldLabel = groupLabels.length > 1 || !!groupLabel;
        const label = labelOverrides?.[groupLabel] || groupLabel;
        return shouldLabel ? { ...base, label } : base;
    });

    return (
        <Box>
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
            <RadarChart
                height={height ?? 400}
                margin={layout?.margin}
                series={series}
                radar={{
                    max: 1,
                    metrics: axisLabels,
                    labelGap: layout?.gap,
                    labelFormatter: (name, { location }) => location === 'tick' ? layout?.labels.get(name) ?? name : name,
                }}
                slotProps={{
                    legend: {
                        toggleVisibilityOnClick: true,
                    },
                }}
            >
                <RadarAxes names={axisLabels} onLayout={setLayout} />
            </RadarChart>
        </Box>
    );
}

export default MeasurementsRadarChart;
