import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { ThemeContext } from "../../../../contexts/ThemeContext";
import type { StateType } from "../../../../types/globalTypes";
import type {
  DimensionHierarchyResponse,
  DimPropFilter,
} from "../../../../types/globalTypes";
import {
  Button,
  DataTable,
  InlineLoading,
  InlineNotification,
  MenuButton,
  MenuItem,
  Modal,
  NumberInput,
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
  Toggle,
} from "@carbon/react";
import { Reset, Close, SettingsAdjust } from "@carbon/icons-react";
import AutoBalanceTooltip, { AUTO_BALANCE_MESSAGE_METRIC } from "../../../shared/AutoBalanceTooltip";
import NestedFilterableDropdown from "../../../shared/NestedFilterableDropdown";
import type { NestedFilterableDropdownItem } from "../../../shared/NestedFilterableDropdown";
import "../../../shared/NestedFilterableDropdown/_styles.scss";
import ImportExcelModal from "../../../shared/ImportExcelModal/ImportExcelModal";
import { downloadAsXlsx } from "../../../../Utilities/downloadXlsx";
import type {
  DimensionHierarchy as ApiDimensionHierarchy,
} from "../../../../types/globalTypes";
import { forecastAdjustmentsActions } from "../../../../features/forecastAdjustmentsSlice";
import "./DimensionHierarchy.scss";

interface SelectedDim {
  dim_id: number | null;
  dim_level_id: number;
}

// ── Constants ─────────────────────────────────────────────────────────────────
const PAGE_SIZES        = [15, 20, 25];
const DEFAULT_PAGE_SIZE = 15;

const DIM_ACTIONS = [
  { id: "import-excel",      label: "Import Excel sheet" },
  { id: "download-template", label: "Download blank template" },
  { id: "download-current",  label: "Download current values" },
];
const STEP = 1; // fixed step size for both propagation fields

// ── Helpers ───────────────────────────────────────────────────────────────────

interface NFDItem {
  id: string;
  label: string;
  // `category` is required to satisfy NestedFilterableDropdownItem's contract
  // (the shared dropdown types it as string, not string | undefined). We do
  // not use categorised grouping in this flyout, so callers pass "" and the
  // dropdown groups all items under a single anonymous section.
  category: string;
  parentId?: string;
  hasChildren?: boolean;
}

/** Flatten a dimension's tree into NestedFilterableDropdown items.
 *  Each node becomes an item; children reference their parent via parentId. */
function flattenDimTree(
  nodes: ApiDimensionHierarchy["tree"],
  parentId?: string,
  category: string = "",
): NFDItem[] {
  const result: NFDItem[] = [];
  nodes.forEach((node) => {
    const hasChildren = Boolean(node.children?.length);
    result.push({
      id: String(node.id),
      label: node.name,
      category,
      parentId,
      hasChildren,
    });
    if (hasChildren) {
      result.push(...flattenDimTree(node.children, String(node.id), category));
    }
  });
  return result;
}

/**
 * Find the sub-tree rooted at the node whose id === targetId.
 * Returns that node (with all its children) or null if not found.
 */
function findSubTree(
  nodes: ApiDimensionHierarchy["tree"],
  targetId: number,
): ApiDimensionHierarchy["tree"][0] | null {
  for (const node of nodes) {
    if (node.id === targetId) return node;
    if (node.children?.length) {
      const found = findSubTree(node.children as ApiDimensionHierarchy["tree"], targetId);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Enforce the antichain rule (FOR-030): a parent node cannot be selected if
 * any of its descendants are also selected — this prevents double-counting in
 * the share-of-selection math. When both an ancestor and a descendant are
 * selected, the more granular descendant wins and the ancestor is dropped.
 *
 * Returns a new array of selected ids with all offending ancestors removed.
 */
function applyAntichainRule(items: NFDItem[], selectedIds: string[]): string[] {
  if (selectedIds.length <= 1 || items.length === 0) return selectedIds;

  const idToParent = new Map<string, string | undefined>();
  for (const item of items) idToParent.set(item.id, item.parentId);

  const selectedSet = new Set(selectedIds);
  const ancestorsToDrop = new Set<string>();

  // For each selected id, walk up its ancestor chain and mark any selected
  // ancestor for removal. Keep the descendant — it is the more granular pick.
  for (const id of selectedIds) {
    let parentId = idToParent.get(id);
    while (parentId !== undefined) {
      if (selectedSet.has(parentId)) ancestorsToDrop.add(parentId);
      parentId = idToParent.get(parentId);
    }
  }

  if (ancestorsToDrop.size === 0) return selectedIds;
  return selectedIds.filter((id) => !ancestorsToDrop.has(id));
}

// ── Data model ────────────────────────────────────────────────────────────────
interface DimRow {
  /** key = dim_id, value = the leaf name for that dimension */
  dimValues: Record<number, string>;
  /** key = dim_id, value = dim_level_id for that cell (from API) */
  dimLevelIds: Record<number, number>;
  currentShare:   number;
  propagationPct: number;
  propagationUsd: number;
}

// ── Cent-level helpers (mirrors metricAdjustUtils internals) ─────────────────

function dimToCents(v: number): number { return Math.round(v * 100); }
function dimFromCents(v: number): number { return v / 100; }
function roundPct(v: number): number { return parseFloat(v.toFixed(2)); }
function roundUSD(v: number): number { return parseFloat(v.toFixed(2)); }

/**
 * Distribute `targetSum` (in cents) across `rawValues` using the largest-
 * remainder method so the result sums *exactly* to targetSum.
 * Mirrors metricAdjustUtils.distributeExactly.
 */
function dimDistributeExactly(rawValues: number[], targetSum: number): number[] {
  const rounded = rawValues.map((v) => Math.round(v));
  const roundedSum = rounded.reduce((s, v) => s + v, 0);
  const diff = targetSum - roundedSum;
  if (diff === 0) return rounded;

  const remainders = rawValues.map((v, index) => ({ index, remainder: v - Math.round(v) }));
  const sorted = diff > 0
    ? [...remainders].sort((a, b) => b.remainder - a.remainder)
    : [...remainders].sort((a, b) => a.remainder - b.remainder);

  const result = [...rounded];
  for (let step = 0; step < Math.abs(diff); step++) {
    result[sorted[step % sorted.length].index] += diff > 0 ? 1 : -1;
  }
  return result;
}

/**
 * Auto-balance path: update the edited row and redistribute siblings pro-rata
 * so the total propagationUsd always equals baseline (computedAmount).
 * Uses cent-level arithmetic to guarantee exact totals.
 */
function dimAutoBalanceSiblings(
  rows: DimRow[],
  changedIdx: number,
  field: "propagationPct" | "propagationUsd",
  newValue: number,
  baseline: number,
): DimRow[] {
  const baselineCents = dimToCents(baseline);

  const editedCents = field === "propagationUsd"
    ? dimToCents(newValue)
    : dimToCents((newValue / 100) * baseline);
  const editedPct  = baselineCents !== 0
    ? roundPct((editedCents / baselineCents) * 100)
    : 0;
  const editedUsd  = dimFromCents(editedCents);

  const siblings = rows.filter((_, i) => i !== changedIdx);
  if (siblings.length === 0) {
    return rows.map((r, i) =>
      i === changedIdx ? { ...r, propagationPct: editedPct, propagationUsd: editedUsd } : r,
    );
  }

  const remainingCents = baselineCents - editedCents;
  const currentSibSumCents = siblings.reduce((s, r) => s + dimToCents(r.propagationUsd), 0);
  const correctionCents    = remainingCents - currentSibSumCents;
  const sibAbsSumCents     = siblings.reduce((s, r) => s + Math.abs(dimToCents(r.propagationUsd)), 0);

  const rawSibCents = siblings.map((r) => {
    const cur    = dimToCents(r.propagationUsd);
    const weight = sibAbsSumCents === 0 ? 1 / siblings.length : Math.abs(cur) / sibAbsSumCents;
    return cur + weight * correctionCents;
  });

  const exactSibCents = dimDistributeExactly(rawSibCents, remainingCents);

  let sibIdx = 0;
  return rows.map((r, i) => {
    if (i === changedIdx) return { ...r, propagationPct: editedPct, propagationUsd: editedUsd };
    const cents = exactSibCents[sibIdx++];
    const usd   = dimFromCents(cents);
    const pct   = baselineCents !== 0 ? roundPct((cents / baselineCents) * 100) : 0;
    return { ...r, propagationUsd: usd, propagationPct: pct };
  });
}

/**
 * No-auto-balance path: update only the edited row, sync its paired field.
 */
function dimUpdateFieldWithSync(
  rows: DimRow[],
  changedIdx: number,
  field: "propagationPct" | "propagationUsd",
  newValue: number,
  baseline: number,
): DimRow[] {
  return rows.map((r, i) => {
    if (i !== changedIdx) return r;
    if (field === "propagationPct") {
      const pct = roundPct(newValue);
      return { ...r, propagationPct: pct, propagationUsd: roundUSD((pct / 100) * baseline) };
    }
    const usd = roundUSD(newValue);
    const pct = baseline !== 0 ? roundPct((usd / baseline) * 100) : r.propagationPct;
    return { ...r, propagationUsd: usd, propagationPct: pct };
  });
}

// ── Map API response rows → DimRow[] ─────────────────────────────────────────
function mapApiRowsToDimRows(
  apiRows: DimensionHierarchyResponse["rows"],
  selectionForecastTotal: number,
  computedAmount: number,
): DimRow[] {
  const n = apiRows.length;
  if (n === 0) return [];

  const total = selectionForecastTotal;

  const baseRows = apiRows.map((apiRow) => {
    const dimValues: Record<number, string>  = {};
    const dimLevelIds: Record<number, number> = {};
    apiRow.cells.forEach((cell) => {
      dimValues[cell.dim_id]   = cell.dim_level_value;
      dimLevelIds[cell.dim_id] = cell.dim_level_id;
    });

    const forecastVal = apiRow.forecast_value ?? 0;
    // Raw (pre-rounding) share in centi-percent units (×100 so LRM works on integers)
    const rawCentiPct = total !== 0 ? (forecastVal / total) * 10000 : 10000 / n;
    return { dimValues, dimLevelIds, rawCentiPct };
  });

  // ── Percentages: largest-remainder so sum == 10000 centi-percent (= 100%) ──
  const rawCentiPcts  = baseRows.map((r) => r.rawCentiPct);
  const exactCentiPct = dimDistributeExactly(rawCentiPcts, 10000);
  const pctValues     = exactCentiPct.map((cp) => cp / 100); // back to 2-dp percent

  // ── USD amounts: largest-remainder so sum == computedAmount exactly ──────
  let usdValues: number[];
  if (computedAmount !== 0) {
    const targetCents = dimToCents(computedAmount);
    const rawCents    = pctValues.map((pct) => (pct / 100) * targetCents);
    const exactCents  = dimDistributeExactly(rawCents, targetCents);
    usdValues = exactCents.map(dimFromCents);
  } else {
    usdValues = baseRows.map(() => 0);
  }

  return baseRows.map((r, i) => ({
    dimValues:      r.dimValues,
    dimLevelIds:    r.dimLevelIds,
    currentShare:   pctValues[i],
    propagationPct: pctValues[i],
    propagationUsd: usdValues[i],
  }));
}

// ── Component ─────────────────────────────────────────────────────────────────
interface DimensionHierarchyProps {
  computedAmount:         number;
  /** Tree data from forecastReviewFilters — used to populate flyout dropdowns */
  dimensionHierarchy:     ApiDimensionHierarchy[];
  /** API response from the dimension-hierarchy endpoint */
  dimensionHierarchyData: DimensionHierarchyResponse | null;
  /** True while forecastReviewFilters (tree / dropdown data) is loading.
   *  Renders the full-area spinner and unmounts the component. */
  filtersLoading:         boolean;
  /** True while the dimension-hierarchy rows API call is in-flight.
   *  Renders an inline spinner inside the table area; component stays mounted
   *  so flyout state (enabledDims, selections) is preserved. */
  dataLoading?:           boolean;
  /** Dimension selections from Forecast Review — used to scope each dropdown
   *  to only the selected node and its descendants. */
  selectedDimensions?: SelectedDim[];
  /** Metric id from the page-level filter — used to dispatch the
   *  dimension-hierarchy API call when Apply is clicked in the flyout. */
  metricId?:              number | null;
  /** Frequency id from the page-level filter — forwarded to the API. */
  frequencyId?:           number | null;
  /** Period start date id (from Period & Amount) — forwarded to the API so
   *  the dimension-hierarchy call is scoped to the selected forecast period. */
  periodStartDateId?:     number;
  /** Period end date id (from Period & Amount) — forwarded to the API. */
  periodEndDateId?:       number;
  /** Fired whenever the dimension propagation summary label changes. */
  onDimensionPropagationChange?: (label: string) => void;
  /**
   * Emits the section's validation state whenever the row sums (USD / %) drift
   * from the fixed baseline (or an auto-balance overflow occurs). Mirrors the
   * MetricHierarchy contract so the parent can gate Apply Adjustments uniformly.
   */
  onValidationChange?: (state: { isValid: boolean; message: string | null }) => void;
  /**
   * Registers this section's local reset function with the parent so the
   * page-wide Reset Adjustments button (FOR-044) can reset all three sections
   * at once. Mirrors PeriodAndAmount's onReset(fn) contract.
   */
  onRegisterReset?: (resetFn: () => void) => void;
  /**
   * Pre-populated data from a saved adjustment (Fetch Saved Adjustment endpoint).
   */
  savedData?: import("../../../../types/globalTypes").SavedDimensionHierarchy | null;
}

const DimensionHierarchy = ({
  computedAmount,
  dimensionHierarchy,
  dimensionHierarchyData,
  filtersLoading,
  dataLoading = false,
  selectedDimensions = [],
  metricId = null,
  frequencyId = null,
  periodStartDateId,
  periodEndDateId,
  onDimensionPropagationChange,
  onValidationChange,
  onRegisterReset,
  savedData,
}: DimensionHierarchyProps) => {
  const dispatch = useDispatch();

  // ── Theme ─────────────────────────────────────────────────────────────────
  const themeCtx = useContext(ThemeContext);
  const carbonThemeClass = themeCtx?.theme === "g10" ? "cds--g10" : "cds--g100";

  // ── Derive adjustment value column label + amount formatter ───────────────
  const combinedMetricForecast = useSelector(
    (state: StateType) => state.forecastInsights.combinedMetricForecast?.metrics,
  );
  const adjustmentLabel = useMemo(() => {
    const metric = combinedMetricForecast?.[0];
    if (!metric) return "Adjustment Amount";
    const { metric_unit } = metric;
    if (metric_unit === "Percentage") return "Adjustment Amount (%)";
    if (metric_unit === "Currency")   return "Adjustment Amount ($)";
    return "Adjustment Amount";
  }, [combinedMetricForecast]);

  const isCurrency   = adjustmentLabel.includes("($M)") || adjustmentLabel.includes("($)");
  const isPercentage = adjustmentLabel.includes("(%)");
  const fmtAmt = useMemo(
    () => (n: number) => {
      // Round to 2 dp before formatting so unrounded baseline values (e.g.
      // computedAmount = 83,485,268.759, derived from PeriodAndAmount's
      // `sumOfForecastValues × pct / 100`) never leak sub-cent noise into the
      // banner text. Cent-clean values (row USD) are unaffected by the round.
      const rounded = Math.round(n * 100) / 100;
      const formatted = rounded.toLocaleString("en-US");
      if (isCurrency)   return `$${formatted}`;
      if (isPercentage) return `${formatted}%`;
      return formatted;
    },
    [isCurrency, isPercentage],
  );

  // Sign of the root adjustment amount: +1 for positive/zero totals, -1 for negative.
  // Propagation % values are stored internally as positive fractions of the baseline envelope.
  // We apply this sign only in the display layer so the shown percentage matches
  // the direction of the adjustment total.
  const rootAmountSign = useMemo(() => {
    return computedAmount < 0 ? -1 : 1;
  }, [computedAmount]);

  // Keep a ref of the last dimension_filters string used so we can re-use it
  // when only page / dim_prop_filters change.
  const lastDimFiltersRef   = useRef<string>("");
  const lastDimPropFiltersRef = useRef<DimPropFilter[]>([]);

  // ── Dimension enable/disable (per-dim toggle in flyout) ──────────────────
  const [enabledDims, setEnabledDims] = useState<Map<number, boolean>>(new Map());

  // ── Filter flyout draft state ─────────────────────────────────────────────
  const [filterOpen,          setFilterOpen]          = useState(false);
  const [flyoutOpenUpward,    setFlyoutOpenUpward]    = useState(true);
  const [flyoutAlignRight,    setFlyoutAlignRight]    = useState(true);
  const [draftEnabledDims,    setDraftEnabledDims]    = useState<Map<number, boolean>>(new Map());
  const [draftSelectedValues, setDraftSelectedValues] = useState<Map<number, string[]>>(new Map());
  // Per-dim key that bumps whenever the antichain rule prunes ancestors from
  // that dim's selection. NestedFilterableDropdown is uncontrolled — bumping
  // the key forces it to re-mount with the pruned initialSelectedItems, so its
  // internal state (and the counter chip) match draftSelectedValues.
  const [dimDropdownKeys, setDimDropdownKeys] = useState<Map<number, number>>(new Map());
  const filterRef    = useRef<HTMLDivElement>(null);
  const modifyBtnRef = useRef<HTMLDivElement>(null);

  // ── Auto-balance state ────────────────────────────────────────────────────
  const [dimAutoBalance, setDimAutoBalance] = useState(true);
  const [draftValues,    setDraftValues]    = useState<Map<string, number>>(new Map());
  const activeInputKeyRef = useRef<string | null>(null);
  const [lastEditedIdx, setLastEditedIdx] = useState<number | null>(null);
  const [autoBalanceError, setAutoBalanceError] = useState<{
    idx: number;
    field: "propagationPct" | "propagationUsd";
    value: number;
  } | null>(null);

  // ── Table rows ────────────────────────────────────────────────────────────
  const [dimRows, setDimRows] = useState<DimRow[]>([]);

  // ── Search & pagination ───────────────────────────────────────────────────
  const [dimSearch,    setDimSearch]    = useState("");
  const [currentPage,  setCurrentPage]  = useState(1);
  const [pageSize,      setPageSize]     = useState(DEFAULT_PAGE_SIZE);

  // ── Active dims ───────────────────────────────────────────────────────────
  // When rows exist, derive from the dim_ids present in those rows (API drove
  // the exact breakdown).  When rows are empty (API failed / pending), fall
  // back to every dim that is currently enabled so the table columns and flyout
  // still reflect the user's selection rather than going blank.
  const activeDimIds = useMemo<Set<number>>(() => {
    if (dimRows.length > 0) {
      const ids = new Set<number>();
      dimRows.forEach((r) => Object.keys(r.dimValues).forEach((k) => ids.add(Number(k))));
      return ids;
    }
    // Fallback: use enabled dims
    const ids = new Set<number>();
    enabledDims.forEach((enabled, dimId) => { if (enabled) ids.add(dimId); });
    return ids;
  }, [dimRows, enabledDims]);

  const activeDims = useMemo(
    () => dimensionHierarchy.filter((d) => activeDimIds.has(d.dim_id)),
    [dimensionHierarchy, activeDimIds],
  );

  // ── Seed state from API response (dimensionHierarchyData) ─────────────────
  const lastApiDataRef = useRef<DimensionHierarchyResponse | null>(null);

  useEffect(() => {
    if (!dimensionHierarchyData) return;
    // Avoid re-seeding on the same data object
    if (dimensionHierarchyData === lastApiDataRef.current) return;
    lastApiDataRef.current = dimensionHierarchyData;

    // 1. Seed enabledDims from dim_prop_filters.is_enabled
    const initMap = new Map<number, boolean>();
    dimensionHierarchyData.dim_prop_filters.forEach((f) => {
      initMap.set(f.dim_id, f.is_enabled);
    });
    // Ensure all dims from the tree are represented (fallback: enabled)
    dimensionHierarchy.forEach((d) => {
      if (!initMap.has(d.dim_id)) initMap.set(d.dim_id, true);
    });
    setEnabledDims(initMap);

    // 2. Build table rows from API rows
    const newRows = mapApiRowsToDimRows(
      dimensionHierarchyData.rows,
      dimensionHierarchyData.selection_forecast_total,
      computedAmount,
    );
    setDimRows(newRows);

    // 3. Store dim_prop_filters for later refetching
    lastDimPropFiltersRef.current = dimensionHierarchyData.dim_prop_filters;

    // 4. Reset edit state
    setDraftValues(new Map());
    setLastEditedIdx(null);
    setAutoBalanceError(null);
    setCurrentPage(dimensionHierarchyData.pagination.page);
    setPageSize(dimensionHierarchyData.pagination.page_size);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dimensionHierarchyData]);

  // ── Re-seed propagation values when computedAmount changes ───────────────
  // Re-derive propagationPct/USD from currentShare when baseline changes,
  // but only if it's an initial/external change (draftValues is empty =
  // the user hasn't manually edited anything yet).
  useEffect(() => {
    setDimRows((prev) => {
      if (prev.length === 0) return prev;
      if (computedAmount === 0) {
        return prev.map((row) => ({
          ...row,
          propagationUsd: 0,
        }));
      }
      // Use largest-remainder distribution so the sum of re-seeded USD values
      // equals computedAmount exactly when the baseline changes.
      const targetCents = dimToCents(computedAmount);
      const rawCents    = prev.map((row) => (row.propagationPct / 100) * targetCents);
      const exactCents  = dimDistributeExactly(rawCents, targetCents);
      return prev.map((row, i) => ({
        ...row,
        propagationUsd: dimFromCents(exactCents[i]),
      }));
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [computedAmount]);

  // ── Seed dimension state from saved adjustment data ───────────────────────
  useEffect(() => {
    if (!savedData) return;

    // 1. Seed enabledDims from saved selected_values.is_enabled
    if (savedData.selected_values?.length) {
      setEnabledDims((prev) => {
        const next = new Map(prev);
        savedData.selected_values.forEach(({ dim_id, is_enabled }) => {
          if (dimensionHierarchy.some((d) => d.dim_id === dim_id)) {
            next.set(dim_id, is_enabled);
          }
        });
        return next;
      });
    }

    // 2. Seed auto-balance toggle
    setDimAutoBalance(savedData.auto_balance ?? true);

    // 3. Seed per-row propagation percentages from saved rows.
    if (savedData.rows?.length) {
      setDimRows((prev) => {
        if (prev.length === 0) return prev;
        const savedMap = new Map<string, number>();
        savedData.rows.forEach((savedRow) => {
          const key = savedRow.cells
            .map((c) => `${c.dim_id}:${c.dim_level_value}`)
            .sort()
            .join("|");
          savedMap.set(key, savedRow.propagation_percentage);
        });

        return prev.map((row) => {
          const key = Object.entries(row.dimValues)
            .map(([dimId, label]) => `${dimId}:${label}`)
            .sort()
            .join("|");
          const savedPct = savedMap.get(key);
          if (savedPct === undefined) return row;
          const newPct = savedPct;
          const newUsd = computedAmount !== 0
            ? parseFloat(((newPct / 100) * computedAmount).toFixed(2))
            : 0;
          return { ...row, propagationPct: newPct, propagationUsd: newUsd };
        });
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedData]);

  // ── Fire dimension propagation label whenever dimRows change ─────────────
  useEffect(() => {
    if (!onDimensionPropagationChange) return;
    if (dimRows.length === 0) {
      onDimensionPropagationChange("—");
      return;
    }
    // "custom" when user has edited any propagation value away from currentShare
    const isCustom = dimRows.some(
      (r) => Math.abs(r.propagationPct - r.currentShare) > 0.01,
    );
    const type = isCustom ? "Custom" : "Current";
    onDimensionPropagationChange(`${dimRows.length} dimension grains - ${type} share propagation`);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dimRows]);

  // ── Sync draft state when flyout opens ───────────────────────────────────
  // Derive draft values directly at open time rather than scheduling a
  // setState inside a useEffect — that approach was one render behind, so the
  // flyout always mounted with stale (empty) draft state on the first open.
  const openFlyout = () => {
    // Decide vertical direction + horizontal alignment based on available
    // viewport space so the flyout is never clipped by any viewport edge.
    //   Vertical  — 400px estimate (header ~48 + 3 dim rows ~72ea + footer ~48)
    //   Horizontal — flyout width capped at min(640px, 90vw); check if it fits
    //                to the left of the button's right edge, else flip to the right.
    const FLYOUT_HEIGHT_ESTIMATE = 400;
    const FLYOUT_WIDTH_ESTIMATE  = 640;
    if (modifyBtnRef.current) {
      const rect       = modifyBtnRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      // Open upward only when there's clearly more room above than below
      // AND there's actually enough space above; otherwise go downward.
      const openUp = spaceBelow < FLYOUT_HEIGHT_ESTIMATE && spaceAbove > spaceBelow;
      setFlyoutOpenUpward(openUp);

      // Horizontal: flyout default is right-aligned (extends leftward from button).
      // If the left edge would go off-screen, flip so it extends rightward instead.
      const spaceToLeft = rect.right; // pixels from viewport left to button's right edge
      setFlyoutAlignRight(spaceToLeft >= FLYOUT_WIDTH_ESTIMATE);
    }

    // Snapshot enabled state synchronously
    setDraftEnabledDims(new Map(enabledDims));
    // Seed selected IDs from the current dim_prop_filters ref
    const draftIds = new Map<number, string[]>();
    lastDimPropFiltersRef.current.forEach((f) => {
      draftIds.set(f.dim_id, f.dim_level_ids.map(String));
    });
    setDraftSelectedValues(draftIds);
    setFilterOpen(true);
  };

  // ── Click-outside closes the filter flyout ────────────────────────────────
  useEffect(() => {
    if (!filterOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [filterOpen]);

  // ── Import Excel modal ────────────────────────────────────────────────────
  const [importModalOpen, setImportModalOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // ── Helpers: build dim_prop_filters from draft state ─────────────────────
  const buildDimPropFilters = (
    enabledMap: Map<number, boolean>,
    selectedIdsMap: Map<number, string[]>,
  ): DimPropFilter[] => {
    return dimensionHierarchy.map((d) => ({
      dim_id:        d.dim_id,
      dim_level_ids: (selectedIdsMap.get(d.dim_id) ?? []).map(Number),
      is_enabled:    enabledMap.get(d.dim_id) ?? false,
    }));
  };

  // ── Re-fetch helper ───────────────────────────────────────────────────────
  // Uses the metricId / frequencyId props directly so it works even when
  // dimensionHierarchyData is null (e.g. the previous call failed).
  const refetchDimensionHierarchy = (
    newDimPropFilters: DimPropFilter[],
    page = 1,
    newPageSize = pageSize,
  ) => {
    if (!metricId) return;
    const params: Record<string, unknown> = {
      metric_id:         metricId,
      dimension_filters: lastDimFiltersRef.current,
      ...(frequencyId ? { frequency_id: frequencyId } : {}),
      // Forward the selected period range so the API can scope forecast values.
      ...(periodStartDateId !== undefined ? { period_start_date_id: periodStartDateId } : {}),
      ...(periodEndDateId   !== undefined ? { period_end_date_id: periodEndDateId } : {}),
      page,
      page_size:         newPageSize,
    };
    if (newDimPropFilters.length > 0) {
      params.dim_prop_filters = JSON.stringify(newDimPropFilters);
    }
    dispatch(forecastAdjustmentsActions.getAdjDimensionHierarchy(
      params as Parameters<typeof forecastAdjustmentsActions.getAdjDimensionHierarchy>[0],
    ));
  };

  // ── Apply flyout: commit draft → active state + refetch ──────────────────
  const handleFilterApply = () => {
    const newFilters = buildDimPropFilters(draftEnabledDims, draftSelectedValues);
    setEnabledDims(new Map(draftEnabledDims));
    lastDimPropFiltersRef.current = newFilters;
    refetchDimensionHierarchy(newFilters, 1, pageSize);
    setCurrentPage(1);
    setFilterOpen(false);
  };

  // ── Cancel flyout ─────────────────────────────────────────────────────────
  const handleFilterCancel = () => {
    setFilterOpen(false);
  };

  // ── Actions handler ───────────────────────────────────────────────────────
  const filteredDimRows = useMemo(() => {
    const q = dimSearch.trim().toLowerCase();
    if (!q) return dimRows;
    return dimRows.filter((row) =>
      activeDims.some((d) =>
        (row.dimValues[d.dim_id] ?? "").toLowerCase().includes(q),
      ),
    );
  }, [dimRows, dimSearch, activeDims]);

  const handleDimActionClick = (actionId: string) => {
    if (actionId === "import-excel") {
      setImportModalOpen(true);
      return;
    }
    if (actionId === "download-template" || actionId === "download-current") {
      const isBlank = actionId === "download-template";
      const data = filteredDimRows.map((row) => ({
        ...Object.fromEntries(
          activeDims.map((d) => [d.dim_name, row.dimValues[d.dim_id] ?? ""])
        ),
        "Current Share %":               row.currentShare,
        "Adjustment Percentage (%)":     isBlank ? "" : row.propagationPct,
        [adjustmentLabel]:               isBlank ? "" : row.propagationUsd,
      }));
      downloadAsXlsx(
        data,
        isBlank ? "dimension_hierarchy_template" : "dimension_hierarchy_current_values",
      );
    }
  };

  // ── Reset confirmation modal ───────────────────────────────────────────────
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const handleDimResetConfirm = () => {
    // Re-derive rows from current API data, clearing any user edits
    if (dimensionHierarchyData) {
      const resetRows = mapApiRowsToDimRows(
        dimensionHierarchyData.rows,
        dimensionHierarchyData.selection_forecast_total,
        computedAmount,
      );
      const initMap = new Map<number, boolean>();
      dimensionHierarchyData.dim_prop_filters.forEach((f) => {
        initMap.set(f.dim_id, f.is_enabled);
      });
      dimensionHierarchy.forEach((d) => {
        if (!initMap.has(d.dim_id)) initMap.set(d.dim_id, true);
      });

      setEnabledDims(initMap);
      setDimRows(resetRows);
      lastDimPropFiltersRef.current = dimensionHierarchyData.dim_prop_filters;
    }

    setDraftEnabledDims(new Map());
    setDraftSelectedValues(new Map());
    setDimAutoBalance(true);
    setDraftValues(new Map());
    setLastEditedIdx(null);
    setAutoBalanceError(null);
    setDimSearch("");
    setCurrentPage(1);
    setPageSize(DEFAULT_PAGE_SIZE);
    setFilterOpen(false);
    setResetModalOpen(false);
  };

  // Register the local reset with the parent so the page-wide Reset
  // Adjustments button (FOR-044) can reset this section alongside the others.
  // Uses a ref-indirection so the parent always invokes the LATEST reset
  // closure (which captures the current dimensionHierarchyData / computedAmount),
  // regardless of when it was registered. Without this, a stale closure could
  // restore the wrong rows or skip the setDimRows call.
  const latestDimResetRef = useRef(handleDimResetConfirm);
  latestDimResetRef.current = handleDimResetConfirm;
  useEffect(() => {
    onRegisterReset?.(() => latestDimResetRef.current());
  }, [onRegisterReset]);

  // ── Validation ────────────────────────────────────────────────────────────
  const { diffUSD, diffPct } = useMemo(() => {
    if (dimRows.length === 0 || computedAmount === 0) return { diffUSD: null, diffPct: null };
    // Sum raw stored values first, then round once — avoids double-rounding drift.
    const totalUsd = roundUSD(dimRows.reduce((s, r) => s + r.propagationUsd, 0));
    const totalPct = roundPct(dimRows.reduce((s, r) => s + r.propagationPct, 0));
    // Round computedAmount to cents too. It is derived from PeriodAndAmount as
    // `sumOfForecastValues × pct / 100` and can carry sub-cent precision (e.g.
    // 83,485,268.759). If we subtract a cent-clean total from an unrounded
    // baseline the diff shows as $0.999 when the user meant to change by $1.
    const baselineUsd = roundUSD(computedAmount);
    // USD keeps the 0.02 residual guard (2× the smallest representable 2-dp unit)
    // to avoid largest-remainder drift showing as a false-positive banner.
    // Percentage tolerance is tightened to ±0.01% per FOR-034.
    const dUSD = Math.abs(totalUsd - baselineUsd) > 0.02 ? totalUsd - baselineUsd : null;
    const dPct = Math.abs(totalPct - 100) > 0.01 ? totalPct - 100 : null;
    return { diffUSD: dUSD, diffPct: dPct };
  }, [dimRows, computedAmount]);

  /**
   * Emit validation state to the parent so Apply Adjustments can be gated
   * across all three sections (spec: errors block Apply, not Save Draft).
   * Also counts an active auto-balance overflow as an invalid state.
   */
  useEffect(() => {
    if (!onValidationChange) return;
    const isValid = diffUSD === null && diffPct === null && autoBalanceError === null;
    let message: string | null = null;
    if (!isValid) {
      if (autoBalanceError !== null) {
        message = autoBalanceError.field === "propagationUsd"
          ? "Dimension Hierarchy: a row's Adjustment Value exceeds the total"
          : "Dimension Hierarchy: a row's Adjustment Percentage exceeds 100%";
      } else if (diffUSD !== null) {
        message = diffUSD > 0
          ? "Dimension Hierarchy adjustment values exceed the total"
          : "Dimension Hierarchy adjustment values are below the total";
      } else if (diffPct !== null) {
        message = diffPct > 0
          ? "Dimension Hierarchy adjustment percentages exceed 100%"
          : "Dimension Hierarchy adjustment percentages are below 100%";
      }
    }
    onValidationChange({ isValid, message });
  }, [diffUSD, diffPct, autoBalanceError, onValidationChange]);

  // ── Server-side pagination ────────────────────────────────────────────────
  // totalItems comes from the API pagination metadata
  const apiTotalItems = dimensionHierarchyData?.pagination.total_items ?? filteredDimRows.length;
  const totalItems    = dimSearch.trim() ? filteredDimRows.length : apiTotalItems;
  const totalPages    = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage      = Math.min(currentPage, totalPages);

  // When search is active, we do client-side slice; otherwise show the
  // page the API returned (already the right slice).
  const pagedRows = useMemo(() => {
    if (dimSearch.trim()) {
      const start = (safePage - 1) * pageSize;
      return filteredDimRows.slice(start, start + pageSize);
    }
    // No search: display all rows from current API page as-is
    return filteredDimRows;
  }, [filteredDimRows, dimSearch, safePage, pageSize]);

  const totalColCount = activeDims.length + 3;

  const truncate = (s: string, max = 22) =>
    s.length > max ? s.slice(0, max - 1) + "…" : s;

  // ── Central field-change handler ──────────────────────────────────────────
  const handleDimFieldChange = (
    idx: number,
    field: "propagationPct" | "propagationUsd",
    newValue: number,
  ) => {
    if (!dimAutoBalance) setLastEditedIdx(idx);

    if (dimAutoBalance) {
      const exceedsParent =
        field === "propagationUsd"
          ? Math.abs(newValue) > Math.abs(computedAmount)
          : Math.abs(newValue) > 100;

      if (exceedsParent) {
        setAutoBalanceError({ idx, field, value: newValue });
        setDimRows((prev) => dimAutoBalanceSiblings(prev, idx, field, newValue, computedAmount));
        return;
      }

      setAutoBalanceError(null);
      setDimRows((prev) => dimAutoBalanceSiblings(prev, idx, field, newValue, computedAmount));
      return;
    }

    setAutoBalanceError(null);
    setDimRows((prev) => dimUpdateFieldWithSync(prev, idx, field, newValue, computedAmount));
  };

  // ── Draft toggle + draft selection (inside flyout) ───────────────────────
  const handleDraftToggleChange = (dimId: number, checked: boolean) => {
    setDraftEnabledDims((prev) => new Map(prev).set(dimId, checked));
    if (!checked) {
      setDraftSelectedValues((prev) => {
        const next = new Map(prev);
        next.delete(dimId);
        return next;
      });
    }
  };

  const handleDraftSelectionChange = (dimId: number, items: NestedFilterableDropdownItem[]) => {
    // Enforce the antichain rule (FOR-030): drop any selected ancestor whose
    // descendant is also selected. Prevents double-counting in share-of-selection.
    const nfdItems = dimNFDItems.get(dimId) ?? [];
    const rawIds = items.map((i) => i.id);
    const prunedIds = applyAntichainRule(nfdItems, rawIds);
    setDraftSelectedValues((prev) => new Map(prev).set(dimId, prunedIds));

    // NestedFilterableDropdown is uncontrolled and only reads initialSelectedItems
    // on first mount. When the antichain rule dropped ancestors, its internal
    // state (and its counter chip) still shows them as selected. Bump this dim's
    // remount key so the dropdown re-mounts with the pruned selection, keeping
    // the visual state in sync with what will actually be sent to the API.
    // No bump when no prune happened — the dropdown keeps its expansion state.
    if (prunedIds.length < rawIds.length) {
      setDimDropdownKeys((prev) => new Map(prev).set(dimId, (prev.get(dimId) ?? 0) + 1));
    }
  };

  // ── Flattened NestedFilterableDropdown items per dimension ────────────────
  const dimNFDItems = useMemo<Map<number, NFDItem[]>>(() => {
    const map = new Map<number, NFDItem[]>();
    dimensionHierarchy.forEach((d) => {
      const selEntry = selectedDimensions.find((s) => s.dim_id === d.dim_id);
      if (selEntry) {
        const subRoot = findSubTree(d.tree, selEntry.dim_level_id);
        if (subRoot) {
          map.set(d.dim_id, flattenDimTree([subRoot], undefined));
          return;
        }
      }
      map.set(d.dim_id, flattenDimTree(d.tree, undefined));
    });
    return map;
  }, [dimensionHierarchy, selectedDimensions]);

  // ── Store the dimension_filters string when selectedDimensions changes ────
  // Also seed enabledDims and lastDimPropFiltersRef from selectedDimensions so
  // the flyout shows the correct toggles + dropdown selections before (or if)
  // the dimension-hierarchy API returns dim_prop_filters.
  useEffect(() => {
    if (selectedDimensions.length === 0) return;

    const arr = selectedDimensions
      .filter((d) => d.dim_id !== null)
      .map((d) => ({ dim_id: d.dim_id, dim_level_id: d.dim_level_id }));
    lastDimFiltersRef.current = JSON.stringify(arr);

    // Only seed defaults when the API hasn't returned dim_prop_filters yet
    // (i.e. lastDimPropFiltersRef is still empty). Once the API responds this
    // ref is updated and we don't want to overwrite the API's values.
    if (lastDimPropFiltersRef.current.length === 0) {
      // All dims present in selectedDimensions are enabled by default
      setEnabledDims((prev) => {
        const next = new Map(prev);
        selectedDimensions.forEach(({ dim_id }) => {
          if (dim_id !== null && !next.has(dim_id)) {
            next.set(dim_id, true);
          }
        });
        return next;
      });

      // Seed lastDimPropFiltersRef so flyout dropdowns pre-select the
      // dim_level_id nodes from the page-level dimension_filters.
      lastDimPropFiltersRef.current = selectedDimensions
        .filter((d) => d.dim_id !== null)
        .map((d) => ({
          dim_id:        d.dim_id as number,
          dim_level_ids: [d.dim_level_id],
          is_enabled:    true,
        }));
    }
  }, [selectedDimensions]);

  // ── Loading / empty state ─────────────────────────────────────────────────
  if (filtersLoading) {
    return (
      <div className="fa-dim-loading">
        <InlineLoading description="Loading dimension data…" />
      </div>
    );
  }

  if (!dimensionHierarchy.length) {
    return (
      <p className="fa-placeholder-text">
        No dimension data available. Please check your filters.
      </p>
    );
  }

  return (
    <div ref={rootRef} className="fa-dim-root">
      {/* ── Description row: text left, Reset right ── */}
      <div className="fa-dim-top-row">
        <p className="fa-dim-description">
          Distribute the adjustment across the specified dimensions and break it down into sub-values below.
        </p>
        <div className="fa-dim-header__reset">
          <Button
            kind="ghost"
            size="sm"
            renderIcon={Reset}
            iconDescription="Reset"
            onClick={() => setResetModalOpen(true)}
          >
            Reset
          </Button>
        </div>
      </div>

      {/* ── Auto-balance toggle ── */}
      <div className="fa-autobalance">
        <Toggle
          id="dim-auto-balance-toggle"
          labelText="Auto-balance"
          toggled={dimAutoBalance}
          onToggle={(checked) => {
            setDimAutoBalance(checked);
            setDraftValues(new Map());
            activeInputKeyRef.current = null;
            if (checked) {
              setLastEditedIdx(null);
            }
          }}
          size="sm"
          hideLabel
        />
        <AutoBalanceTooltip align="bottom" message={AUTO_BALANCE_MESSAGE_METRIC} />
      </div>

      {/* ── Inline deviation banner ── */}
      {(diffUSD !== null || diffPct !== null || autoBalanceError !== null) && (() => {
        const titleParts: string[] = [];
        const subtitleParts: string[] = [];

        if (autoBalanceError !== null && autoBalanceError.field === "propagationUsd") {
          const absOver = Math.abs(autoBalanceError.value - computedAmount);
          const rawPct  = computedAmount !== 0 ? (absOver / Math.abs(computedAmount)) * 100 : 0;
          const pctOfRoot = rawPct === 0 ? "0" : rawPct < 0.01 ? rawPct.toPrecision(2) : rawPct.toFixed(2);
          titleParts.push(`Adjustment Value over by ${fmtAmt(absOver)} (${pctOfRoot}%)`);
          subtitleParts.push(`Reduce the Adjustment Value to total ${fmtAmt(computedAmount)}`);
        } else if (autoBalanceError !== null && autoBalanceError.field === "propagationPct") {
          const absOver = Math.abs(autoBalanceError.value - 100);
          titleParts.push(`Adjustment Percentage over by ${absOver.toLocaleString("en-US")}%`);
          subtitleParts.push(`Reduce the Adjustment Percentage to total 100%`);
        } else {
          if (diffUSD !== null) {
            const absUSD = Math.abs(diffUSD);
            const isOver = diffUSD > 0;
            const rawPct    = computedAmount !== 0 ? (absUSD / Math.abs(computedAmount)) * 100 : 0;
            const pctOfRoot = rawPct === 0 ? "0" : rawPct < 0.01 ? rawPct.toPrecision(2) : rawPct.toFixed(2);
            titleParts.push(
              isOver
                ? `Adjustment Value over by ${fmtAmt(absUSD)} (${pctOfRoot}%)`
                : `Adjustment Value under by ${fmtAmt(absUSD)} (${pctOfRoot}%)`,
            );
            subtitleParts.push(
              isOver
                ? `Reduce the Adjustment Value to total ${fmtAmt(computedAmount)}`
                : `Increase the Adjustment Value to total ${fmtAmt(computedAmount)}`,
            );
          }
        }

        if (diffPct !== null && diffUSD === null) {
          const absPct = Math.abs(diffPct);
          const isOver = diffPct > 0;
          titleParts.push(
            isOver
              ? `Adjustment Percentage over by ${absPct.toLocaleString("en-US")}%`
              : `Adjustment Percentage under by ${absPct.toLocaleString("en-US")}%`,
          );
          subtitleParts.push(
            isOver
              ? `Reduce the Adjustment Percentage to total 100%`
              : `Increase the Adjustment Percentage to total 100%`,
          );
        }

        return (
          <InlineNotification
            kind="error"
            title={`${titleParts.join(" and ")}.`}
            subtitle={subtitleParts.join(" and ").concat(".")}
            lowContrast
            hideCloseButton
            className="fa-error-notification"
          />
        );
      })()}

      {/* ── Dimension table — hidden while data is loading ── */}
      {dataLoading ? (
        <div className="fa-dim-loading">
          <InlineLoading description="Loading dimension data…" />
        </div>
      ) : <DataTable
        rows={pagedRows.map((row, pageIdx) => {
          const absIdx = dimRows.indexOf(row);
          const rowId  = absIdx >= 0 ? String(absIdx) : String(pageIdx);
          return {
            id: rowId,
            _absIdx: absIdx >= 0 ? absIdx : pageIdx,
            ...Object.fromEntries(
              activeDims.map((d) => [`dim_${d.dim_id}`, row.dimValues[d.dim_id] ?? ""])
            ),
            currentShare:   row.currentShare,
            propagationPct: row.propagationPct,
            propagationUsd: row.propagationUsd,
          };
        })}
        headers={[
          ...activeDims.map((d) => ({ key: `dim_${d.dim_id}`, header: d.dim_name })),
          { key: "currentShare",   header: "Current Share %" },
          { key: "propagationPct", header: "Adjustment Percentage (%)" },
          { key: "propagationUsd", header: adjustmentLabel },
        ]}
        isSortable={false}
        filterRows={() => [] as string[]}
      >
        {({ rows: dtRows, headers, getTableProps, getHeaderProps, getRowProps }) => (
          <TableContainer className="fa-dim-table-container">
            <TableToolbar size="sm">
              <TableToolbarContent>
                <TableToolbarSearch
                  placeholder="Search dimensions…"
                  value={dimSearch}
                  onChange={(_e: any, value?: string) => {
                    setDimSearch(value ?? "");
                    setCurrentPage(1);
                  }}
                  persistent={true}
                  size="sm"
                />
                <div className="fa-dim-filter-anchor" ref={filterRef}>
                  <div
                    ref={modifyBtnRef}
                    className={`modify-btn-wrapper${filterOpen ? " flyout-open" : ""}`}
                  >
                    <Button
                      kind="ghost"
                      size="sm"
                      renderIcon={SettingsAdjust}
                      onClick={() => filterOpen ? handleFilterCancel() : openFlyout()}
                    >
                      Modify selection
                    </Button>
                  </div>

                  {/* ── Modify Selection flyout ── */}
                  {filterOpen && (
                    <div
                      id="fa-dim-flyout"
                      className={`fa-dim-filter-flyout fa-dim-filter-flyout--${flyoutOpenUpward ? "up" : "down"} fa-dim-filter-flyout--${flyoutAlignRight ? "right" : "left"} ${carbonThemeClass}`}
                      role="dialog"
                      aria-label="Modify dimension selection"
                    >
                      <div className="fa-dim-filter-flyout__header">
                        <span className="fa-dim-filter-flyout__title">Dimensions</span>
                        <button
                          className="fa-dim-filter-flyout__close"
                          type="button"
                          aria-label="Close"
                          onClick={handleFilterCancel}
                        >
                          <Close size={16} />
                        </button>
                      </div>

                      <div className="fa-dim-filter-flyout__body">
                        {dimensionHierarchy.map((dim) => {
                          const nfdItems       = dimNFDItems.get(dim.dim_id) ?? [];
                          const isDraftEnabled = draftEnabledDims.get(dim.dim_id) ?? false;
                          const draftSel       = draftSelectedValues.get(dim.dim_id) ?? [];
                          const draftInitialSelected = nfdItems.filter((item) => draftSel.includes(item.id));
                          return (
                            <div key={dim.dim_id} className={`fa-dim-filter-flyout__dim-row${!isDraftEnabled ? " fa-dim-filter-flyout__dim-row--disabled" : ""}`}>
                              <Toggle
                                id={`flyout-toggle-${dim.dim_id}`}
                                labelText=""
                                hideLabel
                                toggled={isDraftEnabled}
                                onToggle={(checked: boolean) => handleDraftToggleChange(dim.dim_id, checked)}
                                size="sm"
                              />
                              <span className="fa-dim-filter-flyout__dim-name">{dim.dim_name}</span>
                              <div className="fa-dim-filter-flyout__dim-dropdown">
                                <NestedFilterableDropdown
                                  // Bumped by handleDraftSelectionChange whenever the
                                  // antichain rule pruned ancestors — forces re-mount so
                                  // the dropdown's uncontrolled internal state re-syncs
                                  // with the pruned draftSelectedValues.
                                  key={`nfd-${dim.dim_id}-${dimDropdownKeys.get(dim.dim_id) ?? 0}`}
                                  id={`flyout-dim-select-${dim.dim_id}`}
                                  titleText=""
                                  placeholder="Select values"
                                  items={nfdItems}
                                  itemToString={(item) => item?.label ?? ""}
                                  initialSelectedItems={draftInitialSelected}
                                  onChange={({ selectedItems }) =>
                                    isDraftEnabled && handleDraftSelectionChange(dim.dim_id, selectedItems ?? [])
                                  }
                                  mode="multi"
                                  autoSelectChildren={false}
                                  size="md"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="fa-dim-filter-flyout__footer">
                        <Button kind="secondary" size="md" onClick={handleFilterCancel}>Cancel</Button>
                        <Button kind="primary"   size="md" onClick={handleFilterApply}>Apply</Button>
                      </div>
                    </div>
                  )}
                </div>
                <MenuButton
                  label="Actions"
                  kind="primary"
                  size="sm"
                  menuAlignment="bottom-end"
                  className="fa-dim-toolbar__menu-btn"
                  menuTarget={rootRef.current ?? undefined}
                >
                  {DIM_ACTIONS.map((action) => (
                    <MenuItem
                      key={action.id}
                      label={action.label}
                      onClick={() => handleDimActionClick(action.id)}
                    />
                  ))}
                </MenuButton>
              </TableToolbarContent>
            </TableToolbar>

            <div className="fa-dim-table-scroll">
              <div
                style={{
                  tableLayout: "fixed",
                  width: "100%",
                  display: "table",
                  minWidth: `${activeDims.length * 160 + 480}px`,
                }}
              >
              <Table
                {...getTableProps()}
                size="sm"
                useZebraStyles={false}
              >
                <TableHead>
                  <TableRow>
                    {headers.map((header) => {
                      const { key: _key, ...headerProps } = getHeaderProps({ header });
                      return (
                        <TableHeader key={header.key} {...headerProps}>
                          {header.header}
                        </TableHeader>
                      );
                    })}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {dataLoading ? (
                    <TableRow>
                      <TableCell colSpan={totalColCount} className="fa-dim-empty">
                        <InlineLoading description="Loading dimension data…" />
                      </TableCell>
                    </TableRow>
                  ) : dtRows.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={totalColCount}
                        className="fa-dim-empty"
                      >
                        {dimSearch.trim()
                          ? `No rows match "${dimSearch.trim()}".`
                          : activeDims.length === 0
                            ? "Enable at least one dimension to see rows."
                            : "No dimension data available."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    dtRows.map((dtRow) => {
                      const absIdx = Number(dtRow.id);
                      const row    = dimRows[absIdx];
                      if (!row) return null;
                      const { key: _rowKey, ...rowProps } = getRowProps({ row: dtRow });
                      return (
                        <TableRow key={dtRow.id} {...rowProps}>
                          {/* Dimension value cells */}
                          {activeDims.map((dim) => (
                            <TableCell
                              key={dim.dim_id}
                              title={row.dimValues[dim.dim_id] ?? ""}
                            >
                              {truncate(row.dimValues[dim.dim_id] ?? "")}
                            </TableCell>
                          ))}

                          {/* Current share */}
                          <TableCell>{row.currentShare.toFixed(2)}</TableCell>

                          {/* Propagation % */}
                          <TableCell>
                            <div
                              onBlur={(e) => {
                                if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                                const draftKey = `${absIdx}-pct`;
                                const draft = draftValues.get(draftKey);
                                activeInputKeyRef.current = null;
                                if (draft !== undefined) {
                                  const clamped = Math.max(-100, Math.min(100, draft));
                                  setDraftValues((prev) => { const n = new Map(prev); n.delete(draftKey); return n; });
                                  handleDimFieldChange(absIdx, "propagationPct", rootAmountSign * clamped);
                                }
                              }}
                            >
                              <NumberInput
                                id={`prop-pct-${absIdx}`}
                                label="" hideLabel
                                value={draftValues.get(`${absIdx}-pct`) ?? (computedAmount === 0 ? 0 : rootAmountSign * row.propagationPct)}
                                min={-100}
                                max={100}
                                step={STEP}
                                invalid={
                                  (!dimAutoBalance && lastEditedIdx === absIdx && diffPct !== null) ||
                                  (dimAutoBalance && autoBalanceError?.idx === absIdx && autoBalanceError?.field === "propagationPct")
                                }
                                invalidText=""
                                onChange={(_e: any, state: any) => {
                                  const s = state as { value: string | number; direction?: string };
                                  const val = Number(s.value);
                                  const isStepperClick = (_e as unknown as Event).type === "click";
                                  if (isStepperClick) {
                                    activeInputKeyRef.current = null;
                                    setDraftValues((prev) => { const n = new Map(prev); n.delete(`${absIdx}-pct`); return n; });
                                    handleDimFieldChange(absIdx, "propagationPct", rootAmountSign * val);
                                  } else {
                                    activeInputKeyRef.current = `${absIdx}-pct`;
                                    setDraftValues((prev) => new Map(prev).set(`${absIdx}-pct`, val));
                                    if (dimAutoBalance) {
                                      const exceeds = Math.abs(val) > 100;
                                      if (exceeds) {
                                        setAutoBalanceError({ idx: absIdx, field: "propagationPct", value: rootAmountSign * val });
                                      } else {
                                        setAutoBalanceError(null);
                                      }
                                    }
                                  }
                                }}
                                size="sm"
                              />
                            </div>
                          </TableCell>

                          {/* Propagation USD */}
                          <TableCell>
                            <div
                              onBlur={(e) => {
                                if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                                const draftKey = `${absIdx}-usd`;
                                const draft = draftValues.get(draftKey);
                                activeInputKeyRef.current = null;
                                if (draft !== undefined) {
                                  setDraftValues((prev) => { const n = new Map(prev); n.delete(draftKey); return n; });
                                  handleDimFieldChange(absIdx, "propagationUsd", draft);
                                }
                              }}
                            >
                              <NumberInput
                                id={`prop-usd-${absIdx}`}
                                label="" hideLabel
                                value={draftValues.get(`${absIdx}-usd`) ?? row.propagationUsd}
                                step={STEP}
                                invalid={
                                  (!dimAutoBalance && lastEditedIdx === absIdx && diffUSD !== null) ||
                                  (dimAutoBalance && autoBalanceError?.idx === absIdx && autoBalanceError?.field === "propagationUsd")
                                }
                                invalidText=""
                                onChange={(_e: any, state: any) => {
                                  const s = state as { value: string | number; direction?: string };
                                  const val = Number(s.value);
                                  const isStepperClick = (_e as unknown as Event).type === "click";
                                  if (isStepperClick) {
                                    activeInputKeyRef.current = null;
                                    setDraftValues((prev) => { const n = new Map(prev); n.delete(`${absIdx}-usd`); return n; });
                                    handleDimFieldChange(absIdx, "propagationUsd", val);
                                  } else {
                                    activeInputKeyRef.current = `${absIdx}-usd`;
                                    setDraftValues((prev) => new Map(prev).set(`${absIdx}-usd`, val));
                                    if (dimAutoBalance) {
                                      const exceeds = Math.abs(val) > Math.abs(computedAmount);
                                      if (exceeds) {
                                        setAutoBalanceError({ idx: absIdx, field: "propagationUsd", value: val });
                                      } else {
                                        setAutoBalanceError(null);
                                      }
                                    }
                                  }
                                }}
                                size="sm"
                              />
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
              </div>
            </div>
          </TableContainer>
        )}
      </DataTable>}

      {/* ── Pagination — also hidden while loading ── */}
      {!dataLoading && totalItems > 0 && (
        <Pagination
          totalItems={totalItems}
          pageSize={pageSize}
          pageSizes={PAGE_SIZES}
          page={safePage}
          onChange={({ page: newPage, pageSize: newSize }: { page: number; pageSize: number }) => {
            const sizeChanged = newSize !== pageSize;
            const targetPage  = sizeChanged ? 1 : newPage;
            setCurrentPage(targetPage);
            if (sizeChanged) setPageSize(newSize);

            // If not searching locally, re-fetch from server for new page/size
            if (!dimSearch.trim()) {
              refetchDimensionHierarchy(lastDimPropFiltersRef.current, targetPage, sizeChanged ? newSize : pageSize);
            }
          }}
        />
      )}

      {/* ── Reset confirmation modal ── */}
      <Modal
        open={resetModalOpen}
        danger
        modalHeading="Reset dimension propagation?"
        primaryButtonText="Reset"
        secondaryButtonText="Cancel"
        onRequestSubmit={handleDimResetConfirm}
        onRequestClose={() => setResetModalOpen(false)}
        onSecondarySubmit={() => setResetModalOpen(false)}
      >
        <p>
          Dimension selections and propagation percentages return to their
          default distribution. The period, adjustment value, and metric
          propagation are not affected.
        </p>
      </Modal>

      {/* ── Import Excel Modal ── */}
      <ImportExcelModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
      />
    </div>
  );
};

export default DimensionHierarchy;
