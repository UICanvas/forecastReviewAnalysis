import {
  BreadcrumbItem,
  Button,
  Column,
  Grid,
  OverflowMenu,
  OverflowMenuItem,
} from "@carbon/react";
import { PageHeader } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeader";
import { PageHeaderBreadcrumbBar } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderBreadcrumbBar";
import { PageHeaderBreadcrumbOverflow } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderBreadcrumbOverflow";
import { PageHeaderContent } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderContent";
import { PageHeaderTitleBreadcrumb } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderTitleBreadcrumb";
import {
  useContext,
  useEffect,
  useRef,
  useState,
  useMemo,
  useCallback,
} from "react";
import { ThemeContext } from "../../contexts/ThemeContext";
import { useNavigate, useLocation } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import type {
  AvailableMetric,
  Frequency,
  ForecastAdjustment,
  StateType,
} from "../../types/globalTypes";
import { forecastInsightsActions } from "../../features/forecastInsightsSlice";
import { forecastAdjustmentsActions } from "../../features/forecastAdjustmentsSlice";
import AdjustmentsTable from "./adjustments-table/AdjustmentsTable";
import AdjustmentsFilters from "./adjustments-filter/AdjustmentsFilters";
import "./ForecastAdjustments.scss";

interface SelectedDimensionsType {
  dim_id: number | null;
  dim_level_id: number;
}

interface FilterDraft {
  metric: AvailableMetric | null;
  frequency: number | null;
  dimensions: SelectedDimensionsType[];
}

// Each active filter becomes one tag in the bar below the toolbar
export interface FilterTag {
  key: string; // unique key, e.g. "metric" | "frequency" | "dim-<levelId>"
  label: string; // displayed as "Field: Value"
}

const ForecastAdjustments = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const themeContext = useContext(ThemeContext);
  const isDark =
    themeContext?.theme === "g100" ||
    themeContext?.theme === "g90" ||
    (themeContext?.theme as string) === "dark";
  const menuThemeClass = isDark ? "cds--g100" : "cds--g10";

  // ── Table data ──────────────────────────────────────────────────────────
  const forecastAdjustments = useSelector((state: StateType) => {
    const val = state.forecastAdjustments?.forecastAdjustments;
    return Array.isArray(val) ? val : [];
  });
  const forecastAdjustmentsLoading = useSelector(
    (state: StateType) => state.forecastAdjustments.forecastAdjustmentsLoading,
  );

  // ── Filter data (same API/store slice as Forecast Review) ───────────────
  const filtersLoading = useSelector(
    (state: StateType) => state.forecastInsights.forecastReviewFiltersLoading,
  );
  const metrics =
    useSelector(
      (state: StateType) =>
        state.forecastInsights.forecastReviewFilters?.available_metrics,
    ) || [];
  const frequencyOptions =
    useSelector(
      (state: StateType) =>
        state.forecastInsights.forecastReviewFilters?.available_frequencies,
    ) || [];
  const dimension_hierarchy =
    useSelector(
      (state: StateType) =>
        state.forecastInsights.forecastReviewFilters?.dimension_hierarchy,
    ) || [];

  // ── Flyout state ────────────────────────────────────────────────────────
  const [showFilterFlyout, setShowFilterFlyout] = useState(false);
  // Ref covers the whole table section so outside-click works correctly
  const tableContainerRef = useRef<HTMLDivElement>(null);

  // Draft — staged values while flyout is open
  const [draft, setDraft] = useState<FilterDraft>(() => {
    const navigationState = window.history.state?.usr as FilterDraft | undefined;

    return {
      metric: navigationState?.metric ?? null,
      frequency: navigationState?.frequency ?? null,
      dimensions: navigationState?.dimensions ?? [],
    };
  });

  // Committed — applied to the table
  const [appliedMetric, setAppliedMetric] = useState<AvailableMetric | null>(
    draft.metric,
  );
  const [appliedFrequency, setAppliedFrequency] = useState<number | null>(
    draft.frequency,
  );
  const [appliedDimensions, setAppliedDimensions] = useState<
    SelectedDimensionsType[]
  >(draft.dimensions);

  // ── Close flyout on outside click ───────────────────────────────────────
  useEffect(() => {
    if (!showFilterFlyout) return;
    const handler = (e: MouseEvent) => {
      if (
        tableContainerRef.current &&
        !tableContainerRef.current.contains(e.target as Node)
      ) {
        setShowFilterFlyout(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showFilterFlyout]);

  // ── Fetch data — re-runs on every navigation to this route.
  // location.key is unique per history entry (unlike pathname, which stays the
  // same when the user clicks the left nav while already on this page).
  // navigate("/forecastadjustments") in Layout always pushes a new entry.
  useEffect(() => {
    dispatch(forecastAdjustmentsActions.getForecastAdjustments({}));
    dispatch(forecastInsightsActions.getForecastReviewFilters());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  // ── Flyout open: seed draft from committed values ───────────────────────
  const openFilterFlyout = () => {
    if (showFilterFlyout) {
      setShowFilterFlyout(false);
      return;
    }
    setDraft({
      metric: appliedMetric,
      frequency: appliedFrequency,
      dimensions: appliedDimensions,
    });
    setShowFilterFlyout(true);
  };

  const cancelFilter = () => setShowFilterFlyout(false);

  const applyFilter = () => {
    setAppliedMetric(draft.metric);
    setAppliedFrequency(draft.frequency);
    setAppliedDimensions(draft.dimensions);
    setShowFilterFlyout(false);
  };

  // ── Active filter count (for badge on button) ───────────────────────────
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (appliedMetric) count++;
    if (appliedFrequency) count++;
    if (appliedDimensions.length > 0) count++;
    return count;
  }, [appliedMetric, appliedFrequency, appliedDimensions]);

  // ── Derive dim_level_ids from committed dimension selection ─────────────
  const appliedDimLevelIds = useMemo(
    () => appliedDimensions.map((d) => d.dim_level_id),
    [appliedDimensions],
  );

  // ── Map frequency ID → display name (e.g. "Monthly") for row filtering ──
  const appliedFrequencyName = useMemo(() => {
    if (!appliedFrequency) return null;
    const f = frequencyOptions.find(
      (o: Frequency) => o.frequency_id === appliedFrequency,
    );
    return f ? f.frequency_name : null;
  }, [appliedFrequency, frequencyOptions]);

  // ── Resolve a dim_level_id to its display name via the hierarchy tree ───
  const getDimLevelLabel = useCallback(
    (levelId: number): string => {
      const searchNode = (node: any): string | null => {
        if (node.id === levelId) return node.name;
        for (const child of node.children ?? []) {
          const found = searchNode(child);
          if (found) return found;
        }
        return null;
      };
      for (const dim of dimension_hierarchy) {
        for (const root of dim.tree ?? []) {
          const label = searchNode(root);
          if (label) return label;
        }
      }
      return String(levelId);
    },
    [dimension_hierarchy],
  );

  // ── Resolve a dim_level_id to the dimension type name (e.g. "Geography") ─
  const getDimTypeName = useCallback(
    (levelId: number): string => {
      const searchNode = (node: any): boolean => {
        if (node.id === levelId) return true;
        for (const child of node.children ?? []) {
          if (searchNode(child)) return true;
        }
        return false;
      };
      for (const dim of dimension_hierarchy) {
        for (const root of dim.tree ?? []) {
          if (searchNode(root)) return dim.dim_name;
        }
      }
      return "Dimension grain";
    },
    [dimension_hierarchy],
  );

  // ── Build the tag list from committed filter values ─────────────────────
  const filterTags: FilterTag[] = useMemo(() => {
    const tags: FilterTag[] = [];
    if (appliedMetric) {
      tags.push({
        key: "metric",
        label: `Metric: ${appliedMetric.metric_name}`,
      });
    }
    if (appliedFrequency && appliedFrequencyName) {
      tags.push({
        key: "frequency",
        label: `Frequency: ${appliedFrequencyName}`,
      });
    }
    appliedDimensions.forEach((d) => {
      tags.push({
        key: `dim-${d.dim_level_id}`,
        label: `${getDimTypeName(d.dim_level_id)}: ${getDimLevelLabel(d.dim_level_id)}`,
      });
    });
    return tags;
  }, [
    appliedMetric,
    appliedFrequency,
    appliedFrequencyName,
    appliedDimensions,
    getDimLevelLabel,
    getDimTypeName,
  ]);

  // ── Remove a single tag ─────────────────────────────────────────────────
  const removeFilterTag = useCallback((key: string) => {
    if (key === "metric") setAppliedMetric(null);
    else if (key === "frequency") setAppliedFrequency(null);
    else if (key.startsWith("dim-")) {
      const levelId = Number(key.replace("dim-", ""));
      setAppliedDimensions((prev) =>
        prev.filter((d) => d.dim_level_id !== levelId),
      );
    }
  }, []);

  // ── Clear all filters ───────────────────────────────────────────────────
  const clearAllFilters = useCallback(() => {
    setAppliedMetric(null);
    setAppliedFrequency(null);
    setAppliedDimensions([]);
  }, []);

  // ── Flyout JSX passed as a render prop so it sits inside the anchor div ─
  const filterFlyout = showFilterFlyout ? (
    <div className="adj-filter-flyout">
      <div className="adj-filter-flyout__header">
        <p className="adj-filter-flyout__title">Filter</p>
      </div>
      <div className="adj-filter-flyout__body">
        <AdjustmentsFilters
          metrics={metrics}
          selectedMetric={draft.metric}
          handleMetricChange={(item) =>
            setDraft((prev) => ({ ...prev, metric: item }))
          }
          frequencyOptions={frequencyOptions}
          frequency={draft.frequency}
          setFrequency={(val) =>
            setDraft((prev) => ({ ...prev, frequency: val }))
          }
          dimension_hierarchy={dimension_hierarchy}
          handleTreeSelection={(dims) =>
            setDraft((prev) => ({ ...prev, dimensions: dims }))
          }
          applyFilter={() => {}}
          selectedDimensions={draft.dimensions}
          defaultDimensions={draft.dimensions}
          filtersLoading={filtersLoading}
        />
      </div>
      <div className="adj-filter-flyout__footer">
        <Button kind="secondary" size="md" onClick={cancelFilter}>
          Cancel
        </Button>
        <Button kind="primary" size="md" onClick={applyFilter}>
          Apply
        </Button>
      </div>
    </div>
  ) : null;

  return (
    <div className="f-adjustments-component">
      <PageHeader>
        <PageHeaderBreadcrumbBar border>
          <PageHeaderBreadcrumbOverflow
            renderOverflowBreadcrumb={(hiddenItems) => (
              <BreadcrumbItem data-offset>
                <OverflowMenu
                  size="sm"
                  aria-label="More breadcrumbs"
                  menuOptionsClass={menuThemeClass}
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
            <PageHeaderTitleBreadcrumb data-fixed>
              Forecast Adjustments
            </PageHeaderTitleBreadcrumb>
          </PageHeaderBreadcrumbOverflow>
        </PageHeaderBreadcrumbBar>
        <PageHeaderContent
          title={`Forecast Adjustments (${forecastAdjustments?.length ?? 0})`}
        >
          <Grid narrow className="page-header-content-grid">
            <Column lg={16} md={8} sm={4} className="starter-text">
              <p className="desc">
                Monitor forecast adjustments here to refine your predictions.
              </p>
            </Column>
          </Grid>
        </PageHeaderContent>
      </PageHeader>

      {/* tableContainerRef catches outside-clicks to close the flyout */}
      <div ref={tableContainerRef}>
        <AdjustmentsTable
          adjustments={forecastAdjustments ?? []}
          isLoading={forecastAdjustmentsLoading}
          filterOpen={showFilterFlyout}
          onFilterClick={openFilterFlyout}
          activeFilterCount={activeFilterCount}
          appliedMetric={appliedMetric?.metric_name ?? null}
          appliedFrequency={appliedFrequencyName}
          appliedDimLevelIds={appliedDimLevelIds}
          filterFlyout={filterFlyout}
          filterTags={filterTags}
          onRemoveFilterTag={removeFilterTag}
          onClearAllFilters={clearAllFilters}
          isDark={isDark}
          menuThemeClass={menuThemeClass}
          onNavigateToForecastReview={(row?: ForecastAdjustment) => {
            if (row) {
              // Resolve metric and frequency objects from the already-loaded
              // filter options — avoids relying on cascading useEffect timing.
              const matchedMetric = (metrics as AvailableMetric[]).find(
                (m) => m.metric_name?.toLowerCase() === row.forecast_metric?.toLowerCase()
              );
              const matchedFrequency = (frequencyOptions as Frequency[]).find(
                (f) =>
                  f.frequency_name?.toLowerCase().startsWith(row.forecast_frequency?.toLowerCase()) ||
                  row.forecast_frequency?.toLowerCase().startsWith(f.frequency_name?.toLowerCase())
              );

              // dim_id will be resolved in ForecastReview from dimension_hierarchy;
              // passing dim_level_id only is sufficient for the nav-state seeding effect.
              const dimensionGrain = row.dimension_grains.map((g) => ({
                dim_id: null,
                dim_level_id: g.dim_level_id,
              }));

              // Keep Redux in sync for breadcrumb / other consumers
              dispatch(
                forecastInsightsActions.setSelectedForecast({
                  metric: row.forecast_metric,
                  frequency: row.forecast_frequency,
                  dimensionGrain,
                }),
              );

              // Pass fully-resolved filter values via navigation state so
              // ForecastReview seeds metric, frequency, and dimensions immediately,
              // then fires the chart API once dim_id is resolved from hierarchy.
              navigate("/forecastreview", {
                state: {
                  fromAdjustmentRow: true,
                  metric: matchedMetric ?? null,
                  frequencyId: matchedFrequency?.frequency_id ?? null,
                  dimensions: dimensionGrain,
                  adjustmentName: row.adjustment_name,
                },
              });
            } else {
              navigate("/forecastreview");
            }
          }}
        />
      </div>
    </div>
  );
};

export default ForecastAdjustments;
