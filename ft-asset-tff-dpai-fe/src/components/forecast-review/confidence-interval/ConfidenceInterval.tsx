import { Column, Grid, Tile } from "@carbon/react";
import "./ConfidenceInterval.scss";
import {
  ComboChart,
  ScaleTypes,
  type ComboChartOptions,
} from "@carbon/charts-react";
import type { Metric, TimeSeriesData } from "../../../types/globalTypes";
import { useEffect, useMemo, useRef, useState } from "react";

interface ConfidenceIntervalProps {
  combinedMetricForecast: Metric[] | null;
  theme: any;
  metricChartZoomOptions: any;
  activeTabIndex: any;
  isQuarterly?: boolean;
}

// Returns true only when metric_unit is Currency AND values are large enough
// to benefit from millions scaling (first actual ≥ 1,000,000).
function shouldScaleToMillions(
  metric_unit: string,
  actuals: { value: number }[],
): boolean {
  if (metric_unit !== "Currency") return false;
  const firstValue = actuals?.[0]?.value ?? 0;
  return Math.abs(firstValue) >= 1_000_000;
}

// Derive a short tooltip unit suffix from metric_unit + scale flag.
function toTooltipSuffix(
  label: string,
  metric_unit: string,
  isScaled: boolean,
): string {
  const afterIn = label.replace(/^Value\s+in\s+/i, "").trim();
  if (afterIn !== label && !/^value/i.test(afterIn)) return afterIn;
  const parenMatch = label.match(/^Value\s*\(([^)]+)\)\s*$/i);
  if (parenMatch) return parenMatch[1].trim();
  if (/^value/i.test(label.trim())) {
    if (metric_unit === "Currency") return isScaled ? "$M" : "$";
    if (metric_unit === "Percentage") return "%";
    return "";
  }
  return label;
}

// Scale value to millions when applicable
function scaleValue(value: number, scale: boolean): number {
  return scale ? Number((value / 1000000).toFixed(2)) : value;
}

// Parse a YYYY-MM-DD date string as midnight UTC.
// Using new Date("YYYY-MM-DD") without a time/zone suffix is ambiguous —
// browsers parse it as UTC midnight but local getters then shift it, causing
// a 1-day mismatch between data points and axis ticks for users west of UTC.
function parseUTC(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00Z`);
}

// Calculate Y-axis domain from data
function calculateYDomain(chartData: any[]): [number, number] | undefined {
  if (!chartData || chartData.length === 0) return undefined;

  const values = chartData
    .map((d: any) => d.value)
    .filter((v: any) => v != null);
  if (values.length === 0) return undefined;

  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const range = maxValue - minValue;

  // Add 15% padding on top and 10% on bottom for better spacing
  // If range is very small, use minimum padding
  const paddingTop = range > 0 ? range * 0.15 : maxValue * 0.1;
  const paddingBottom = range > 0 ? range * 0.1 : minValue * 0.1;

  return [Math.max(0, minValue - paddingBottom), maxValue + paddingTop];
}

// Optimized: Prepare chart data with minimal points
function prepareConfIntrLineChartDataset(
  timeSeries: TimeSeriesData,
  isCurrency: boolean,
) {
  const chartData: any[] = [];
  const sv = (v: number) => scaleValue(v, isCurrency);

  // 1. Add Actuals
  if (timeSeries?.actuals?.length) {
    timeSeries.actuals.forEach((item: any) => {
      chartData.push({
        group: "Actuals",
        date: parseUTC(item.date),
        value: sv(item.value),
      });
    });
  }

  // 2. Add connection point for forecast continuity
  if (timeSeries?.actuals?.length && timeSeries.forecast?.length) {
    const lastActual = timeSeries.actuals[timeSeries.actuals.length - 1];
    chartData.push({
      group: "Future Forecast",
      date: parseUTC(lastActual.date),
      value: sv(lastActual.value),
    });
  }

  // 3. Add Forecast
  if (timeSeries.forecast?.length) {
    timeSeries.forecast.forEach((item: any) => {
      chartData.push({
        group: "Future Forecast",
        date: parseUTC(item.date),
        value: sv(item.value),
      });
    });
  }

  // 4. Add CI bands as filled areas - OPTIMIZED approach
  // Create closed polygon for area fill but without duplicate connection points
  const addCIBandAsArea = (
    upperData: any[],
    lowerData: any[],
    ciLevel: string,
  ) => {
    if (!upperData?.length || !lowerData?.length) return;

    // Get last actual for connection point (only once)
    const lastActual = timeSeries?.actuals?.length
      ? timeSeries.actuals[timeSeries.actuals.length - 1]
      : null;

    // Add connection point only if we have actuals
    if (lastActual) {
      chartData.push({
        group: ciLevel,
        date: parseUTC(lastActual.date),
        value: sv(lastActual.value),
      });
    }

    // Add upper bound points
    upperData.forEach((item: any) => {
      chartData.push({
        group: ciLevel,
        date: parseUTC(item.date),
        value: sv(item.value),
      });
    });

    // Add lower bound points in reverse to close the area
    for (let i = lowerData.length - 1; i >= 0; i--) {
      chartData.push({
        group: ciLevel,
        date: parseUTC(lowerData[i].date),
        value: sv(lowerData[i].value),
      });
    }

    // Close the polygon back to connection point
    if (lastActual) {
      chartData.push({
        group: ciLevel,
        date: parseUTC(lastActual.date),
        value: sv(lastActual.value),
      });
    }
  };

  // Add CI bands in order from widest to narrowest (95% -> 75%)
  if (timeSeries.ci_95_upper && timeSeries.ci_95_lower) {
    addCIBandAsArea(timeSeries.ci_95_upper, timeSeries.ci_95_lower, "95% CI");
  }
  if (timeSeries.ci_90_upper && timeSeries.ci_90_lower) {
    addCIBandAsArea(timeSeries.ci_90_upper, timeSeries.ci_90_lower, "90% CI");
  }
  if (timeSeries.ci_85_upper && timeSeries.ci_85_lower) {
    addCIBandAsArea(timeSeries.ci_85_upper, timeSeries.ci_85_lower, "85% CI");
  }
  if (timeSeries.ci_80_upper && timeSeries.ci_80_lower) {
    addCIBandAsArea(timeSeries.ci_80_upper, timeSeries.ci_80_lower, "80% CI");
  }
  if (timeSeries.ci_75_upper && timeSeries.ci_75_lower) {
    addCIBandAsArea(timeSeries.ci_75_upper, timeSeries.ci_75_lower, "75% CI");
  }

  return chartData;
}

// Calculate domain dates from time series
function calculateDomainDates(timeSeries: TimeSeriesData): [Date, Date] | null {
  const allDates: string[] = [];

  const collectDates = (dataArray: any[]) => {
    if (dataArray?.length) {
      dataArray.forEach((item: any) => {
        if (item.date) allDates.push(item.date);
      });
    }
  };

  collectDates(timeSeries.actuals);
  collectDates(timeSeries.forecast);
  collectDates(timeSeries.goals);
  collectDates(timeSeries.budgets);
  if (timeSeries.historical_forecast) {
    collectDates(timeSeries.historical_forecast);
  }

  ["ci_75", "ci_80", "ci_85", "ci_90", "ci_95"].forEach((ci) => {
    collectDates((timeSeries as any)[`${ci}_upper`]);
    collectDates((timeSeries as any)[`${ci}_lower`]);
  });

  if (allDates.length === 0) return null;

  const sortedDates = allDates.sort();
  return [
    parseUTC(sortedDates[0]),
    parseUTC(sortedDates[sortedDates.length - 1]),
  ];
}

// Calculate thresholds for past/future separation
function calculateThresholds(timeSeries: TimeSeriesData) {
  if (!timeSeries?.actuals?.length) return null;

  // Sort the raw date strings to find true min/max without local-time drift
  const sortedDates = [...timeSeries.actuals].map((item) => item.date).sort();
  const minDate = parseUTC(sortedDates[0]);
  const maxDate = parseUTC(sortedDates[sortedDates.length - 1]);

  return [
    {
      value: minDate,
      fillColor: "#bcbcbc",
    },
    {
      value: maxDate,
      fillColor: "#bcbcbc",
    },
  ];
}

const ConfidenceInterval = ({
  combinedMetricForecast,
  theme,
  metricChartZoomOptions,
  activeTabIndex,
  isQuarterly = false,
}: ConfidenceIntervalProps) => {
  const [selectedLegendGroups, setSelectedLegendGroups] = useState<string[]>(
    [],
  );

  // Memoize chart data - STABLE, only recalculates when forecast changes
  const chartData = useMemo(() => {
    if (!combinedMetricForecast?.[0]?.time_series) return null;
    const { metric_unit, time_series } = combinedMetricForecast[0];
    const scale = shouldScaleToMillions(metric_unit, time_series.actuals);
    return prepareConfIntrLineChartDataset(time_series, scale);
  }, [combinedMetricForecast]);

  // Memoize domain dates - STABLE
  const domainDates = useMemo(() => {
    if (!combinedMetricForecast?.[0]?.time_series) return null;
    return calculateDomainDates(combinedMetricForecast[0].time_series);
  }, [combinedMetricForecast]);

  // Count quarters between domain start and end so every quarter gets a tick.
  // Use UTC getters — domain dates are UTC midnight, so local getters would
  // shift the month for users west of UTC (e.g. EST), miscounting quarters.
  const quarterCount = useMemo(() => {
    if (!domainDates) return undefined;
    const [minDate, maxDate] = domainDates as [Date, Date];
    const startQ = Math.floor(minDate.getUTCMonth() / 3);
    const endQ = Math.floor(maxDate.getUTCMonth() / 3);
    return (
      (maxDate.getUTCFullYear() - minDate.getUTCFullYear()) * 4 +
      (endQ - startQ) +
      1
    );
  }, [domainDates]);

  // Build a "YYYY-MM" → fiscal_year_quarter map from all time series items
  const fiscalQuarterMap = useMemo<Record<string, string>>(() => {
    const ts = combinedMetricForecast?.[0]?.time_series;
    if (!ts) return {};
    const map: Record<string, string> = {};
    const addItems = (arr: any[]) => {
      if (!arr?.length) return;
      arr.forEach((item: any) => {
        if (item.date && item.fiscal_year_quarter) {
          const key = item.date.slice(0, 7); // "YYYY-MM"
          map[key] = item.fiscal_year_quarter;
        }
      });
    };
    addItems(ts.actuals);
    addItems(ts.forecast);
    addItems(ts.goals);
    addItems(ts.budgets);
    addItems(ts.historical_forecast as any);
    ["ci_75", "ci_80", "ci_85", "ci_90", "ci_95"].forEach((ci) => {
      addItems((ts as any)[`${ci}_upper`]);
      addItems((ts as any)[`${ci}_lower`]);
    });
    return map;
  }, [combinedMetricForecast]);

  // Memoize thresholds - STABLE
  const thresholds = useMemo(() => {
    if (!combinedMetricForecast?.[0]?.time_series) return null;
    return calculateThresholds(combinedMetricForecast[0].time_series);
  }, [combinedMetricForecast]);

  // Memoize Y-axis domain - STABLE
  const yDomain = useMemo(() => {
    if (!chartData) return undefined;
    return calculateYDomain(chartData);
  }, [chartData]);

  // Get metric name for file export
  const metricName = useMemo(() => {
    return combinedMetricForecast?.[0]?.metric_name || "Metric";
  }, [combinedMetricForecast]);

  // Derive Y-axis label from BE response.
  // Append "M" only when values are actually scaled to millions.
  const yAxisLabel = useMemo(() => {
    const metric = combinedMetricForecast?.[0];
    const label = metric?.y_axis_label;
    const scale = metric
      ? shouldScaleToMillions(metric.metric_unit, metric.time_series.actuals)
      : false;
    if (metric?.metric_unit === "Percentage") return "Value (%)";
    // Strip the unit from the axis title so the tooltip row label stays clean;
    // the valueFormatter already appends the unit after the number.
    return label ? (scale ? `${label} ($M)` : label) : "Value";
  }, [combinedMetricForecast]);

  // SIMPLIFIED chart key - only changes when metric changes
  const confChartKey = useMemo(() => {
    return `conf-chart-${combinedMetricForecast?.[0]?.metric_id ?? "default"}`;
  }, [combinedMetricForecast?.[0]?.metric_id]);

  // Memoize chart options - STABLE dependencies
  const chartOptions = useMemo<ComboChartOptions>(() => {
    if (!chartData) return {} as ComboChartOptions;

    const availableGroups = [...new Set(chartData.map((d: any) => d.group))];

    const xAxisTicks: any = {
      formatter: (d: number | Date) => {
        const date = d instanceof Date ? d : new Date(d);
        // D3's time scale generates tick positions at LOCAL midnight, so we
        // must read local-time getters here to get the correct label.
        // (Tooltip uses UTC getters because data is stored as UTC midnight.)
        const y = date.getFullYear();
        const mo = String(date.getMonth() + 1).padStart(2, "0");
        return `${y}-${mo}`;
      },
    };

    return {
      theme: theme.theme,
      resizable: true,
      fileDownload: {
        fileName: `${metricName.replace(/\s+/g, "_")}_Confidence_Interval`,
      },
      toolbar: {
        enabled: true,
        numberOfIcons: 3,
        controls: [
          {
            type: "Reset zoom",
          },
          { type: "Make fullscreen" },
          { type: "Export as PNG" },
          { type: "Export as CSV" },
        ],
      },
      zoomBar: {
        top: {
          enabled: true,
          ...(metricChartZoomOptions?.start_date &&
          metricChartZoomOptions?.end_date
            ? {
                initialZoomDomain: [
                  new Date(`${metricChartZoomOptions.start_date}T00:00:00Z`),
                  new Date(`${metricChartZoomOptions.end_date}T00:00:00Z`),
                ],
              }
            : {}),
        },
      },
      axes: {
        bottom: {
          title: "Time",
          mapsTo: "date",
          scaleType: "time" as ScaleTypes,
          thresholds: thresholds || undefined,
          domain: domainDates || undefined,
          ticks: xAxisTicks,
        },
        left: {
          mapsTo: "value",
          title: yAxisLabel,
          scaleType: "linear" as ScaleTypes,
          domain: yDomain,
          includeZero: false,
        },
      },
      curve: "curveMonotoneX",
      legend: {
        position: "bottom",
        alignment: "left",
        clickable: true,
        order: [
          "Actuals",
          "Future Forecast",
          "75% CI",
          "80% CI",
          "85% CI",
          "90% CI",
          "95% CI",
        ],
      },
      data: {
        selectedGroups:
          selectedLegendGroups.length > 0
            ? selectedLegendGroups.filter((g) => availableGroups.includes(g))
            : ["Actuals", "Future Forecast", "75% CI", "90% CI"].filter((g) =>
                availableGroups.includes(g),
              ),
      },
      comboChartTypes: [
        {
          type: "line",
          correspondingDatasets: ["Actuals"],
          options: {
            points: { enabled: true, radius: 3 },
            style: { strokeDasharray: "4,4" },
          },
        },
        {
          type: "area",
          correspondingDatasets: [
            "75% CI",
            "80% CI",
            "85% CI",
            "90% CI",
            "95% CI",
          ],
          options: {
            points: { enabled: false },
          },
        },
        {
          type: "line",
          correspondingDatasets: ["Future Forecast"],
          options: {
            points: { enabled: true, radius: 3 },
          },
        },
      ],
      color: {
        pairing: {
          option: 1, // Selects a specific Carbon palette varian
        },
      },
      tooltip: {
        showTotal: false,
        valueFormatter: (value: any) => {
        if (value instanceof Date) {
          // UTC getters prevent a 1-month shift for users west of UTC (e.g. EST)
          const y = value.getUTCFullYear();
          const mo = String(value.getUTCMonth() + 1).padStart(2, "0");
          return `${y}-${mo}`;
        }
        if (typeof value !== "number") return String(value);
        const formatted = value.toLocaleString("en-US", {
          maximumFractionDigits: 2,
        });
        const metric = combinedMetricForecast?.[0];
        if (!metric || metric.metric_unit === "Quantity") return formatted;
        const isScaled = shouldScaleToMillions(
          metric.metric_unit,
          metric.time_series.actuals,
        );
        const suffix = toTooltipSuffix(
          metric.y_axis_label,
          metric.metric_unit,
          isScaled,
        );
        return suffix ? `${formatted} (${suffix})` : formatted;
      },
      },
    };
  }, [
    chartData,
    theme.theme,
    domainDates,
    quarterCount,
    thresholds,
    yDomain,
    metricName,
    yAxisLabel,
    isQuarterly,
    combinedMetricForecast,
  ]);

  const chartRef = useRef<any>(null);
  const fiscalQuarterMapRef = useRef(fiscalQuarterMap);
  fiscalQuarterMapRef.current = fiscalQuarterMap;

  // Inject YYYY-MM + fiscal quarter label as two tspan lines on x-axis ticks
  useEffect(() => {
    const chart = chartRef.current?.chart;
    if (!chart) return;
    const SVG_NS = "http://www.w3.org/2000/svg";

    const injectQ = () => {
      const wrapper = chartRef.current?.chartRef?.current;
      if (!wrapper) return;
      // Undo any previous injection so nodes are clean before re-processing
      wrapper
        .querySelectorAll("g.tick text[data-q]")
        .forEach((textEl: SVGTextElement) => {
          const t1 = textEl.querySelector("tspan:first-child");
          if (!t1) return; // not injected by us — leave untouched
          const raw = t1.textContent ?? "";
          textEl.removeAttribute("data-q");
          textEl.textContent = raw;
        });
      wrapper
        .querySelectorAll("g.tick text")
        .forEach((textEl: SVGTextElement) => {
          const raw = textEl.textContent?.trim() ?? "";
          if (!/^\d{4}-\d{2}$/.test(raw)) return;
          const fyLabel = fiscalQuarterMapRef.current[raw];
          if (!fyLabel) return;
          textEl.setAttribute("data-q", "1");
          textEl.textContent = "";
          const t1 = document.createElementNS(SVG_NS, "tspan");
          t1.setAttribute("x", "0");
          t1.setAttribute("dy", "0.5em");
          t1.textContent = raw;
          const t2 = document.createElementNS(SVG_NS, "tspan");
          t2.setAttribute("x", "0");
          t2.setAttribute("dy", "1.3em");
          t2.textContent = fyLabel;
          textEl.appendChild(t1);
          textEl.appendChild(t2);
        });
    };

    const handleRenderFinished = () => injectQ();

    const timer = setTimeout(() => {
      injectQ();
      chart.services.events.addEventListener(
        "render-finished",
        handleRenderFinished,
      );
    }, 500);

    return () => {
      clearTimeout(timer);
      chart.services.events.removeEventListener(
        "render-finished",
        handleRenderFinished,
      );
    };
  }, [chartRef.current?.chart]);

  // Fixes the chart line issues after zoom applied
  useEffect(() => {
    if (!chartRef.current?.chart || !metricChartZoomOptions) return;

    // Wait for chart to fully render
    const timer = setTimeout(() => {
      try {
        // Find the zoom bar handle element in the DOM
        const chartContainer = chartRef.current.chartRef.current;
        const zoomBarHandle = chartContainer?.querySelector(".zoom-bar-brush");

        if (zoomBarHandle) {
          // Simulate a mousedown and mouseup event on the zoom bar handle
          const mouseDownEvent = new MouseEvent("mousedown", {
            bubbles: true,
            cancelable: true,
            view: window,
          });

          const mouseUpEvent = new MouseEvent("mouseup", {
            bubbles: true,
            cancelable: true,
            view: window,
          });

          zoomBarHandle.dispatchEvent(mouseDownEvent);

          // Small delay between mousedown and mouseup
          setTimeout(() => {
            zoomBarHandle.dispatchEvent(mouseUpEvent);
          }, 50);
        }
      } catch (error) {
        console.warn("Could not trigger initial zoom:", error);
      }
    }, 100);

    return () => clearTimeout(timer);
  }, [
    chartRef.current?.chart,
    metricChartZoomOptions?.start_date,
    metricChartZoomOptions?.end_date,
    activeTabIndex,
  ]);

  //Event hanler for legend selection
  useEffect(() => {
    if (!chartRef.current?.chart) return;

    const events = chartRef.current.chart.services?.events;
    if (!events) return;

    const handleLegendClick = ({ detail }: any) => {
      const d3Selection = detail?.clickedElement;
      const domElement = d3Selection?.node ? d3Selection.node() : d3Selection;

      if (domElement) {
        setTimeout(() => {
          const legendContainer = domElement.parentElement;
          if (legendContainer) {
            // Use spread operator to convert NodeList to array
            const allItems = [
              ...legendContainer.querySelectorAll(".legend-item"),
            ];
            const activeGroups = allItems
              .filter((item: Element) => item.classList.contains("active"))
              .map((item: any) => item.innerText?.trim());

            // Store the selected legend groups in state
            setSelectedLegendGroups(activeGroups);
          }
        }, 0);
      }
    };

    events.addEventListener("legend-item-onclick", handleLegendClick);

    return () => {
      events.removeEventListener("legend-item-onclick", handleLegendClick);
    };
  }, [chartData]);

  // Push the x-axis title down by patching the D3-set transform attribute directly
  useEffect(() => {
    const chart = chartRef.current?.chart;
    if (!chart) return;

    const applyTitleSpacing = () => {
      const wrapper = chartRef.current?.chartRef?.current;
      if (!wrapper) return;
      const axisTitle = wrapper.querySelector(
        "g.axis.bottom text.axis-title",
      ) as SVGTextElement | null;
      if (!axisTitle) return;
      const current = axisTitle.getAttribute("transform") ?? "";
      const match = current.match(
        /translate\(\s*([\d.+-]+)\s*,\s*([\d.+-]+)\s*\)/,
      );
      if (match) {
        const x = parseFloat(match[1]);
        const y = parseFloat(match[2]);
        axisTitle.setAttribute("transform", `translate(${x}, ${y + 10})`);
      }
    };

    const timer = setTimeout(applyTitleSpacing, 500);
    chart.services.events.addEventListener(
      "render-finished",
      applyTitleSpacing,
    );

    return () => {
      clearTimeout(timer);
      chart.services.events.removeEventListener(
        "render-finished",
        applyTitleSpacing,
      );
    };
  }, [chartRef.current?.chart, chartData]);

  if (!chartData) {
    return (
      <div className="confidence-interval-component">
        <Grid className="tab-content-grid">
          <Column lg={16} md={8} sm={4}>
            <Tile>
              <p>Loading chart data...</p>
            </Tile>
          </Column>
        </Grid>
      </div>
    );
  }

  return (
    <div className="confidence-interval-component">
      <Grid className="tab-content-grid">
        <Column lg={16} md={8} sm={4}>
          <Tile className="chart-container">
            <ComboChart
              key={confChartKey}
              data={chartData}
              options={chartOptions}
              ref={chartRef}
            />
          </Tile>
        </Column>
      </Grid>
    </div>
  );
};

export default ConfidenceInterval;

// Made with Bob
