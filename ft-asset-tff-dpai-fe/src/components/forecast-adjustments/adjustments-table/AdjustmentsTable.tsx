import {
  useState,
  useEffect,
  useMemo,
  useRef,
  useLayoutEffect,
  useCallback,
  type ReactNode,
} from "react";
import {
  Button,
  DataTableSkeleton,
  Link,
  OverflowMenu,
  OverflowMenuItem,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  TableToolbar,
  TableToolbarContent,
  TableToolbarSearch,
  Tag,
  Toggletip,
  ToggletipButton,
  ToggletipContent,
} from "@carbon/react";
import type { FilterTag } from "../ForecastAdjustments";
import {
  ArrowRight,
  CheckmarkOutline,
  CircleDash,
  Delete,
  Edit,
  Filter,
} from "@carbon/icons-react";
import { useDispatch } from "react-redux";
import { forecastAdjustmentsActions } from "../../../features/forecastAdjustmentsSlice";
import type { ForecastAdjustment } from "../../../types/globalTypes";
import DuplicateAdjustmentModal from "../modals/DuplicateAdjustmentModal";
import ConfirmModal from "../../modals/ConfirmModal";
import DimensionGrains from "../../forecast-overview/dimension-grains/DimensionGrains";
import emptyStateDark from "../../../assets/images/empty_state_illustrations/dark-theme.png";
import emptyStateLight from "../../../assets/images/empty_state_illustrations/light-theme.png";
import "./AdjustmentsTable.scss";

const COLOR_PALETTE = [
  "blue",
  "green",
  "purple",
  "cyan",
  "magenta",
  "teal",
  "red",
  "orange",
  "yellow",
  "warm-gray",
  "cool-gray",
  "brown",
  "gray",
  "high-contrast",
  "support-error",
  "support-warning",
];

interface Props {
  adjustments: ForecastAdjustment[];
  isLoading?: boolean;
  filterOpen?: boolean;
  onFilterClick?: () => void;
  activeFilterCount?: number;
  appliedMetric?: string | null;
  appliedFrequency?: string | null;
  appliedDimLevelIds?: number[];
  filterFlyout?: ReactNode;
  filterTags?: FilterTag[];
  onRemoveFilterTag?: (key: string) => void;
  onClearAllFilters?: () => void;
  isDark?: boolean;
  menuThemeClass?: string;
  onNavigateToForecastReview?: (row?: ForecastAdjustment) => void;
}

// ── Resize-aware filter tag bar ──────────────────────────────────────────────
const OVERFLOW_BTN_WIDTH = 48; // px reserved for the "+N" badge
const TAG_GAP = 8; // matches $spacing-03 gap

interface FilterTagsBarProps {
  filterTags: FilterTag[];
  onRemoveFilterTag?: (key: string) => void;
  onClearAllFilters?: () => void;
}

const FilterTagsBar = ({
  filterTags,
  onRemoveFilterTag,
  onClearAllFilters,
}: FilterTagsBarProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [visibleCount, setVisibleCount] = useState<number>(filterTags.length);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 672);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 671px)");
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const recalculate = useCallback(() => {
    const container = containerRef.current;
    const measure = measureRef.current;
    if (!container || !measure) return;

    // Available width minus the "Clear filters" button (approx 80px) and gap
    const availableWidth = container.clientWidth - 96;
    const tagEls = Array.from(
      measure.querySelectorAll<HTMLElement>(".adj-measure-tag"),
    );

    let usedWidth = 0;
    let count = 0;

    for (let i = 0; i < tagEls.length; i++) {
      const tagWidth = tagEls[i].offsetWidth + (i > 0 ? TAG_GAP : 0);
      const isLast = i === tagEls.length - 1;
      const needed = isLast
        ? usedWidth + tagWidth
        : usedWidth + tagWidth + OVERFLOW_BTN_WIDTH + TAG_GAP;

      if (needed <= availableWidth) {
        usedWidth += tagWidth;
        count++;
      } else {
        break;
      }
    }

    setVisibleCount(count === tagEls.length ? tagEls.length : count);
  }, [filterTags]);

  useLayoutEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver(() => recalculate());
    observer.observe(containerRef.current);
    recalculate();
    return () => observer.disconnect();
  }, [recalculate]);

  const visibleTags = filterTags.slice(0, visibleCount);
  const hiddenTags = filterTags.slice(visibleCount);

  return (
    <div className="adj-filter-tags-bar" ref={containerRef}>
      {/* Hidden measurement layer */}
      <div
        className="adj-filter-tags-bar__measure"
        ref={measureRef}
        aria-hidden
      >
        {filterTags.map((tag) => (
          <Tag
            key={tag.key}
            type="cool-gray"
            size="md"
            filter
            className="adj-measure-tag"
          >
            {tag.label}
          </Tag>
        ))}
      </div>

      {/* Visible tags */}
      {visibleTags.map((tag) => (
        <Tag
          key={tag.key}
          type="cool-gray"
          size="md"
          filter
          onClose={() => onRemoveFilterTag?.(tag.key)}
          title={`Remove filter: ${tag.label}`}
        >
          {tag.label}
        </Tag>
      ))}

      {/* Overflow +N badge */}
      {hiddenTags.length > 0 && (
        <Toggletip
          align={isMobile ? "bottom" : "left"}
          className="adj-overflow-popover-tip"
        >
          <ToggletipButton
            className="adj-overflow-badge"
            label={`${hiddenTags.length} more filters`}
          >
            +{hiddenTags.length}
          </ToggletipButton>
          <ToggletipContent>
            <div className="adj-overflow-popover">
              {hiddenTags.map((tag) => (
                <Tag
                  key={tag.key}
                  type="cool-gray"
                  size="md"
                  filter
                  onClose={() => onRemoveFilterTag?.(tag.key)}
                  title={`Remove filter: ${tag.label}`}
                >
                  {tag.label}
                </Tag>
              ))}
            </div>
          </ToggletipContent>
        </Toggletip>
      )}

      <button
        type="button"
        className="adj-clear-filters-btn"
        onClick={onClearAllFilters}
      >
        Clear filters
      </button>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<
  ForecastAdjustment["status"],
  { icon: React.ElementType; type: "green" | "gray" | "blue" }
> = {
  Applied: { icon: CheckmarkOutline, type: "green" },
  Draft: { icon: Edit, type: "gray" },
  "Not started": { icon: CircleDash, type: "gray" },
};

const StatusTag = ({ status }: { status: ForecastAdjustment["status"] }) => {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG["Not started"];
  return (
    <Tag type={cfg.type} renderIcon={cfg.icon} size="md">
      {status}
    </Tag>
  );
};

const COLUMNS: {
  key: string;
  header: string;
  sortable: boolean;
}[] = [
  { key: "adjustment_name", header: "Adjustment Name", sortable: true },
  { key: "forecast_metric", header: "Forecast Metric", sortable: true },
  { key: "forecast_frequency", header: "Forecast Frequency", sortable: true },
  { key: "dimension_grains", header: "Dimension grains", sortable: false },
  { key: "status", header: "Status", sortable: false },
  { key: "last_updated", header: "Last Updated", sortable: true },
  { key: "forecast_value", header: "Forecast Value", sortable: true },
  { key: "forecast_unit", header: "Forecast Unit", sortable: true },
  {
    key: "reason_of_adjustment",
    header: "Reason of adjustment",
    sortable: true,
  },
  { key: "adjusted_by", header: "Adjusted By", sortable: true },
  { key: "actions", header: "", sortable: false },
];

const AdjustmentsTable = ({
  adjustments,
  isLoading = false,
  filterOpen = false,
  onFilterClick,
  activeFilterCount = 0,
  appliedMetric,
  appliedFrequency,
  appliedDimLevelIds = [],
  isDark = false,
  menuThemeClass = "cds--g10",
  filterFlyout,
  filterTags = [],
  onRemoveFilterTag,
  onClearAllFilters,
  onNavigateToForecastReview,
}: Props) => {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"ASC" | "DESC">("ASC");

  // ── Duplicate modal state ────────────────────────────────────────────────
  const [duplicateModalOpen, setDuplicateModalOpen] = useState(false);
  const [duplicateRow, setDuplicateRow] = useState<ForecastAdjustment | null>(
    null,
  );

  // ── Apply confirm modal state ────────────────────────────────────────────
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [applyRow, setApplyRow] = useState<ForecastAdjustment | null>(null);

  // ── Delete confirm modal state ───────────────────────────────────────────
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteRow, setDeleteRow] = useState<ForecastAdjustment | null>(null);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "ASC" ? "DESC" : "ASC"));
    } else {
      setSortKey(key);
      setSortDir("ASC");
    }
    setPage(1);
  };

  // Build colorMap from unique dim_names found in the data itself
  const safeAdjustments = Array.isArray(adjustments) ? adjustments : [];
  const colorMap = useMemo(() => {
    const uniqueDimNames = Array.from(
      new Set(
        safeAdjustments.flatMap((a) => a.dimension_grains.map((g) => g.dim_name)),
      ),
    );
    const map: Record<string, string> = {};
    uniqueDimNames.forEach((name, index) => {
      map[name] = COLOR_PALETTE[index % COLOR_PALETTE.length];
    });
    return map;
  }, [adjustments]);

  const filtered = useMemo(() => {
    let result = safeAdjustments;

    // Text search
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (a) =>
          a.adjustment_name.toLowerCase().includes(q) ||
          a.forecast_metric.toLowerCase().includes(q) ||
          a.forecast_frequency.toLowerCase().includes(q) ||
          a.adjusted_by.toLowerCase().includes(q) ||
          a.status.toLowerCase().includes(q) ||
          a.forecast_unit?.toLowerCase().includes(q) ||
          a.dimension_grains.some((g) =>
            g.dim_level_value.toLowerCase().includes(q),
          ) ||
          (a.reason_of_adjustment ?? a.reason_for_adjustment ?? "").toLowerCase().includes(q),
      );
    }

    // Metric filter — case-insensitive match against forecast_metric
    if (appliedMetric) {
      const metricLower = appliedMetric.toLowerCase();
      result = result.filter(
        (a) => a.forecast_metric.toLowerCase() === metricLower,
      );
    }

    // Frequency filter — flexible match: exact or prefix (handles "Month"/"Monthly", "Year"/"Yearly", etc.)
    if (appliedFrequency) {
      const freqLower = appliedFrequency.toLowerCase();
      result = result.filter((a) => {
        const rowFreq = a.forecast_frequency.toLowerCase();
        return rowFreq === freqLower || freqLower.startsWith(rowFreq) || rowFreq.startsWith(freqLower);
      });
    }

    // Dimension filter — keep rows that contain ALL selected dim_level_ids
    if (appliedDimLevelIds.length > 0) {
      result = result.filter((a) => {
        const rowLevelIds = a.dimension_grains.map((g) => g.dim_level_id);
        return appliedDimLevelIds.every((id) => rowLevelIds.includes(id));
      });
    }

    // Sort
    if (sortKey) {
      result = [...result].sort((a, b) => {
        const aVal = (a as any)[sortKey] ?? "";
        const bVal = (b as any)[sortKey] ?? "";
        const cmp =
          typeof aVal === "number" && typeof bVal === "number"
            ? aVal - bVal
            : String(aVal).localeCompare(String(bVal));
        return sortDir === "ASC" ? cmp : -cmp;
      });
    }

    return result;
  }, [
    adjustments,
    search,
    sortKey,
    sortDir,
    appliedMetric,
    appliedFrequency,
    appliedDimLevelIds,
  ]);

  const totalItems = filtered.length;
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  // ── Row action handlers (dummy — wire to API when ready) ────────────────
  const handleApplyAdjustment = (row: ForecastAdjustment) => {
    setApplyRow(row);
    setApplyModalOpen(true);
  };

  const handleApplyConfirm = () => {
    console.log("Apply confirmed:", applyRow?.forecast_id);
    setApplyModalOpen(false);
    setApplyRow(null);
  };

  const handleDuplicateAdjustment = (row: ForecastAdjustment) => {
    setDuplicateRow(row);
    setDuplicateModalOpen(true);
  };

  const dispatch = useDispatch();

  const handleDuplicateSave = (name: string, reason: string) => {
    if (!duplicateRow) return;

    // Assign a negative temporary id so the optimistic row is identifiable
    // and never collides with a real forecast_id (which is always positive).
    const tempId = -Date.now();
    const today = new Date().toLocaleDateString("en-US", {
      month: "2-digit",
      day: "2-digit",
      year: "numeric",
    });

    const optimisticRow: ForecastAdjustment = {
      ...duplicateRow,
      forecast_id: tempId,
      adjustment_name: name,
      reason_for_adjustment: reason,
      reason_of_adjustment: reason,
      status: "Draft",
      last_updated: today,
    };

    dispatch(
      forecastAdjustmentsActions.duplicateAdjustment({
        optimisticRow,
        sourceForecastId: duplicateRow.forecast_id,
        adjustmentName: name,
        reasonForAdjustment: reason,
      }),
    );

    setDuplicateModalOpen(false);
    setDuplicateRow(null);
  };

  const handleDeleteAdjustment = (row: ForecastAdjustment) => {
    setDeleteRow(row);
    setDeleteModalOpen(true);
  };

  const handleDeleteConfirm = () => {
    if (!deleteRow) return;

    dispatch(
      forecastAdjustmentsActions.deleteAdjustment({
        forecastId: deleteRow.forecast_id,
        originalRow: deleteRow,
      }),
    );

    setDeleteModalOpen(false);
    setDeleteRow(null);
  };

  if (isLoading) {
    return (
      <div className="adjustments-table">
        <DataTableSkeleton
          columnCount={COLUMNS.length}
          rowCount={pageSize}
          showHeader={false}
          showToolbar
        />
      </div>
    );
  }

  return (
    <div className="adjustments-table">
      <TableContainer>
        <TableToolbar>
          <TableToolbarContent>
            <TableToolbarSearch
              placeholder="Search input text"
              value={search}
              onChange={(_e, value) => {
                setSearch(value ?? "");
                setPage(1);
              }}
              persistent
            />
            {/* Filter button anchors the flyout via position:relative wrapper */}
            <div className="adj-filter-anchor">
              <Button
                kind="secondary"
                size="lg"
                renderIcon={Filter}
                iconDescription="Filter"
                className={filterOpen ? "adj-filter-btn--open" : ""}
                onClick={onFilterClick}
              >
                Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
              </Button>
              {filterFlyout}
            </div>
          </TableToolbarContent>
        </TableToolbar>

        {/* ── Active filter tag bar ── */}
        {filterTags.length > 0 && (
          <FilterTagsBar
            filterTags={filterTags}
            onRemoveFilterTag={onRemoveFilterTag}
            onClearAllFilters={onClearAllFilters}
          />
        )}

        <Table size="lg" useZebraStyles={false}>
          <TableHead>
            <TableRow>
              {COLUMNS.map((col) => (
                <TableHeader
                  key={col.key}
                  isSortable={col.sortable}
                  isSortHeader={sortKey === col.key}
                  sortDirection={sortKey === col.key ? sortDir : "NONE"}
                  onClick={() => col.sortable && handleSort(col.key)}
                >
                  {col.header}
                </TableHeader>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {pageRows.length > 0 ? (
              pageRows.map((row, idx) => (
                <TableRow key={`${row.forecast_id}-${idx}`}>
                  <TableCell>
                    <Link
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigateToForecastReview?.(row);
                      }}
                    >
                      {row.adjustment_name}
                    </Link>
                  </TableCell>
                  <TableCell>{row.forecast_metric}</TableCell>
                  <TableCell>{row.forecast_frequency}</TableCell>
                  <TableCell>
                    <DimensionGrains
                      dimensionGrain={row.dimension_grains}
                      colorMap={colorMap}
                    />
                  </TableCell>
                  <TableCell>
                    <StatusTag status={row.status} />
                  </TableCell>
                  <TableCell>{row.last_updated}</TableCell>
                  <TableCell>
                    {row.forecast_value != null
                      ? row.forecast_value.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })
                      : "—"}
                  </TableCell>
                  <TableCell>{row.forecast_unit}</TableCell>
                  <TableCell
                    className="adj-reason"
                    title={row.reason_of_adjustment ?? row.reason_for_adjustment ?? ""}
                  >
                    {row.reason_of_adjustment ?? row.reason_for_adjustment ?? ""}
                  </TableCell>
                  <TableCell>{row.adjusted_by}</TableCell>
                  <TableCell
                    className="adj-overflow-cell"
                    data-floating-menu-container
                  >
                    <OverflowMenu
                      size="sm"
                      flipped
                      aria-label="Row actions"
                      selectorPrimaryFocus=""
                      menuOptionsClass={menuThemeClass}
                    >
                      <OverflowMenuItem
                        itemText="Apply Adjustments"
                        disabled={row.status === "Applied"}
                        onClick={() => handleApplyAdjustment(row)}
                      />
                      <OverflowMenuItem
                        itemText="Duplicate"
                        onClick={() => handleDuplicateAdjustment(row)}
                      />
                      <OverflowMenuItem
                        itemText={
                          <div className="adj-menu-item-delete">
                            <div>Delete</div>
                            <Delete size={16} />
                          </div>
                        }
                        hasDivider
                        isDelete
                        onClick={() => handleDeleteAdjustment(row)}
                      />
                    </OverflowMenu>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={COLUMNS.length} className="adj-empty-cell">
                  <div className="adj-empty-state">
                    <img
                      src={isDark ? emptyStateDark : emptyStateLight}
                      alt="No forecast adjustments"
                      className="adj-empty-state__img"
                    />
                    <p className="adj-empty-state__title">
                      No forecast adjustments available to display.
                    </p>
                    <p className="adj-empty-state__subtitle">
                      Visit the forecast review page to add adjustments.
                    </p>
                    <Button
                      kind="primary"
                      size="md"
                      renderIcon={ArrowRight}
                      onClick={() => onNavigateToForecastReview?.()}
                    >
                      Forecast review
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {pageRows.length > 0 && (
          <Pagination
            totalItems={totalItems}
            pageSize={pageSize}
            pageSizes={[10, 25, 50]}
            page={page}
            onChange={({ page: p, pageSize: ps }) => {
              setPage(p);
              setPageSize(ps);
            }}
          />
        )}
      </TableContainer>

      {applyModalOpen && applyRow && (
        <ConfirmModal
          modalHeading="Apply adjustments?"
          primaryButtonText="Apply"
          secondaryButtonText="Cancel"
          danger={false}
          onRequestSubmit={handleApplyConfirm}
          onRequestClose={() => {
            setApplyModalOpen(false);
            setApplyRow(null);
          }}
        >
          <p>
            Are you sure you want to apply the{" "}
            <strong>{applyRow.adjustment_name}</strong> adjustments?
          </p>
        </ConfirmModal>
      )}

      {deleteModalOpen && deleteRow && (
        <ConfirmModal
          modalHeading="Delete Adjustment"
          primaryButtonText="Delete"
          secondaryButtonText="Cancel"
          onRequestSubmit={handleDeleteConfirm}
          onRequestClose={() => {
            setDeleteModalOpen(false);
            setDeleteRow(null);
          }}
        >
          <p>
            Are you sure you want to delete{" "}
            <strong>{deleteRow.adjustment_name}</strong>? This action cannot be
            undone.
          </p>
        </ConfirmModal>
      )}

      {duplicateRow && (
        <DuplicateAdjustmentModal
          open={duplicateModalOpen}
          adjustmentName={`${duplicateRow.adjustment_name} Copy`}
          reasonOfAdjustment={duplicateRow.reason_of_adjustment ?? duplicateRow.reason_for_adjustment ?? ""}
          existingNames={adjustments.map((a) => a.adjustment_name)}
          onClose={() => {
            setDuplicateModalOpen(false);
            setDuplicateRow(null);
          }}
          onSave={handleDuplicateSave}
        />
      )}
    </div>
  );
};

export default AdjustmentsTable;
