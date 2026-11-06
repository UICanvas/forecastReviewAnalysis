import React, { useState, useMemo, useEffect, useRef } from "react";
import { Button, Dropdown, PaginationNav, Tag, Tile, Tooltip } from "@carbon/react";
import {
  Bookmark,
  BookmarkFilled,
  CircleFill,
  DiamondFill,
  ArrowRight,
  View,
  TriangleSolid,
  Filter,
  Grid as GridIcon,
  List,
  ArrowsVertical,
  SortAscending,
  SortDescending,
} from "@carbon/icons-react";
import { useDispatch, useSelector } from "react-redux";
import type { AvailableMetric, Frequency, Reliability, StateType } from "../../types/globalTypes";
import { forecastInsightsActions } from "../../features/forecastInsightsSlice";
import ReviewFilters from "../forecast-review/review-filters/ReviewFilters";
import "./ForecastCardView.scss";

// ── Constants ─────────────────────────────────────────────────────────────────

const PAGE_SIZE = 12; // 4 columns × 3 rows

const STATUS_FILTER_OPTIONS = ["All status", "Critical", "Strained", "Healthy"];

// ── Dummy fallback data (24 cards = 2 pages) ─────────────────────────────────

const DUMMY_CARDS: Reliability[] = [
  { id: 1,  label: "Expense", status: "Critical", count: 3453,  percentage_change: "25%" },
  { id: 2,  label: "Expense", status: "Critical", count: 4460,  percentage_change: "25%" },
  { id: 3,  label: "Expense", status: "Cautious", count: 14600, percentage_change: "25%" },
  { id: 4,  label: "Expense", status: "Cautious", count: 3453,  percentage_change: "25%" },
  { id: 5,  label: "Expense", status: "Critical", count: 4460,  percentage_change: "25%" },
  { id: 6,  label: "Expense", status: "Stable",   count: 14600, percentage_change: "25%" },
  { id: 7,  label: "Expense", status: "Stable",   count: 3453,  percentage_change: "25%" },
  { id: 8,  label: "Expense", status: "Critical", count: 4460,  percentage_change: "25%" },
  { id: 9,  label: "Expense", status: "Critical", count: 3453,  percentage_change: "25%" },
  { id: 10, label: "Expense", status: "Cautious", count: 4460,  percentage_change: "25%" },
  { id: 11, label: "Expense", status: "Cautious", count: 14600, percentage_change: "25%" },
  { id: 12, label: "Expense", status: "Critical", count: 3453,  percentage_change: "25%" },
  { id: 13, label: "Revenue", status: "Stable",   count: 5200,  percentage_change: "18%" },
  { id: 14, label: "Revenue", status: "Cautious", count: 8900,  percentage_change: "32%" },
  { id: 15, label: "Revenue", status: "Critical", count: 2100,  percentage_change: "45%" },
  { id: 16, label: "Revenue", status: "Stable",   count: 11200, percentage_change: "12%" },
  { id: 17, label: "Revenue", status: "Critical", count: 6700,  percentage_change: "28%" },
  { id: 18, label: "Revenue", status: "Cautious", count: 9300,  percentage_change: "21%" },
  { id: 19, label: "Revenue", status: "Stable",   count: 4100,  percentage_change: "15%" },
  { id: 20, label: "Revenue", status: "Critical", count: 7800,  percentage_change: "38%" },
  { id: 21, label: "Revenue", status: "Cautious", count: 3900,  percentage_change: "22%" },
  { id: 22, label: "Revenue", status: "Stable",   count: 13400, percentage_change: "9%"  },
  { id: 23, label: "Revenue", status: "Critical", count: 5600,  percentage_change: "41%" },
  { id: 24, label: "Revenue", status: "Cautious", count: 7200,  percentage_change: "17%" },
];

const DUMMY_GRAINS = [
  { dim_level_value: "EMEA" },
  { dim_level_value: "FSS" },
  { dim_level_value: "NA" },
  { dim_level_value: "APAC" },
  { dim_level_value: "LATAM" },
  { dim_level_value: "MEA" },
];

const SUMMARY_TEXT =
  "Revenue growth is set to speed up next year due to higher demand and smart investments. Operating costs should level off as savings balance inflation. Profit margins will improve slightly thanks to better efficiency and product mix. Capital s...";

// ── Status helpers ────────────────────────────────────────────────────────────

const normaliseStatus = (status: string): "critical" | "cautious" | "stable" => {
  const s = status?.toLowerCase();
  if (s === "critical") return "critical";
  if (s === "cautious" || s === "review") return "cautious";
  return "stable";
};

const STATUS_LABEL: Record<string, string> = {
  critical: "Critical",
  cautious: "Strained",
  stable:   "Healthy",
};

const STATUS_ICON: Record<string, React.ReactElement> = {
  critical: <TriangleSolid size={20} className="fcv-card__status-icon fcv-card__status-icon--critical" />,
  cautious: <DiamondFill   size={20} className="fcv-card__status-icon fcv-card__status-icon--cautious" />,
  stable:   <CircleFill    size={20} className="fcv-card__status-icon fcv-card__status-icon--stable" />,
};

// ── Single card ───────────────────────────────────────────────────────────────

interface ForecastCardProps {
  item: Reliability;
  bookmarked: boolean;
  onToggleBookmark: (id: number) => void;
  onQuickView: (id: number) => void;
  onReviewForecast: (item: Reliability) => void;
}

const ForecastCard = ({
  item,
  bookmarked,
  onToggleBookmark,
  onQuickView,
  onReviewForecast,
}: ForecastCardProps) => {
  const status = normaliseStatus(item.status);
  const visibleGrains = DUMMY_GRAINS.slice(0, 2);
  const hiddenGrains  = DUMMY_GRAINS.slice(2);
  const hiddenLabel   = hiddenGrains.map((g) => g.dim_level_value).join(", ");

  return (
    <Tile className={`fcv-card fcv-card--${status}`}>

      {/* Header: health score + status (left), bookmark (right) */}
      <div className="fcv-card__header">
        <div className="fcv-card__header-left">
          <span className="fcv-card__health-score">
            Health score: {item.percentage_change?.replace(/^\+/, "") ?? "25%"}
          </span>
          <div className="fcv-card__status">
            {STATUS_ICON[status]}
            <span className="fcv-card__status-label">{STATUS_LABEL[status]}</span>
          </div>
        </div>
        <button
          className="fcv-card__bookmark"
          aria-label={bookmarked ? "Remove bookmark" : "Add bookmark"}
          onClick={() => onToggleBookmark(item.id)}
        >
          {bookmarked ? <BookmarkFilled size={16} /> : <Bookmark size={16} />}
        </button>
      </div>

      {/* Row 3: Metric | Dimension grain */}
      <div className="fcv-card__meta">
        <div className="fcv-card__meta-col fcv-card__meta-col--metric">
          <span className="fcv-card__meta-heading">Metric</span>
          <span className="fcv-card__meta-value">Expense</span>
        </div>
        <div className="fcv-card__meta-col fcv-card__meta-col--grain">
          <span className="fcv-card__meta-heading">Dimension grain</span>
          <div className="fcv-card__grains">
            {visibleGrains.map((g, i) => (
              <Tag key={i} type="blue" size="sm">{g.dim_level_value}</Tag>
            ))}
            {hiddenGrains.length > 0 && (
              <Tooltip label={hiddenLabel} align="bottom" autoAlign>
                <button
                  type="button"
                  className="fcv-card__overflow-btn"
                  aria-label={`${hiddenGrains.length} more dimensions`}
                >
                  +{hiddenGrains.length}
                </button>
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      {/* Row 4: Summary */}
      <div className="fcv-card__summary">
        <span className="fcv-card__meta-heading">Summary</span>
        <Tooltip label={SUMMARY_TEXT} align="bottom" autoAlign>
          <p className="fcv-card__summary-text">{SUMMARY_TEXT}</p>
        </Tooltip>
      </div>

      {/* Footer */}
      <div className="fcv-card__footer">
        <button className="fcv-card__action fcv-card__action--quick" onClick={() => onQuickView(item.id)}>
          Quick view
          <View size={16} />
        </button>
        <button className="fcv-card__action fcv-card__action--review" onClick={() => onReviewForecast(item)}>
          Review forecast
          <ArrowRight size={16} />
        </button>
      </div>
    </Tile>
  );
};

// ── Table row ─────────────────────────────────────────────────────────────────

interface ForecastTableRowProps {
  item: Reliability;
  onQuickView: (id: number) => void;
  onReviewForecast: (item: Reliability) => void;
}

const ForecastTableRow = ({ item, onQuickView, onReviewForecast }: ForecastTableRowProps) => {
  const status = normaliseStatus(item.status);
  const visibleGrains = DUMMY_GRAINS.slice(0, 2);
  const hiddenGrains  = DUMMY_GRAINS.slice(2);
  const hiddenLabel   = hiddenGrains.map((g) => g.dim_level_value).join(", ");

  return (
    <tr className="fcv-table__row">
      <td className="fcv-table__cell fcv-table__cell--status">
        <div className="fcv-table__status">
          {STATUS_ICON[status]}
          <span className="fcv-table__status-label">{STATUS_LABEL[status]}</span>
        </div>
      </td>
      <td className="fcv-table__cell fcv-table__cell--score">
        {item.percentage_change?.replace(/^\+/, "") ?? "25%"}
      </td>
      <td className="fcv-table__cell fcv-table__cell--metric">Expense</td>
      <td className="fcv-table__cell fcv-table__cell--grain">
        <div className="fcv-table__grains">
          {visibleGrains.map((g, i) => (
            <Tag key={i} type="blue" size="sm">{g.dim_level_value}</Tag>
          ))}
          {hiddenGrains.length > 0 && (
            <Tooltip label={hiddenLabel} align="bottom">
              <button
                type="button"
                className="cds--tooltip__trigger fcv-card__overflow-btn"
                aria-label={`${hiddenGrains.length} more dimensions`}
              >
                <Tag type="gray" size="sm">+{hiddenGrains.length}</Tag>
              </button>
            </Tooltip>
          )}
        </div>
      </td>
      <td className="fcv-table__cell fcv-table__cell--summary">
        <Tooltip label={SUMMARY_TEXT} align="bottom" autoAlign>
          <p className="fcv-table__summary-text">{SUMMARY_TEXT}</p>
        </Tooltip>
      </td>
      <td className="fcv-table__cell fcv-table__cell--actions">
        <button className="fcv-card__action fcv-card__action--quick" onClick={() => onQuickView(item.id)}>
          Quick view
          <View size={16} />
        </button>
      </td>
      <td className="fcv-table__cell fcv-table__cell--actions">
        <button className="fcv-card__action fcv-card__action--review" onClick={() => onReviewForecast(item)}>
          Review forecast
          <ArrowRight size={16} />
        </button>
      </td>
    </tr>
  );
};

// ── Skeleton card ─────────────────────────────────────────────────────────────

const CardSkeleton = () => (
  <div className="fcv-card fcv-card--skeleton">
    <div className="fcv-skeleton fcv-skeleton--sm" />
    <div className="fcv-skeleton fcv-skeleton--lg" />
    <div className="fcv-skeleton fcv-skeleton--md" />
    <div className="fcv-skeleton fcv-skeleton--xl" />
    <div className="fcv-skeleton fcv-skeleton--xl" />
    <div className="fcv-skeleton fcv-skeleton--xl" />
    <div className="fcv-skeleton-footer" />
  </div>
);

// ── ForecastCardView ──────────────────────────────────────────────────────────

const ForecastCardView = () => {
  const dispatch = useDispatch();

  const reliablities = useSelector(
    (state: StateType) => state.forecastInsights.reliablities,
  );

  // ── Filter flyout ───────────────────────────────────────────────────────────
  const metrics          = useSelector((state: StateType) => state.forecastInsights.forecastReviewFilters?.available_metrics ?? []);
  const frequencyOptions = useSelector((state: StateType) => state.forecastInsights.forecastReviewFilters?.available_frequencies ?? []);
  const dimension_hierarchy = useSelector((state: StateType) => state.forecastInsights.forecastReviewFilters?.dimension_hierarchy ?? []);
  const filtersLoading   = useSelector((state: StateType) => state.forecastInsights.forecastReviewFiltersLoading);

  const [showFilterFlyout,  setShowFilterFlyout]  = useState(false);
  const flyoutRef = useRef<HTMLDivElement>(null);
  const seedDimIds = useRef<Set<number>>(new Set());

  const [draftMetric,     setDraftMetric]     = useState<AvailableMetric | null>(null);
  const [draftFrequency,  setDraftFrequency]  = useState<number | null>(null);
  const [draftDimensions, setDraftDimensions] = useState<{ dim_id: number | null; dim_level_id: number }[]>([]);

  const [selectedMetric,     setSelectedMetric]     = useState<AvailableMetric | null>(null);
  const [selectedFrequency,  setSelectedFrequency]  = useState<number | null>(null);
  const [selectedDimensions, setSelectedDimensions] = useState<{ dim_id: number | null; dim_level_id: number }[]>([]);

  // Fetch filter data on mount if not already loaded
  useEffect(() => {
    if (!metrics.length) {
      dispatch(forecastInsightsActions.getForecastReviewFilters());
    }
  }, []);

  // Seed metric + frequency defaults when filter data arrives
  useEffect(() => {
    if (metrics.length && !selectedMetric) {
      setSelectedMetric(metrics[0]);
      setDraftMetric(metrics[0]);
    }
  }, [metrics]);

  useEffect(() => {
    if (frequencyOptions.length && !selectedFrequency) {
      setSelectedFrequency(frequencyOptions[0].frequency_id);
      setDraftFrequency(frequencyOptions[0].frequency_id);
    }
  }, [frequencyOptions]);

  // Close flyout on outside click
  useEffect(() => {
    if (!showFilterFlyout) return;
    const handler = (e: MouseEvent) => {
      if (flyoutRef.current && !flyoutRef.current.contains(e.target as Node)) {
        setShowFilterFlyout(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showFilterFlyout]);

  const openFilterFlyout = () => {
    if (showFilterFlyout) {
      setShowFilterFlyout(false);
    } else {
      setDraftMetric(selectedMetric);
      setDraftFrequency(selectedFrequency);
      setDraftDimensions(selectedDimensions);
      seedDimIds.current = new Set(
        selectedDimensions.filter((d) => d.dim_id !== null).map((d) => d.dim_id as number),
      );
      setShowFilterFlyout(true);
    }
  };

  const applyFilterFlyout = () => {
    if (draftMetric)    setSelectedMetric(draftMetric);
    if (draftFrequency) setSelectedFrequency(draftFrequency);
    setSelectedDimensions(draftDimensions);
    setShowFilterFlyout(false);
  };

  const draftDimIds = new Set(
    draftDimensions.filter((d) => d.dim_id !== null).map((d) => d.dim_id as number),
  );
  const applyDisabled = [...seedDimIds.current].some((id) => !draftDimIds.has(id));

  // ── Resolve dim_level_id → label from hierarchy tree ────────────────────────
  const resolveDimLabel = (dim_level_id: number): string => {
    for (const dim of dimension_hierarchy) {
      for (const level of dim.tree) {
        if (level.id === dim_level_id) return level.name;
        const child = level.children?.find((c) => c.id === dim_level_id);
        if (child) return child.name;
      }
    }
    return String(dim_level_id);
  };

  // ── Build active tag list ────────────────────────────────────────────────────
  const activeTags = useMemo(() => {
    const tags: { key: string; label: string; onClose?: () => void }[] = [];

    if (selectedMetric) {
      tags.push({
        key: `metric-${selectedMetric.metric_id}`,
        label: selectedMetric.metric_name,
      });
    }

    selectedDimensions.forEach((dim) => {
      const label = resolveDimLabel(dim.dim_level_id);
      tags.push({
        key: `dim-${dim.dim_level_id}`,
        label,
        onClose: () =>
          setSelectedDimensions((prev) =>
            prev.filter((d) => d.dim_level_id !== dim.dim_level_id),
          ),
      });
    });

    return tags;
  }, [selectedMetric, selectedDimensions, dimension_hierarchy]);

  // ── Card view state ─────────────────────────────────────────────────────────
  const [bookmarks,      setBookmarks]      = useState<Set<number>>(new Set());
  const [page,           setPage]           = useState(1);
  const [sortDir,        setSortDir]        = useState<null | "asc" | "desc">(null);
  const [statusFilter,   setStatusFilter]   = useState("All status");
  const [viewMode,       setViewMode]       = useState<"grid" | "list">("grid");

  // Use API data when available, fall back to dummy cards
  const allCards = reliablities.length > 0 ? reliablities : DUMMY_CARDS;

  // Client-side filter + sort + paginate
  const filtered = useMemo(() => {
    let result = [...allCards];
    if (statusFilter !== "All status") {
      const statusMap: Record<string, string> = {
        critical: "critical",
        strained: "cautious",
        healthy:  "stable",
      };
      const normFilter = statusMap[statusFilter.toLowerCase()] ?? statusFilter.toLowerCase();
      result = result.filter((c) => normaliseStatus(c.status) === normFilter);
    }
    if (sortDir === "asc") {
      result.sort((a, b) => (a.count ?? 0) - (b.count ?? 0));
    } else if (sortDir === "desc") {
      result.sort((a, b) => (b.count ?? 0) - (a.count ?? 0));
    }
    return result;
  }, [allCards, statusFilter, sortDir]);

  const totalItems  = filtered.length;
  const pageCards   = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handlePageChange = (newPage: number) => setPage(newPage);

  const handleToggleBookmark = (id: number) => {
    setBookmarks((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleQuickView = (_id: number) => { /* wire to flyout later */ };

  const handleReviewForecast = (item: Reliability) => {
    dispatch(
      forecastInsightsActions.setSelectedOverviewOption({
        option: item,
        label: "Forecast Reliability",
      }),
    );
  };

  return (
    <div className="forecast-card-view">

      {/* ── Toolbar ── */}
      <div className="forecast-card-view__toolbar">
        {/* Left: Filter button + flyout */}
        <div className="forecast-card-view__filter-wrapper" ref={flyoutRef}>
          <button
            className={`forecast-card-view__filter-btn${showFilterFlyout ? " forecast-card-view__filter-btn--active" : ""}`}
            onClick={openFilterFlyout}
          >
            Filter
            <Filter size={16} />
          </button>

          {showFilterFlyout && (
            <div className="forecast-card-view__filter-flyout">
              <div className="filter-flyout-header">
                <p className="filter-flyout-title">Filter</p>
              </div>
              <div className="filter-flyout-body">
                <ReviewFilters
                  metrics={metrics}
                  selectedMetric={draftMetric}
                  handleMetricChange={(item) => setDraftMetric(item)}
                  frequencyOptions={[]}
                  frequency={null}
                  setFrequency={() => {}}
                  dimension_hierarchy={dimension_hierarchy}
                  handleTreeSelection={(dims) => setDraftDimensions(dims)}
                  applyFilter={() => {}}
                  metricsToCompare={[]}
                  setMetricsToCompare={() => {}}
                  isCompareTab={false}
                  selectedDimensions={draftDimensions}
                  defaultDimensions={draftDimensions}
                  filtersLoading={filtersLoading}
                  inFlyout={true}
                />
              </div>
              <div className="filter-flyout-footer">
                <Button kind="secondary" size="md" onClick={() => setShowFilterFlyout(false)}>
                  Cancel
                </Button>
                <Button kind="primary" size="md" onClick={applyFilterFlyout} disabled={applyDisabled}>
                  Apply
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Active filter tags */}
        {activeTags.length > 0 && (
          <div className="forecast-card-view__tag-set">
            {activeTags.slice(0, 5).map((t) =>
              t.onClose ? (
                <Tag
                  key={t.key}
                  type="outline"
                  filter
                  onClose={t.onClose}
                  title={`Remove ${t.label}`}
                >
                  {t.label}
                </Tag>
              ) : (
                <Tag key={t.key} type="outline">
                  {t.label}
                </Tag>
              )
            )}
            {activeTags.length > 5 && (
              <span className="forecast-card-view__tag-overflow">
                +{activeTags.length - 5}
              </span>
            )}
          </div>
        )}

        {/* Right: sort + status + view toggle */}
        <div className="forecast-card-view__controls">
          <button
            className="forecast-card-view__sort-btn"
            aria-label="Toggle health score sort"
            onClick={() =>
              setSortDir((prev) =>
                prev === null ? "asc" : prev === "asc" ? "desc" : null,
              )
            }
          >
            Health score
            {sortDir === null  && <ArrowsVertical size={16} />}
            {sortDir === "asc" && <SortAscending  size={16} />}
            {sortDir === "desc" && <SortDescending size={16} />}
          </button>
          <Dropdown
            id="fcv-status"
            className="forecast-card-view__dropdown"
            label={statusFilter}
            items={STATUS_FILTER_OPTIONS}
            itemToString={(item) => item ?? ""}
            selectedItem={statusFilter}
            onChange={({ selectedItem }) => {
              setStatusFilter(selectedItem ?? "All status");
              setPage(1);
            }}
            size="sm"
            hideLabel
          />
          <div className="forecast-card-view__view-toggle">
            <button
              className={`forecast-card-view__view-btn${viewMode === "grid" ? " forecast-card-view__view-btn--active" : ""}`}
              aria-label="Grid view"
              onClick={() => setViewMode("grid")}
            >
              <GridIcon size={16} />
            </button>
            <button
              className={`forecast-card-view__view-btn${viewMode === "list" ? " forecast-card-view__view-btn--active" : ""}`}
              aria-label="List view"
              onClick={() => setViewMode("list")}
            >
              <List size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Card grid ── */}
      {viewMode === "grid" && (
        <div className="forecast-card-view__grid">
          {pageCards.length > 0
            ? pageCards.map((item) => (
                <ForecastCard
                  key={item.id}
                  item={item}
                  bookmarked={bookmarks.has(item.id)}
                  onToggleBookmark={handleToggleBookmark}
                  onQuickView={handleQuickView}
                  onReviewForecast={handleReviewForecast}
                />
              ))
            : Array.from({ length: PAGE_SIZE }).map((_, i) => <CardSkeleton key={i} />)
          }
        </div>
      )}

      {/* ── Table view ── */}
      {viewMode === "list" && (
        <div className="fcv-table-wrapper">
          <table className="fcv-table">
            <thead>
              <tr className="fcv-table__head-row">
                <th className="fcv-table__head">Status</th>
                <th className="fcv-table__head">Health score (%)</th>
                <th className="fcv-table__head">Metric</th>
                <th className="fcv-table__head">Dimension grain</th>
                <th className="fcv-table__head">Summary</th>
                <th className="fcv-table__head" colSpan={2}></th>
              </tr>
            </thead>
            <tbody>
              {pageCards.length > 0
                ? pageCards.map((item) => (
                    <ForecastTableRow
                      key={item.id}
                      item={item}
                      onQuickView={handleQuickView}
                      onReviewForecast={handleReviewForecast}
                    />
                  ))
                : Array.from({ length: PAGE_SIZE }).map((_, i) => (
                    <tr key={i} className="fcv-table__row">
                      {Array.from({ length: 7 }).map((__, j) => (
                        <td key={j} className="fcv-table__cell">
                          <div className="fcv-skeleton fcv-skeleton--xl" />
                        </td>
                      ))}
                    </tr>
                  ))
              }
            </tbody>
          </table>
        </div>
      )}

      {/* ── Pagination ── */}
      {totalItems > PAGE_SIZE && (
        <div className="forecast-card-view__pagination">
          <PaginationNav
            totalItems={Math.ceil(totalItems / PAGE_SIZE)}
            page={page - 1}
            itemsShown={5}
            onChange={(index) => handlePageChange(index + 1)}
          />
        </div>
      )}
    </div>
  );
};

export default ForecastCardView;
