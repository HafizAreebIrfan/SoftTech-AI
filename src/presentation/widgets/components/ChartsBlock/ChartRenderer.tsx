import React, { useMemo, useState, useEffect } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from "recharts";
import styles from "../../../../styles/chartsblock.module.css";
import type {
  ChartRendererProps,
  ChartDataPoint,
} from "../../../../interfaces/mcp/chartblock.interface";
import { useRealtimeStream } from "../../hooks/useRealtimeStream";

export const ChartRenderer: React.FC<ChartRendererProps> = ({
  type,
  dataPoints = [],
  title,
  xLabel,
  yLabel,
}) => {
  const [localPoints, setLocalPoints] = useState<ChartDataPoint[]>(dataPoints);

  useEffect(() => {
    setLocalPoints(dataPoints);
  }, [dataPoints]);

  const streamUrl =
    (window as any).__WIDGET_METADATA__?.streamUrl ||
    (window as any).__WIDGET_DATA__?.streamUrl;

  useRealtimeStream({
    streamUrl,
    onMessage: (payload) => {
      if (!payload) return;
      const incomingList = Array.isArray(payload)
        ? payload
        : Array.isArray(payload.data)
          ? payload.data
          : Array.isArray(payload.points)
            ? payload.points
            : [payload];

      setLocalPoints((prev) => {
        const next = [...prev];
        for (const item of incomingList) {
          if (!item || typeof item !== "object") continue;
          const rawY = Number(item.y ?? item.value ?? item.price ?? item.rawY ?? 0);
          const rawX =
            item.x ??
            item.label ??
            item.name ??
            item.timestamp ??
            new Date().toLocaleTimeString();
          const newPt: ChartDataPoint = {
            rawX,
            rawY,
            formattedX: item.formattedX || String(rawX),
            formattedY: item.formattedY || String(rawY),
            label: item.label || String(rawX),
          };
          next.push(newPt);
        }
        return next.slice(-30);
      });
    },
  });

  // Preferred user/theme color from company registration / metadata / CSS
  const themeColor =
    (window as any).__WIDGET_METADATA__?.themeColor ||
    (window as any).__WIDGET_DATA__?.themeColor ||
    "var(--widget-chart-primary)";

  const colorPalette = [
    themeColor,
    "var(--app-brand-blue)",
    "var(--app-brand-emerald)",
    "var(--swatch-amber)",
    "var(--app-brand-fuchsia)",
    "var(--widget-chart-secondary)",
    "var(--swatch-violet)",
    "var(--swatch-emerald)",
  ];

  const chartData = useMemo(() => {
    return (localPoints || []).map((pt) => ({
      name: pt.formattedX || pt.label,
      value: pt.rawY,
      formattedY: pt.formattedY,
      formattedX: pt.formattedX,
      x: pt.rawX,
      y: pt.rawY,
    }));
  }, [localPoints]);

  if (!localPoints || localPoints.length === 0) {
    return null;
  }

  const isManyPoints = localPoints.length > 8;

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0];
      return (
        <div className={styles.tooltipCard}>
          <div className={styles.tooltipLabel}>
            {label || data.name}
          </div>
          <div className={styles.tooltipValue}>
            {data.payload?.formattedY || Number(data.value).toLocaleString()}
          </div>
        </div>
      );
    }
    return null;
  };

  const renderChart = () => {
    switch (type) {
      case "bar":
        return (
          <BarChart data={chartData} margin={{ top: 15, right: 20, left: 10, bottom: 25 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--widget-chart-grid)" vertical={false} />
            <XAxis
              dataKey="name"
              stroke="var(--app-text-secondary)"
              fontSize={11}
              tickLine={false}
              interval={0}
              angle={isManyPoints ? -30 : 0}
              textAnchor={isManyPoints ? "end" : "middle"}
            />
            <YAxis
              stroke="var(--app-text-secondary)"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v)}
            />
            <Tooltip content={<CustomTooltip />} />
            <Bar dataKey="value" fill={themeColor} radius={[6, 6, 0, 0]}>
              {chartData.map((_, index) => (
                <Cell key={`cell-${index}`} fill={colorPalette[index % colorPalette.length]} />
              ))}
            </Bar>
          </BarChart>
        );

      case "pie":
        return (
          <PieChart margin={{ top: 10, right: 10, left: 10, bottom: 10 }}>
            <Tooltip content={<CustomTooltip />} />
            <Legend />
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={45}
              outerRadius={80}
              paddingAngle={3}
            >
              {chartData.map((_, index) => (
                <Cell key={`cell-${index}`} fill={colorPalette[index % colorPalette.length]} />
              ))}
            </Pie>
          </PieChart>
        );

      case "scatter":
        return (
          <ScatterChart margin={{ top: 15, right: 20, left: 10, bottom: 25 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--widget-chart-grid)" />
            <XAxis dataKey="x" name={xLabel || "X"} stroke="var(--app-text-secondary)" fontSize={11} />
            <YAxis dataKey="y" name={yLabel || "Y"} stroke="var(--app-text-secondary)" fontSize={11} />
            <Tooltip content={<CustomTooltip />} />
            <Scatter name="Data" data={chartData} fill={themeColor} />
          </ScatterChart>
        );

      case "line":
      default:
        return (
          <AreaChart data={chartData} margin={{ top: 15, right: 20, left: 10, bottom: 25 }}>
            <defs>
              <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={themeColor} stopOpacity={0.4} />
                <stop offset="95%" stopColor={themeColor} stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--widget-chart-grid)" vertical={false} />
            <XAxis
              dataKey="name"
              stroke="var(--app-text-secondary)"
              fontSize={11}
              tickLine={false}
              interval={0}
              angle={isManyPoints ? -30 : 0}
              textAnchor={isManyPoints ? "end" : "middle"}
            />
            <YAxis
              stroke="var(--app-text-secondary)"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v)}
            />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="monotone"
              dataKey="value"
              stroke={themeColor}
              strokeWidth={3}
              fillOpacity={1}
              fill="url(#chartGradient)"
              activeDot={{ r: 6, fill: themeColor, stroke: "var(--app-text-overlay)", strokeWidth: 2 }}
            />
          </AreaChart>
        );
    }
  };

  return (
    <div className={styles.card}>
      <header className={styles.header}>
        <h3 className={styles.title}>{title || yLabel || "Data Trend"}</h3>
        <span className={styles.typeBadge}>{type}</span>
      </header>

      <div className={styles.scrollWrapper}>
        <div
          className={`${styles.chartInner} ${isManyPoints ? styles.chartInnerWide : ""}`}
        >
          <ResponsiveContainer width="100%" height={260}>
            {renderChart()}
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
