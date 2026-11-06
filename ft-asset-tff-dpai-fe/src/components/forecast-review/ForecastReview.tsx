import {
  BreadcrumbItem,
  Button,
  Column,
  Grid,
  OverflowMenu,
  OverflowMenuItem,
  Select,
  SelectItem,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Tag,
  ThemeContext,
  Toggle,
  Tooltip,
} from "@carbon/react";
import "./ForecastReview.scss";
import emptyStateDark from "../../assets/images/empty_state_illustrations/dark-theme.png";
import emptyStateLight from "../../assets/images/empty_state_illustrations/light-theme.png";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import type {
  AvailableMetric,
  Frequency,
  StateType,
  TimeSeriesData,
} from "../../types/globalTypes";
import {
  LineChart,
  ScaleTypes,
  type LineChartOptions,
} from "@carbon/charts-react";
import { forecastInsightsActions } from "../../features/forecastInsightsSlice";
import { Help, SettingsAdjust } from "@carbon/icons-react";
import { EmptyState } from "@carbon/ibm-products";
import { useNavigate, useLocation } from "react-router-dom";
import ReviewFilters from "./review-filters/ReviewFilters";
import ConfidenceInterval from "./confidence-interval/ConfidenceInterval";
import ForecastAdjustment from "./forecast-adjustment/ForecastAdjustment";
import { uiActions } from "../../features/uiSlice";
import { buildMeterChartConfig } from "../../Utilities/meterChartUtils";
import ForecastApprovalFlow from "./ForecastApprovalFlow";
import { PageHeader } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeader";
import { PageHeaderBreadcrumbBar } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderBreadcrumbBar";
import { PageHeaderBreadcrumbOverflow } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderBreadcrumbOverflow";
import { PageHeaderContent } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderContent";
import { PageHeaderTabBar } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderTabBar";
import { PageHeaderTitleBreadcrumb } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderTitleBreadcrumb";
import { PageHeaderScrollButton } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderScrollButton";

interface SelectedDimensionsType {
  dim_id: number | null;
  dim_level_id: number;
}

interface AdjustmentRowNavState {
  fromAdjustmentRow: true;
  metric: AvailableMetric | null;
  frequencyId: number | null;
  dimensions: { dim_id: null; dim_level_id: number }[];
  adjustmentName: string;
}

const ForecastReview = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const forecastSummary = useSelector(
    (state: StateType) => state.forecastInsights.summary,
  );
  const user = useSelector((state: StateType) => state.main.user);

  const hasCompletedInitialLoad = useRef(false);
  // Prevents [dimension_hierarchy, selectedForecast] from re-seeding dims after
  // the nav-state seeding effect has already resolved them.
  const hasInitialized = useRef(false);
  // Tracks the selectedForecast reference for which a chart load has already
  // been dispatched — fires exactly once per navigation entry.
  const chartLoadedForForecast = useRef<any>(null);
  const [adjustDisabled, setAdjustDisabled] = useState<boolean>(false);
  const [approveDisabled, setApproveDisabled] = useState<boolean>(false);

  const [meterChartData, setMeterChartData] = useState<any>(null);
  const [selectedLegendGroups, setSelectedLegendGroups] = useState<string[]>(
    [],
  );

  const selectedOverviewOption = useSelector(
    (state: StateType) => state.forecastInsights.selectedOverviewOption,
  );
  const openChatSection = useSelector(
    (state: StateType) => state.ui.openChatSection,
  );
  const filtersLoading = useSelector(
    (state: StateType) => state.forecastInsights.forecastReviewFiltersLoading,
  );
  const metricForecastLoading = useSelector(
    (state: StateType) => state.forecastInsights.metricForecastLoading,
  );
  const dimension_hierarchy =
    useSelector(
      (state: StateType) =>
        state.forecastInsights.forecastReviewFilters?.dimension_hierarchy,
    ) || [];
  const combinedMetricForecast =
    useSelector(
      (state: StateType) =>
        state.forecastInsights.combinedMetricForecast?.metrics,
    ) || null;
  const approvalState =
    useSelector(
      (state: StateType) =>
        state.forecastInsights.combinedMetricForecast?.approval_state,
    ) || null;
  const multipleMetricsForecast =
    useSelector(
      (state: StateType) =>
        state.forecastInsights.multipleMetricsForecast?.metrics,
    ) || null;
  const metrics =
    useSelector(
      (state: StateType) =>
        state.forecastInsights.forecastReviewFilters?.available_metrics,
    ) || [];
  const metricChartZoomOptions =
    useSelector(
      (state: StateType) =>
        state.forecastInsights.combinedMetricForecast?.zoom_date_range,
    ) || null;
  const theme = useContext(ThemeContext);
  const isDark = theme.theme === "g100";
  const dispatch = useDispatch();
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [showConfidenceInterval, setShowConfidenceInterval] = useState(false);

  // Filter flyout state
  const [showFilterModal, setShowFilterModal] = useState(false);
  const flyoutRef = useRef<HTMLDivElement>(null);
  // dim_ids that had a selection when the flyout was opened
  const seedDimIds = useRef<Set<number>>(new Set());

  // Close flyout on outside click
  useEffect(() => {
    if (!showFilterModal) return;
    const handler = (e: MouseEvent) => {
      if (flyoutRef.current && !flyoutRef.current.contains(e.target as Node)) {
        setShowFilterModal(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showFilterModal]);
  const [draftMetric, setDraftMetric] = useState<AvailableMetric | null>(null);
  const [draftFrequency, setDraftFrequency] = useState<
    number | null | undefined
  >(null);
  const [draftDimensions, setDraftDimensions] = useState<
    SelectedDimensionsType[]
  >([]);

  useEffect(() => {
    if (!combinedMetricForecast) {
      setAdjustDisabled(true);
      setApproveDisabled(true);
      setShowConfidenceInterval(false);
    } else {
      setAdjustDisabled(false);
      setApproveDisabled(false);
    }
  }, [combinedMetricForecast]);

  const frequencyOptions =
    useSelector(
      (state: StateType) =>
        state.forecastInsights.forecastReviewFilters?.available_frequencies,
    ) || [];
  const [frequency, setFrequency] = useState<number | null>();

  const isQuarterly = useMemo(() => {
    const selected = frequencyOptions.find(
      (f: Frequency) => f.frequency_id === frequency,
    );
    return (
      selected?.frequency_name?.toLowerCase().startsWith("quarter") ?? false
    );
  }, [frequencyOptions, frequency]);
  const selectedPageFrequency = useSelector(
    (state: StateType) => state.forecastInsights.selectedPageFrequency,
  );

  const [selectedMetric, setSelctedMetric] = useState<AvailableMetric | null>(
    null,
  );
  const [metricsToCompare, setMetricsToCompare] = useState<AvailableMetric[]>(
    [],
  );
  const [selectedDimensions, setSelectedDimensions] = useState<
    SelectedDimensionsType[]
  >([]);
  const [defaultDimensions, setDefaultDimensions] = useState<
    SelectedDimensionsType[]
  >([]);

  // Adjustment name from row-click navigation — shown as the last breadcrumb.
  // Cleared when the user navigates away (normal nav resets it).
  const [navAdjustmentName, setNavAdjustmentName] = useState<string | null>(null);

  //Metric chart
  const [chartKey, setChartKey] = useState(0);
  const chartRef = useRef<any>(null);

  // Set to true by the nav-state seeding effect when navigating from a row
  // click. Prevents the [frequencyOptions], [metrics], and
  // [dimension_hierarchy] effects from overwriting the already-seeded values.
  const seededFromNavRef = useRef(false);

  const metricChartData = useMemo(() => {
    if (!combinedMetricForecast?.[0]?.time_series) {
      return null;
    }

    const { metric_unit, time_series } = combinedMetricForecast[0];
    const scale = shouldScaleToMillions(metric_unit, time_series.actuals);
    return prepareMetricLineChartDataset(time_series, scale);
  }, [combinedMetricForecast]);

  // Derive Y-axis label from BE response.
  // Append "M" only when values are actually scaled to millions.
  const metricYAxisLabel = useMemo(() => {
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

  const metricThresholds = useMemo(() => {
    if (!combinedMetricForecast?.[0]?.time_series) {
      return null;
    }

    return getMetricChartThresholds(combinedMetricForecast[0].time_series);
  }, [combinedMetricForecast]);

  const metricDomainDates = useMemo(() => {
    if (!combinedMetricForecast?.[0]?.time_series) {
      return null;
    }

    return getMetricChartDomainDates(combinedMetricForecast[0].time_series);
  }, [combinedMetricForecast]);

  // Count quarters between domain start and end so every quarter gets a tick.
  // Use UTC getters — domain dates are UTC midnight, so local getters would
  // shift the month for users west of UTC (e.g. EST), miscounting quarters.
  const metricQuarterCount = useMemo(() => {
    if (!metricDomainDates) return undefined;
    const [minDate, maxDate] = metricDomainDates as [Date, Date];
    const startQ = Math.floor(minDate.getUTCMonth() / 3);
    const endQ = Math.floor(maxDate.getUTCMonth() / 3);
    return (
      (maxDate.getUTCFullYear() - minDate.getUTCFullYear()) * 4 +
      (endQ - startQ) +
      1
    );
  }, [metricDomainDates]);

  // Build a "YYYY-MM" → fiscal_year_quarter map from all time series items
  const metricFiscalQuarterMap = useMemo<Record<string, string>>(() => {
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
    return map;
  }, [combinedMetricForecast]);

  const metricFiscalQuarterMapRef = useRef(metricFiscalQuarterMap);
  metricFiscalQuarterMapRef.current = metricFiscalQuarterMap;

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
          const fyLabel = metricFiscalQuarterMapRef.current[raw];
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

  const metricChartKey = `metric-chart-${chartKey}`;
  const availableGroups = useMemo(() => {
    return [...new Set(metricChartData?.map((d: any) => d.group) || [])];
  }, [metricChartData]);

  // Calculate Y-axis domain separately to ensure it updates when data changes
  const metricYDomain = useMemo<[number, number] | undefined>(() => {
    if (!metricChartData || metricChartData.length === 0) {
      return undefined;
    }

    const values = metricChartData
      .map((d: any) => d.value)
      .filter((v: any) => v != null);
    if (values.length === 0) {
      return undefined;
    }

    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);
    const range = maxValue - minValue;

    // If all values are 0 or range is 0, don't set domain - let Carbon Charts auto-scale
    if (range === 0 || (minValue === 0 && maxValue === 0)) {
      return undefined;
    }

    // Add 15% padding on top and 10% on bottom for better spacing
    const paddingTop = range * 0.15;
    const paddingBottom = range * 0.1;

    const domain: [number, number] = [
      Math.max(0, minValue - paddingBottom),
      maxValue + paddingTop,
    ];

    return domain;
  }, [metricChartData]);

  const metricChartOptions = useMemo<LineChartOptions>(() => {
    // Build color scale dynamically
    const colorScale: Record<string, string> = {};

    const defaultColors: Record<string, string> = {
      Actuals: "#FF832B",
      "Future Forecast": "#33B1FF",
      "Historical Forecast": "#8a3ffc",
      Goal: "#24A148",
      Budget: "#FA4D56",
    };

    // Only add colors for groups that exist
    availableGroups.forEach((group: any) => {
      if (defaultColors[group]) {
        colorScale[group] = defaultColors[group];
      }
    });

    return {
      theme: theme.theme,
      resizable: true,
      clickable: true,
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
          thresholds: metricThresholds || undefined,
          domain: metricDomainDates || undefined,
          ticks: {
            formatter: (d: number | Date) => {
              const date = d instanceof Date ? d : new Date(d);
              // D3's time scale generates tick positions at LOCAL midnight, so
              // we must read local-time getters here to get the correct label.
              // (The tooltip date formatter uses UTC getters because data is
              // stored as UTC midnight — these two contexts are different.)
              const y = date.getFullYear();
              const mo = String(date.getMonth() + 1).padStart(2, "0");
              return `${y}-${mo}`;
            },
          },
        },
        left: {
          mapsTo: "value",
          title: metricYAxisLabel,
          scaleType: "linear" as ScaleTypes,
          domain: metricYDomain,
          includeZero: false,
        },
      },
      curve: "curveMonotoneX",
      legend: {
        position: "bottom",
        alignment: "left",
      },
      color: {
        pairing: {
          option: 1, // Selects a specific Carbon palette varian
        },
      },
      data: {
        selectedGroups:
          selectedLegendGroups.length > 0
            ? selectedLegendGroups.filter((g) => availableGroups.includes(g))
            : ["Actuals", "Future Forecast"].filter((g) =>
                availableGroups.includes(g),
              ),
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
    theme.theme,
    availableGroups,
    metricYDomain,
    metricChartZoomOptions?.start_date,
    metricChartZoomOptions?.end_date,
    metricThresholds,
    metricDomainDates,
    metricQuarterCount,
    selectedLegendGroups,
    metricYAxisLabel,
    isQuarterly,
    combinedMetricForecast,
  ]);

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
  }, [metricChartData]);

  // Reset zoom function
  const handleResetZoom = () => {
    setChartKey((prev) => prev + 1);
  };

  // Handle double-click to reset zoom
  const handleChartDoubleClick = () => {
    handleResetZoom();
  };

  const selectedForecast = useSelector(
    (state: StateType) => state.forecastInsights.selectedForecast,
  ) as any;

  // Re-runs on every navigation to this route.
  // location.key is unique per history entry (unlike pathname, which stays the
  // same when the user clicks the left nav while already on this page).
  // navigate("/forecastreview") in Layout always pushes a new entry.
  // Skip the filters refetch when coming from a row click — ForecastAdjustments
  // already loaded them, and refetching clears the store mid-seed causing races.
  useEffect(() => {
    const navState = location.state as AdjustmentRowNavState | null;
    if (!navState?.fromAdjustmentRow) {
      // Normal nav (left-nav click, direct URL, etc.) — reset the seed guard,
      // clear the adjustment name breadcrumb, and fetch fresh filter data.
      seededFromNavRef.current = false;
      setNavAdjustmentName(null);
      getAllFiltersData();
    }
    dispatch(forecastInsightsActions.clearApprovalDetails());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  // When navigating here from an Adjustment Name row click, seed metric,
  // frequency, and dimensions directly from the resolved navigation state.
  // dim_id is resolved from dimension_hierarchy if already loaded (it will be,
  // since ForecastAdjustments fetched filters before navigating).
  // Sets seededFromNavRef so the downstream [frequencyOptions/metrics/
  // dimension_hierarchy] effects do not overwrite these values.
  useEffect(() => {
    const navState = location.state as AdjustmentRowNavState | null;
    if (!navState?.fromAdjustmentRow) return;

    seededFromNavRef.current = true;
    // Reset the chart guard so the chart effect fires for this navigation even
    // if the same selectedForecast object was previously loaded.
    chartLoadedForForecast.current = null;
    // Show the adjustment name as the last breadcrumb.
    setNavAdjustmentName(navState.adjustmentName ?? null);

    if (navState.metric) {
      setSelctedMetric(navState.metric);
    }
    if (navState.frequencyId != null) {
      setFrequency(navState.frequencyId);
    }
    if (navState.dimensions.length > 0) {
      // Resolve dim_id from the hierarchy tree that was already fetched by
      // ForecastAdjustments before navigation. Falls back to null if the
      // hierarchy isn't loaded yet (the hierarchy effect will re-seed later).
      const resolved = navState.dimensions.map((d) => ({
        dim_id: dimension_hierarchy?.length
          ? findDimIdByLevelId(d.dim_level_id, dimension_hierarchy)
          : null,
        dim_level_id: d.dim_level_id,
      }));
      setSelectedDimensions(resolved);
      setDefaultDimensions(resolved);
      // Mark dimensions initialised so the hierarchy effect does not re-seed.
      hasInitialized.current = true;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);


  useEffect(() => {
    if (forecastSummary) {
      setMeterChartData(
        buildMeterChartConfig(forecastSummary, theme?.theme as any),
      );
    }
  }, [forecastSummary, theme?.theme]);

  useEffect(() => {
    // Skip when values were already seeded from an adjustment row navigation.
    if (seededFromNavRef.current) return;
    if (frequencyOptions?.length > 0) {
      if (selectedPageFrequency) {
        setFrequency(selectedPageFrequency);
        return;
      }
      // Pre-select frequency from a navigated adjustment row (forecast_frequency string)
      if (selectedForecast?.frequency) {
        const adjFreq = frequencyOptions.find(
          (obj: Frequency) =>
            obj.frequency_name?.toLowerCase().startsWith(
              selectedForecast.frequency.toLowerCase(),
            ) ||
            selectedForecast.frequency
              .toLowerCase()
              .startsWith(obj.frequency_name?.toLowerCase()),
        );
        if (adjFreq) {
          setFrequency(adjFreq.frequency_id);
          return;
        }
      }
      // Prefer "month" frequency; fall back to the first available option
      const monthFreq = frequencyOptions.find(
        (obj: Frequency) => obj.frequency_name?.toLowerCase() === "month",
      );
      setFrequency(
        monthFreq ? monthFreq.frequency_id : frequencyOptions[0].frequency_id,
      );
    }
  }, [frequencyOptions, selectedForecast]);

  useEffect(() => {
    // Skip when values were already seeded from an adjustment row navigation.
    if (seededFromNavRef.current) return;
    if (metrics?.length > 0) {
      // Pre-select metric from an adjustment row navigation or overview page
      if (selectedForecast?.metric) {
        const metric = metrics?.filter(
          (obj: AvailableMetric) =>
            obj.metric_name?.toLowerCase() ==
            selectedForecast?.metric?.toLowerCase(),
        );
        if (metric?.length > 0) setSelctedMetric(metric[0]);
      }
      // Default metric as "Revenue"
      else {
        const metric = metrics.filter(
          (obj: any) => obj.metric_name?.toLowerCase() === "revenue",
        );
        if (metric?.length) setSelctedMetric(metric[0]);
      }
    }
  }, [metrics, selectedForecast]);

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
  }, [chartRef.current?.chart, metricChartData]);

  // Function to find dim_id for a given dim_level_id
  const findDimIdByLevelId = (
    levelId: number,
    dimensionData: any[],
  ): number | null => {
    for (const dimension of dimensionData) {
      // Helper function to search recursively through tree
      const searchNode = (node: any): boolean => {
        if (node.id === levelId) {
          return true;
        }
        if (node.children && node.children.length > 0) {
          for (const child of node.children) {
            if (searchNode(child)) {
              return true;
            }
          }
        }
        return false;
      };

      // Search in this dimension's tree
      for (const rootNode of dimension.tree) {
        if (searchNode(rootNode)) {
          return dimension.dim_id;
        }
      }
    }
    return null;
  };

  // Auto-switch to the "Forecast adjustment" tab (index 1) whenever the user
  // navigates here from the Adjustments table via an Adjustment Name link.
  useEffect(() => {
    if (selectedForecast) {
      setActiveTabIndex(1);
    }
  }, [selectedForecast]);

  // Set default dimensions from overview page
  // Reset hasInitialized + chartLoadedForForecast whenever selectedForecast
  // changes — but only when NOT coming from a row-click nav, because in that
  // case the nav-state effect already correctly seeded all values.
  useEffect(() => {
    if (seededFromNavRef.current) return;
    hasInitialized.current = false;
    chartLoadedForForecast.current = null;
  }, [selectedForecast]);

  useEffect(() => {
    if (!dimension_hierarchy?.length) return;

    // Guard: run only once per selectedForecast value.
    // Also skips when the nav-state effect already seeded dimensions.
    if (hasInitialized.current) return;

    // Seed dimensions from an adjustment row navigation or from overview page.
    if (selectedForecast?.dimensionGrain?.length) {
      const dimensionGrains = selectedForecast.dimensionGrain.map(
        (obj: any) => {
          const dimId = findDimIdByLevelId(
            obj.dim_level_id,
            dimension_hierarchy,
          );
          return { dim_id: dimId, dim_level_id: obj.dim_level_id };
        },
      );
      setDefaultDimensions(dimensionGrains);
      setSelectedDimensions(dimensionGrains);
    } else {
      const dimensionGrains = dimension_hierarchy.map((dimension: any) => ({
        dim_id: dimension.dim_id,
        dim_level_id: dimension.tree[0]?.id,
      }));
      setDefaultDimensions(dimensionGrains);
      setSelectedDimensions(dimensionGrains);
    }

    hasInitialized.current = true;
  }, [dimension_hierarchy, selectedForecast]);

  // Fire the chart API call once all three filter values are ready.
  // Works for both flows:
  //   - Normal login → Forecast Review (selectedForecast is null)
  //   - Row-click nav from Forecast Adjustments (selectedForecast is set)
  // The guard uses a stable key so the chart re-fires when any filter changes
  // but does not double-fire within the same render cycle.
  useEffect(() => {
    if (!selectedMetric || !frequency || !selectedDimensions?.length) return;
    // Build a key that uniquely identifies the current filter combination.
    const key = `${selectedForecast?.metric ?? ""}-${frequency}-${selectedDimensions.map((d) => `${d.dim_id}:${d.dim_level_id}`).join(",")}`;
    if (chartLoadedForForecast.current === key) return;
    chartLoadedForForecast.current = key;

    dispatch(
      forecastInsightsActions.getMetricForecast({
        dimension_filters: selectedDimensions,
        frequency_id: frequency,
        include_actuals: true,
        include_budgets: true,
        include_confidence_intervals: true,
        include_forecast: true,
        include_goals: true,
        include_historical_forecast: true,
        metric_ids: [selectedMetric.metric_id],
      }),
    );
  }, [selectedForecast, selectedMetric, frequency, selectedDimensions]);

  //Get all filters data
  function getAllFiltersData() {
    dispatch(forecastInsightsActions.getForecastReviewFilters());
  }

  // Handle tree node selection
  const handleTreeSelection = (
    selectedDimensions: SelectedDimensionsType[],
  ) => {
    setSelectedDimensions(selectedDimensions);
  };

  //Loads chart data
  function loadMetricForecastData() {
    if (!selectedDimensions?.length) {
      dispatch(
        uiActions.showToast({
          toastMessage: "Please select dimensions to proceed further!",
          toastType: "error",
          redirectTo: null,
        }),
      );
      return;
    }

    const payload = {
      dimension_filters: selectedDimensions,
      frequency_id: frequency,
      include_actuals: true,
      include_budgets: true,
      include_confidence_intervals: true,
      include_forecast: true,
      include_goals: true,
      include_historical_forecast: true,
      metric_ids: [selectedMetric?.metric_id],
    };
    dispatch(forecastInsightsActions.getMetricForecast(payload));
  }

  //Loads multiple metrics forecast data
  const loadMultipleMetricsForecastData = () => {
    const metricIdsToComnpare = metricsToCompare?.map((obj) => obj.metric_id);

    const payload = {
      dimension_filters: selectedDimensions,
      frequency_id: frequency,
      include_actuals: true,
      include_budgets: false,
      include_confidence_intervals: true,
      include_forecast: true,
      include_goals: false,
      include_historical_forecast: true,
      metric_ids: metricIdsToComnpare,
    };

    dispatch(forecastInsightsActions.getMultipleMetricsForecast(payload));
  };

  // Returns true only when metric_unit is Currency AND first actual value ≥ 1,000,000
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

  //Prepare metric chart data
  function prepareMetricLineChartDataset(
    timeSeries: TimeSeriesData,
    scale: boolean,
  ) {
    const chartData = [] as any;
    // Keep dev's scaleValue (supports currency toggle) + our parseUTC fix
    // (prevents UTC vs local-time tooltip/x-axis mismatch for users west of UTC).
    const scaleValue = (value: number) =>
      scale ? Number((value / 1000000).toFixed(2)) : value;
    const parseUTC = (dateStr: string) => new Date(`${dateStr}T00:00:00Z`);

    if (timeSeries?.actuals?.length) {
      timeSeries.actuals.forEach((item: any) => {
        chartData.push({
          group: "Actuals",
          date: parseUTC(item.date),
          value: scaleValue(item.value),
        });
      });
    }

    if (timeSeries?.actuals?.length && timeSeries.forecast?.length) {
      const lastActual = timeSeries.actuals[timeSeries.actuals.length - 1];
      chartData.push({
        group: "Future Forecast",
        date: parseUTC(lastActual.date),
        value: scaleValue(lastActual.value),
      });
    }

    if (timeSeries.historical_forecast?.length) {
      timeSeries.historical_forecast.forEach((item: any) => {
        chartData.push({
          group: "Historical Forecast",
          date: parseUTC(item.date),
          value: scaleValue(item.value),
        });
      });
    }

    if (timeSeries.forecast?.length) {
      timeSeries.forecast.forEach((item: any) => {
        chartData.push({
          group: "Future Forecast",
          date: parseUTC(item.date),
          value: scaleValue(item.value),
        });
      });
    }

    if (timeSeries.goals?.length) {
      timeSeries.goals.forEach((item: any) => {
        chartData.push({
          group: "Goal",
          date: parseUTC(item.date),
          value: scaleValue(item.value),
        });
      });
    }

    if (timeSeries.budgets?.length) {
      timeSeries.budgets.forEach((item: any) => {
        chartData.push({
          group: "Budget",
          date: parseUTC(item.date),
          value: scaleValue(item.value),
        });
      });
    }

    return chartData;
  }

  function getMetricChartThresholds(timeSeries: TimeSeriesData) {
    const minDate = findMinDateFromActuals(timeSeries);
    const maxDate = findMaxDateFromActuals(timeSeries);

    if (!minDate || !maxDate) {
      return null;
    }

    return [
      {
        value: new Date(`${minDate}T00:00:00Z`),
        fillColor: "#bcbcbc",
      },
      {
        value: new Date(`${maxDate}T00:00:00Z`),
        fillColor: "#bcbcbc",
      },
    ];
  }

  function getMetricChartDomainDates(timeSeries: TimeSeriesData) {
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

    if (allDates.length === 0) {
      return null;
    }

    const sortedDates = allDates.sort();
    return [
      new Date(`${sortedDates[0]}T00:00:00Z`),
      new Date(`${sortedDates[sortedDates.length - 1]}T00:00:00Z`),
    ];
  }

  function findMinDateFromActuals(timeSeries: TimeSeriesData) {
    if (!timeSeries?.actuals?.length) {
      return null;
    }

    // Sort the raw date strings directly — no Date parsing needed for comparison
    const sortedDates = [...timeSeries.actuals].map((item) => item.date).sort();

    return sortedDates[0] ?? null;
  }

  function findMaxDateFromActuals(timeSeries: TimeSeriesData) {
    if (!timeSeries?.actuals?.length) {
      return null;
    }

    const sortedDates = [...timeSeries.actuals].map((item) => item.date).sort();

    return sortedDates[sortedDates.length - 1] ?? null;
  }

  // Resolve display label for a dim_level_id by searching the hierarchy tree
  const getDimLevelLabel = (levelId: number): string => {
    const searchNode = (node: any): string | null => {
      if (node.id === levelId)
        return node.name ?? node.label ?? String(levelId);
      for (const child of node.children || []) {
        const found = searchNode(child);
        if (found) return found;
      }
      return null;
    };
    for (const dim of dimension_hierarchy) {
      for (const root of dim.tree || []) {
        const label = searchNode(root);
        if (label) return label;
      }
    }
    return String(levelId);
  };

  // Open modal — seed draft state from current committed values
  const openFilterModal = () => {
    if (showFilterModal) {
      setShowFilterModal(false);
    } else {
      setDraftMetric(selectedMetric);
      setDraftFrequency(frequency);
      setDraftDimensions(selectedDimensions);
      seedDimIds.current = new Set(
        selectedDimensions
          .filter((d) => d.dim_id !== null)
          .map((d) => d.dim_id as number),
      );
      setShowFilterModal(true);
    }
  };

  // Apply filter — just commit state; useEffect fires the API with fresh values
  const applyFilterModal = () => {
    if (draftMetric) setSelctedMetric(draftMetric);
    if (draftFrequency) setFrequency(draftFrequency as number);
    setSelectedDimensions(draftDimensions);
    setShowFilterModal(false);
  };

  // Disable Apply when any dimension that had a selection was cleared
  const draftDimIds = new Set(
    draftDimensions
      .filter((d) => d.dim_id !== null)
      .map((d) => d.dim_id as number),
  );
  const applyDisabled = [...seedDimIds.current].some(
    (id) => !draftDimIds.has(id),
  );

  const handleTabChange = ({ selectedIndex }: any) => {
    setActiveTabIndex(selectedIndex);
  };

  return (
    <div
      className={`f-review-component ${openChatSection ? "chat-opened" : null}`}
    >
      <Tabs selectedIndex={activeTabIndex} onChange={handleTabChange}>
        <PageHeader>
          <PageHeaderBreadcrumbBar border>
            <PageHeaderBreadcrumbOverflow
              renderOverflowBreadcrumb={(hiddenItems) => (
                <BreadcrumbItem data-offset>
                  <OverflowMenu
                    size="sm"
                    aria-label="More breadcrumbs"
                    menuOptionsClass={isDark ? "cds--g100" : "cds--g10"}
                    renderIcon={() => (
                      <span className="breadcrumb-overflow-trigger">...</span>
                    )}
                  >
                    {hiddenItems.map((item, i) => (
                      <OverflowMenuItem
                        key={i}
                        itemText={item.textContent?.trim() ?? ""}
                        onClick={() =>
                          navigate(
                            item.querySelector("a")?.getAttribute("href") ??
                              "/forecastinsights",
                          )
                        }
                      />
                    ))}
                  </OverflowMenu>
                </BreadcrumbItem>
              )}
            >
              <BreadcrumbItem href="/forecastinsights">Home</BreadcrumbItem>
              {navAdjustmentName ? (
                // Row-click nav: Home / Forecast Adjustments / Forecast Review
                <BreadcrumbItem href="/forecastadjustments">
                  Forecast Adjustments
                </BreadcrumbItem>
              ) : (
                // Normal nav from overview: existing overview breadcrumbs
                <>
                  {selectedForecast && selectedOverviewOption && (
                    <BreadcrumbItem href="/forecastoverview">
                      {selectedOverviewOption?.label}
                    </BreadcrumbItem>
                  )}
                  {selectedForecast && selectedOverviewOption && (
                    <BreadcrumbItem href="/forecastoverview">
                      {selectedOverviewOption?.option?.label}
                    </BreadcrumbItem>
                  )}
                </>
              )}
              <PageHeaderTitleBreadcrumb data-fixed>
                Forecast Review
              </PageHeaderTitleBreadcrumb>
            </PageHeaderBreadcrumbOverflow>
          </PageHeaderBreadcrumbBar>
          <PageHeaderContent title={"undefined"}>
            <Grid narrow className="page-header-content-grid">
              <Column lg={16} md={8} sm={4} className="starter-text">
                <div className="page-title-row">
                  <p className="page-title">Forecast Review</p>
                  <Tooltip
                    label="Review and analyze forecast accuracy, reliability metrics, and performance indicators to ensure data-driven decision-making."
                    align="bottom"
                  >
                    <Help size={20} />
                  </Tooltip>
                  <div className="header-actions">
                    <ForecastApprovalFlow
                      approvalState={approvalState}
                      selectedDimensions={selectedDimensions}
                      frequency={frequency}
                      selectedMetric={selectedMetric}
                    />
                  </div>
                </div>
              </Column>
            </Grid>

            {/* Filter summary bar + flyout anchor */}
            <div className="filter-flyout-anchor" ref={flyoutRef}>
              <div className="filter-summary-bar">
                <div className="filter-summary-chips">
                  {selectedMetric && (
                    <span className="filter-summary-group">
                      <span className="filter-summary-label">Metric:</span>
                      <Tag type="outline" size="sm">
                        {selectedMetric.metric_name}
                      </Tag>
                    </span>
                  )}
                  {frequencyOptions?.length > 0 && frequency && (
                    <span className="filter-summary-group">
                      <span className="filter-summary-label">Frequency:</span>
                      <Tag type="outline" size="sm">
                        {frequencyOptions.find(
                          (f: Frequency) => f.frequency_id === frequency,
                        )?.frequency_name ?? ""}
                      </Tag>
                    </span>
                  )}
                  {dimension_hierarchy?.length > 0 &&
                    selectedDimensions.length > 0 && (
                      <span className="filter-summary-group filter-summary-group--last">
                        <span className="filter-summary-label">
                          Dimensions:
                        </span>
                        <div className="dim-tagset-wrapper">
                          <div className="dim-tagset">
                            {selectedDimensions.slice(0, 2).map((d) => (
                              <Tag
                                key={d.dim_level_id}
                                type="outline"
                                size="sm"
                              >
                                {getDimLevelLabel(d.dim_level_id)}
                              </Tag>
                            ))}
                            {selectedDimensions.length > 2 && (
                              <Tooltip
                                label={selectedDimensions
                                  .slice(2)
                                  .map((d) => getDimLevelLabel(d.dim_level_id))
                                  .join(", ")}
                                align="bottom"
                              >
                                <button
                                  type="button"
                                  className="cds--tooltip__trigger dim-overflow-trigger"
                                  aria-label={`${selectedDimensions.length - 2} more dimensions`}
                                >
                                  <Tag type="gray" size="sm">
                                    +{selectedDimensions.length - 2}
                                  </Tag>
                                </button>
                              </Tooltip>
                            )}
                          </div>
                        </div>
                      </span>
                    )}
                  <div
                    className={`modify-btn-wrapper${showFilterModal ? " flyout-open" : ""}`}
                  >
                    <Button
                      kind="ghost"
                      size="sm"
                      renderIcon={SettingsAdjust}
                      onClick={openFilterModal}
                    >
                      Modify selection
                    </Button>

                    {showFilterModal && (
                      <div className="filter-flyout">
                        <div className="filter-flyout-header">
                          <p className="filter-flyout-title">Filter</p>
                        </div>
                        <div className="filter-flyout-body">
                          <ReviewFilters
                            metrics={metrics}
                            selectedMetric={draftMetric}
                            handleMetricChange={(item) => setDraftMetric(item)}
                            frequencyOptions={frequencyOptions}
                            frequency={draftFrequency}
                            setFrequency={(val) => setDraftFrequency(val)}
                            dimension_hierarchy={dimension_hierarchy}
                            handleTreeSelection={(dims) =>
                              setDraftDimensions(dims)
                            }
                            applyFilter={() => {}}
                            metricsToCompare={metricsToCompare}
                            setMetricsToCompare={setMetricsToCompare}
                            isCompareTab={false}
                            selectedDimensions={draftDimensions}
                            defaultDimensions={draftDimensions}
                            filtersLoading={filtersLoading}
                            inFlyout={true}
                          />
                        </div>
                        <div className="filter-flyout-footer">
                          <Button
                            kind="secondary"
                            size="md"
                            onClick={() => setShowFilterModal(false)}
                          >
                            Cancel
                          </Button>
                          <Button
                            kind="primary"
                            size="md"
                            onClick={applyFilterModal}
                            disabled={applyDisabled}
                          >
                            Apply
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <div className="filter-summary-actions">
                  <div className="ci-toggle-row">
                    <Toggle
                      id="confidence-interval-toggle"
                      labelText="Confidence Interval"
                      hideLabel
                      labelA=""
                      labelB=""
                      toggled={showConfidenceInterval}
                      disabled={!metricChartData}
                      onToggle={(checked: boolean) =>
                        setShowConfidenceInterval(checked)
                      }
                      size="sm"
                    />
                  </div>
                </div>
              </div>
              <div className="actions-for-small-screen">
                <div
                  className={`modify-btn-wrapper${showFilterModal ? " flyout-open" : ""}`}
                >
                  <Button
                    kind="ghost"
                    size="sm"
                    renderIcon={SettingsAdjust}
                    onClick={openFilterModal}
                  >
                    Modify selection
                  </Button>

                  {showFilterModal && (
                    <div className="filter-flyout">
                      <div className="filter-flyout-header">
                        <p className="filter-flyout-title">Filter</p>
                      </div>
                      <div className="filter-flyout-body">
                        <ReviewFilters
                          metrics={metrics}
                          selectedMetric={draftMetric}
                          handleMetricChange={(item) => setDraftMetric(item)}
                          frequencyOptions={frequencyOptions}
                          frequency={draftFrequency}
                          setFrequency={(val) => setDraftFrequency(val)}
                          dimension_hierarchy={dimension_hierarchy}
                          handleTreeSelection={(dims) =>
                            setDraftDimensions(dims)
                          }
                          applyFilter={() => {}}
                          metricsToCompare={metricsToCompare}
                          setMetricsToCompare={setMetricsToCompare}
                          isCompareTab={false}
                          selectedDimensions={draftDimensions}
                          defaultDimensions={draftDimensions}
                          filtersLoading={filtersLoading}
                          inFlyout={true}
                        />
                      </div>
                      <div className="filter-flyout-footer">
                        <Button
                          kind="secondary"
                          size="md"
                          onClick={() => setShowFilterModal(false)}
                        >
                          Cancel
                        </Button>
                        <Button
                          kind="primary"
                          size="md"
                          onClick={applyFilterModal}
                          disabled={applyDisabled}
                        >
                          Apply
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
                <div className="filter-summary-actions">
                  <div className="ci-toggle-row">
                    <Toggle
                      id="confidence-interval-toggle"
                      labelText="Confidence Interval"
                      hideLabel
                      labelA=""
                      labelB=""
                      toggled={showConfidenceInterval}
                      disabled={!metricChartData}
                      onToggle={(checked: boolean) =>
                        setShowConfidenceInterval(checked)
                      }
                      size="sm"
                    />
                  </div>
                </div>
              </div>
            </div>
            {/* end filter-flyout-anchor */}

            <Grid fullWidth className="tab-content-grid">
              <Column lg={16} md={8} sm={4}>
                {!showConfidenceInterval && metricChartData && (
                  <div
                    className="chart-container"
                    onDoubleClick={handleChartDoubleClick}
                  >
                    <LineChart
                      data={metricChartData}
                      options={metricChartOptions}
                      key={metricChartKey}
                      ref={chartRef}
                    ></LineChart>
                  </div>
                )}
                {showConfidenceInterval && (
                  <ConfidenceInterval
                    theme={theme}
                    combinedMetricForecast={combinedMetricForecast}
                    metricChartZoomOptions={metricChartZoomOptions}
                    activeTabIndex={activeTabIndex}
                    isQuarterly={isQuarterly}
                  />
                )}
              </Column>
            </Grid>
          </PageHeaderContent>

          {/* TabList lives inside the PageHeader via PageHeaderTabBar */}
          <PageHeaderTabBar scroller={<PageHeaderScrollButton label={""} />}>
            <TabList scrollDebounceWait={200} className="tab-list-desktop">
              <Tab>Performance review</Tab>
              <Tab>Forecast adjustment</Tab>
              <Tab>Scenario planning</Tab>
            </TabList>
            <div className="tab-dropdown-mobile">
              <Select
                id="tab-dropdown-mobile-select"
                labelText=""
                hideLabel
                value={String(activeTabIndex)}
                onChange={(e) => setActiveTabIndex(Number(e.target.value))}
              >
                <SelectItem value="0" text="Performance review" />
                <SelectItem value="1" text="Forecast adjustment" />
                <SelectItem value="2" text="Scenario planning" />
              </Select>
            </div>
          </PageHeaderTabBar>
        </PageHeader>

        {/* TabPanels live outside PageHeader, still inside Tabs */}
        <TabPanels>
          <TabPanel>
            <div className="coming-soon-tab-panel">
              <EmptyState
                illustration={isDark ? emptyStateDark : emptyStateLight}
                illustrationDescription="Coming soon illustration"
                subtitle={<>Coming soon..</>}
                title="Performance Review"
              />
            </div>
          </TabPanel>
          <TabPanel>
            <ForecastAdjustment
              selectedMetricName={selectedMetric?.metric_name}
              selectedMetricId={selectedMetric?.metric_id ?? null}
              selectedFrequency={frequency ?? null}
              dimensionGrainLabels={selectedDimensions.map((d) =>
                getDimLevelLabel(d.dim_level_id),
              )}
              selectedDimensions={selectedDimensions}
            />
          </TabPanel>
          <TabPanel>
            <div className="coming-soon-tab-panel">
              <EmptyState
                illustration={isDark ? emptyStateDark : emptyStateLight}
                illustrationDescription="Coming soon illustration"
                subtitle={<>Coming soon..</>}
                title="Scenario Planning"
              />
            </div>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>
  );
};

export default ForecastReview;
