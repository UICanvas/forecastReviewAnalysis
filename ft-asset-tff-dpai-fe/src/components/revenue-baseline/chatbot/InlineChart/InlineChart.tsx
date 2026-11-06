import React, { useContext } from "react";
import {
  SimpleBarChart,
  LineChart,
  GroupedBarChart,
  DonutChart,
  ScaleTypes,
} from "@carbon/charts-react";
import "@carbon/charts-react/styles.css";
import { ThemeContext } from "../../../../contexts/ThemeContext";

export interface InlineChartData {
  /** Carbon ChartTabularData row: { group, key, value } */
  group: string;
  key?: string;
  value: number;
}

export interface InlineChartProps {
  /** Chart variant — maps to @carbon/charts-react component */
  chart_type: "bar" | "line" | "grouped_bar" | "donut";
  /** Chart title shown at the top */
  title: string;
  /** Data rows in Carbon ChartTabularData format */
  data: InlineChartData[];
  /** Optional label for the bottom / category axis */
  x_label?: string;
  /** Optional label for the left / value axis */
  y_label?: string;
  /** Height of the chart div (default "260px") */
  height?: string;
}

const InlineChart: React.FC<InlineChartProps> = ({
  chart_type,
  title,
  data,
  x_label,
  y_label,
  height = "260px",
}) => {
  // Read the app-level theme — "g100" (dark) or "g10" (light).
  // Passing this into options.theme makes Carbon charts match the UI exactly,
  // the same approach used in WorkspaceExample.tsx.
  // ThemeContext stores "dark"/"light" at runtime (from localStorage),
  // but the type says "g10"/"g100" — handle both to be safe.
  const themeCtx = useContext(ThemeContext);
  // Cast to string — ThemeContextType declares "white"|"g10"|"g90"|"g100" but
  // the provider stores "light"/"dark" from localStorage at runtime and casts
  // with `as ThemeContextType`, so both sets of values can appear here.
  const rawTheme = String(themeCtx?.theme ?? "g100");
  const chartTheme = rawTheme === "g10" || rawTheme === "white" || rawTheme === "light"
    ? "g10"
    : "g100";

  // Shared axes options for cartesian charts (bar / line / grouped_bar)
  const cartesianOptions: any = {
    title,
    height,
    theme: chartTheme,
    axes: {
      bottom: {
        title: x_label,
        mapsTo: "key",
        scaleType: ScaleTypes.LABELS,
      },
      left: {
        title: y_label,
        mapsTo: "value",
        scaleType: ScaleTypes.LINEAR,
      },
    },
    legend: { enabled: true },
    toolbar: { enabled: false },
  };

  // Donut options — no axes needed
  const donutOptions: any = {
    title,
    height,
    theme: chartTheme,
    donut: { center: { label: title } },
    legend: { enabled: true },
    toolbar: { enabled: false },
  };

  return (
    // Transparent wrapper — the chart component renders its own themed background.
    // margin-top separates the chart from the streamed text above it.
    <div style={{ marginTop: "12px" }}>
      {chart_type === "bar" && (
        <SimpleBarChart data={data} options={cartesianOptions} />
      )}
      {chart_type === "line" && (
        <LineChart data={data} options={cartesianOptions} />
      )}
      {chart_type === "grouped_bar" && (
        <GroupedBarChart data={data} options={cartesianOptions} />
      )}
      {chart_type === "donut" && (
        <DonutChart data={data} options={donutOptions} />
      )}
    </div>
  );
};

export default InlineChart;
