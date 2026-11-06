import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { useSelector } from "react-redux";
import type { StateType } from "../../../../types/globalTypes";
import {
  Button,
  ContentSwitcher,
  DataTable,
  IconSwitch,
  InlineNotification,
  MenuButton,
  MenuItem,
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
import {
  ChevronDown,
  ChevronUp,
  TableOfContents,
  Flow,
  Reset,
} from "@carbon/icons-react";
import MetricFlowView from "./MetricFlowView";
import AutoBalanceTooltip, { AUTO_BALANCE_MESSAGE_METRIC } from "../../../shared/AutoBalanceTooltip";
import { updateFieldWithSync, autoBalanceSiblings, rescaleChildren } from "./metricAdjustUtils";
import ImportExcelModal from "../../../shared/ImportExcelModal";
import ResetModal from "../../../modals/ResetModal";
import { downloadAsXlsx } from "../../../../Utilities/downloadXlsx";
import "./MetricHierarchy.scss";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface MetricRow {
  id: string;
  name: string;
  currentShare: number;
  propagationPct: number;
  adjustmentUSD: number;
  status: "OK" | "Warning" | "Error";
  depth: number;
  children?: MetricRow[];
}

export interface MetricHierarchyProps {
  rows?: MetricRow[];
  onReset?: () => void;
  /**
   * Registers this section's local reset function with the parent so the
   * page-wide Reset Adjustments button (FOR-044) can reset all three sections
   * at once. Mirrors PeriodAndAmount's onReset(fn) contract.
   */
  onRegisterReset?: (resetFn: () => void) => void;
  /** Called when an Actions menu item is selected; receives the item id */
  onActionClick?: (actionId: string) => void;
  /**
   * Total adjustment amount computed by the Period & Amount accordion.
   * When provided, overrides the root row's adjustmentUSD and redistributes
   * it among children proportionally via their existing propagationPct values.
   */
  computedAmount?: number;
  /** Fired whenever the metric propagation summary label changes.
   *  Format: "current share propagation" | "custom share propagation" */
  onMetricPropagationChange?: (label: string) => void;
  onValidationChange?: (state: {
    isValid: boolean;
    message: string | null;
  }) => void;
  /** "Adjust in" selection from PeriodAndAmount — used as default in the flow-view modal */
  adjustIn?: "percentage" | "amount";
  /**
   * Pre-populated data from a saved adjustment (Fetch Saved Adjustment endpoint).
   * When provided, the metric hierarchy rows are seeded from the saved propagation
   * percentages instead of the API data.
   */
  savedData?: import("../../../../types/globalTypes").SavedMetricHierarchy | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function flattenRows(rows: MetricRow[], expandedIds: Set<string>): MetricRow[] {
  const result: MetricRow[] = [];
  for (const row of rows) {
    result.push(row);
    if (row.children?.length && expandedIds.has(row.id)) {
      result.push(...flattenRows(row.children, expandedIds));
    }
  }
  return result;
}

function getAllParentIds(rows: MetricRow[]): string[] {
  const ids: string[] = [];
  for (const row of rows) {
    if (row.children?.length) {
      ids.push(row.id);
      ids.push(...getAllParentIds(row.children));
    }
  }
  return ids;
}

function filterRows(rows: MetricRow[], query: string): MetricRow[] {
  if (!query.trim()) return rows;
  const q = query.toLowerCase();
  return rows.reduce<MetricRow[]>((acc, row) => {
    const matchesSelf = row.name.toLowerCase().includes(q);
    const filteredChildren = row.children
      ? filterRows(row.children, query)
      : [];
    if (matchesSelf || filteredChildren.length) {
      acc.push({
        ...row,
        children: filteredChildren.length ? filteredChildren : row.children,
      });
    }
    return acc;
  }, []);
}

/**
 * Find the parent row of the given id and return the parent's adjustmentUSD.
 * Returns null if no parent is found (e.g. direct children of root or root itself).
 */
function findParentUSD(id: string, rows: MetricRow[]): number | null {
  for (const row of rows) {
    if (row.children?.length) {
      if (row.children.some((c) => c.id === id)) return row.adjustmentUSD;
      const nested = findParentUSD(id, row.children);
      if (nested !== null) return nested;
    }
  }
  return null;
}

// pctToUSD, usdToPct, rescaleChildren, updateFieldWithSync, autoBalanceSiblings
// are imported from ./metricAdjustUtils

// ─── Actions menu items ───────────────────────────────────────────────────────

const METRIC_ACTIONS = [
  { id: "import-excel", label: "Import Excel sheet" },
  { id: "download-template", label: "Download blank template" },
  { id: "download-current", label: "Download current values" },
];

// ─── Main component ───────────────────────────────────────────────────────────

type SortKey = "name" | "currentShare" | "propagationPct" | "adjustmentUSD";

const DEFAULT_PAGE_SIZES = [15, 20, 25];

const DEFAULT_COLUMN_WIDTHS: Record<SortKey, number> = {
  name: 360,
  currentShare: 180,
  propagationPct: 320,
  adjustmentUSD: 240,
};

/**
 * Convert a MetricHierarchyApiRow tree (from the metric-hierarchy API) into
 * the MetricRow tree used by the MetricHierarchy component.
 *
 * Rules:
 *  - `level: 0`  →  root node; its `forecast_value` becomes `adjustmentUSD`.
 *  - `children[]` →  recursive child rows, each of which may also have children.
 *  - `currentShare` for a child = (child.forecast_value / parent.forecast_value) × 100.
 *    When `forecast_value` is null the share is 0 — no fallback is applied.
 *  - `propagationPct` is seeded equal to `currentShare`.
 *  - `adjustmentUSD` for non-root nodes = (currentShare / 100) × parentForecastValue.
 */
function buildMetricRowsFromApiData(
  rows: import("../../../../types/globalTypes").MetricHierarchyApiRow[],
  parentId: string = "",
  parentForecastValue: number | null = null,
): MetricRow[] {
  if (!rows?.length) return [];

  return rows.map((r) => {
    const id = parentId
      ? `${parentId}-${r.metric_id}`
      : String(r.metric_id);

    // null forecast_value → treat as 0 (no share, no amount)
    const ownValue = r.forecast_value ?? 0;

    // ── currentShare ─────────────────────────────────────────────────────────
    // Root node (parentForecastValue === null) → always 100 %.
    // Child node with a known parent value → child / parent × 100.
    // Child node with null forecast_value → 0.
    const currentShare =
      parentForecastValue === null
        ? 100
        : parentForecastValue > 0
          ? parseFloat(((ownValue / parentForecastValue) * 100).toFixed(2))
          : 0;

    // ── adjustmentUSD ────────────────────────────────────────────────────────
    // Root  : own forecast_value is the initial baseline.
    // Others: (share / 100) × parent value. Zero when share is 0.
    const adjustmentUSD =
      parentForecastValue === null
        ? ownValue
        : parseFloat(((currentShare / 100) * parentForecastValue).toFixed(2));

    return {
      id,
      name: r.metric_name,
      currentShare,
      propagationPct: currentShare,
      adjustmentUSD,
      status: "OK" as const,
      depth: r.level,
      children: r.children?.length
        ? buildMetricRowsFromApiData(r.children, id, ownValue || parentForecastValue)
        : undefined,
    };
  });
}

/**
 * Convert a SavedMetricHierarchyRow tree from the API into the MetricRow tree
 * used by the MetricHierarchy component.
 *
 * The saved data carries `propagation_percentage` which maps directly to
 * `propagationPct`. `currentShare` mirrors the same value so the "current share"
 * column is consistent with what was saved. `adjustmentUSD` starts at 0 and is
 * overridden by `seededRows` / `computedAmount` as soon as PeriodAndAmount supplies
 * a value.
 */
function buildMetricRowsFromSaved(
  rows: import("../../../../types/globalTypes").SavedMetricHierarchyRow[],
  parentId: string = "",
): MetricRow[] {
  return rows.map((r) => {
    const id = parentId
      ? `${parentId}-${r.metric_id}`
      : String(r.metric_id);
    return {
      id,
      name: r.metric_name,
      currentShare: r.propagation_percentage,
      propagationPct: r.propagation_percentage,
      adjustmentUSD: 0,
      status: "OK" as const,
      depth: r.level,
      children: r.children?.length
        ? buildMetricRowsFromSaved(r.children, id)
        : undefined,
    };
  });
}

const MetricHierarchy = ({
  onReset,
  onRegisterReset,
  onActionClick,
  computedAmount,
  onMetricPropagationChange,
  onValidationChange,
  adjustIn,
  savedData,
}: Omit<MetricHierarchyProps, "rows">) => {
  // ── Derive the adjustment value label from the metric API response ──────────
  const combinedMetricForecast = useSelector(
    (state: StateType) => state.forecastInsights.combinedMetricForecast?.metrics,
  );

  /** Metric-hierarchy API rows from the fallback API (no saved draft path) */
  const metricHierarchyApiRows = useSelector(
    (state: StateType) => state.forecastAdjustments.metricHierarchyData?.rows ?? null,
  );

  /** True while the metric hierarchy API call is in-flight */
  const metricHierarchyLoading = useSelector(
    (state: StateType) => state.forecastAdjustments.metricHierarchyLoading,
  );

  /**
   * Canonical source rows — priority order:
   *   1. savedData rows (saved draft, highest priority)
   *   2. metricHierarchyApiRows (fresh API data, no draft exists)
   *   3. [] — empty when API has not been called or failed (no dummy data)
   *
   * These are the rows that `seededRows` / `computedAmount` rescaling operates
   * on, so the `prevSeededRows` guard correctly reflects the live data source
   * instead of always re-applying stale rows on every render.
   */
  const propRows = useMemo(() => {
    if (savedData?.rows?.length) {
      return buildMetricRowsFromSaved(savedData.rows);
    }
    if (metricHierarchyApiRows?.length) {
      return buildMetricRowsFromApiData(metricHierarchyApiRows);
    }
    return [];
  }, [savedData, metricHierarchyApiRows]);

  const adjustmentLabel = useMemo(() => {
    const metric = combinedMetricForecast?.[0];
    if (!metric) return "Adjustment Amount";
    const { metric_unit } = metric;
    if (metric_unit === "Percentage") return "Adjustment Amount (%)";
    if (metric_unit === "Currency") {
      return "Adjustment Amount ($)";
    }
    return "Adjustment Amount";
  }, [combinedMetricForecast]);

  // Derive the unit type from the column label.
  // "$M" or "$"  → currency  → "$1,234.56"
  // "%"          → percentage → "1,234.56%"
  // anything else → no unit  → "1,234.56"
  const isCurrency = adjustmentLabel.includes("($M)") || adjustmentLabel.includes("($)");
  const isPercentage = adjustmentLabel.includes("(%)");
  // Format a numeric amount with the correct symbol position.
  const fmtAmt = useMemo(
    () => (n: number) => {
      const formatted = n.toLocaleString("en-US");
      if (isCurrency) return `$${formatted}`;
      if (isPercentage) return `${formatted}%`;
      return formatted;
    },
    [isCurrency, isPercentage]
  );
  const allParentIds = getAllParentIds(propRows);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    new Set(allParentIds),
  );

  /**
   * Derives the rows with the root row's adjustmentUSD replaced by
   * computedAmount and all children cascade-rescaled via their propagationPct.
   * Recomputed whenever computedAmount or propRows changes.
   */
  const seededRows = useMemo(() => {
    if (computedAmount === undefined || computedAmount === null) return propRows;
    const rootUSD = parseFloat(computedAmount.toFixed(2));
    return propRows.map((row) => {
      if (row.depth !== 0) return row;
      const updatedRoot = { ...row, adjustmentUSD: rootUSD };
      return rescaleChildren(updatedRoot, rootUSD);
    });
  }, [propRows, computedAmount]);

  const [rows, setRows] = useState<MetricRow[]>(seededRows);

  // Sign of the root adjustment amount: +1 for positive/zero totals, -1 for negative.
  // Propagation % values are stored internally as positive fractions of the parent
  // envelope (they must sum to 100 for auto-balance). We apply this sign only in the
  // display layer so the shown percentage matches the direction of the adjustment total.
  const rootAmountSign = useMemo(() => {
    const rootUSD = rows[0]?.adjustmentUSD ?? 0;
    return rootUSD < 0 ? -1 : 1;
  }, [rows]);

  // Tracked previous seededRows reference: when it changes, reset mutable rows.
  const [prevSeededRows, setPrevSeededRows] = useState(seededRows);
  if (prevSeededRows !== seededRows) {
    setPrevSeededRows(seededRows);
    setRows(seededRows);
  }

  const [searchQuery, setSearchQuery] = useState("");
  const [autoBalance, setAutoBalance] = useState(true);
  /**
   * Draft values keyed by `"${rowId}-pct"` or `"${rowId}-usd"`.
   * Updated on every keystroke (onChange); committed to rows state on cell exit (onBlur).
   * Toggling auto-balance or resetting clears this map.
   */
  const [draftValues, setDraftValues] = useState<Map<string, number>>(new Map());
  /**
   * Ref tracking which input is currently being typed into (its draft key).
   * Using a ref (not state) is critical: it updates synchronously within the
   * same event handler, so the very next onChange Carbon fires (before any
   * React re-render) can already read the correct value and skip the wrong path.
   *
   * Carbon's NumberInput always sets `direction` on EVERY onChange — both
   * keyboard input and stepper clicks — so direction cannot distinguish them.
   * Instead we detect stepper clicks by checking (_e as Event).type === "click".
   */
  const activeInputKeyRef = useRef<string | null>(null);
  /** id of the child row the user last edited; cleared on reset or auto-balance ON */
  const [lastEditedId, setLastEditedId] = useState<string | null>(null);
  /**
   * When auto-balance is ON and the user types a value exceeding the parent's
   * total, this holds the offending row id and field so we can show an error.
   * null = no overflow.
   */
  const [autoBalanceError, setAutoBalanceError] = useState<{
    id: string;
    field: "propagationPct" | "adjustmentUSD";
    value: number;
  } | null>(null);
  const [viewIndex, setViewIndex] = useState(0);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [columnWidths, setColumnWidths] = useState(DEFAULT_COLUMN_WIDTHS);

  // ── Sync expandedIds when propRows changes (API data or savedData arrived) ─
  // propRows changes reference whenever metricHierarchyApiRows or savedData
  // changes (the useMemo above). Expand all parent nodes so the full tree is
  // visible immediately. Also seed autoBalance from savedData when present.
  useEffect(() => {
    const parentIds = new Set(getAllParentIds(propRows));
    setExpandedIds(parentIds);
    if (savedData?.auto_balance !== undefined) {
      setAutoBalance(savedData.auto_balance);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propRows]);

  // ── Fire metric propagation label whenever rows change ───────────────────
  useEffect(() => {
    if (!onMetricPropagationChange) return;
    if (!rows.length) return;
    // All rows from the API represent a custom (non-default) distribution.
    onMetricPropagationChange("Custom share propagation");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const filteredRows = filterRows(rows, searchQuery);
  const visibleRows = useMemo(
    () => flattenRows(filteredRows, expandedIds),
    [expandedIds, filteredRows],
  );
  const paginatedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return visibleRows.slice(start, start + pageSize);
  }, [page, pageSize, visibleRows]);

  const validationState = useMemo(() => {
    const findFirstLevelDiff = (
      rowList: MetricRow[],
    ): { usd: number | null; pct: number | null; parentName: string | null } => {
      for (const row of rowList) {
        if (row.children?.length) {
          const childUSDSum = row.children.reduce((sum, child) => sum + child.adjustmentUSD, 0);
          const usdDiff = childUSDSum - row.adjustmentUSD;
          if (Math.abs(usdDiff) > 0.01) {
            return { usd: usdDiff, pct: null, parentName: row.name };
          }

          // Only validate the % sum when the parent's adjustmentUSD is non-zero.
          // When a parent's amount is 0 its children are all 0 too — that is a
          // valid balanced state, not an error. Comparing children's % sum to
          // ±100 when the parent itself is 0 produces a spurious "under by 100%"
          // banner (propagationPct = 0 satisfies `>= 0`, so targetPct becomes 100
          // even though nothing has been allocated here yet).
          if (row.adjustmentUSD !== 0) {
            // Children's propagationPct values always represent their share of the
            // parent's envelope, so they must sum to 100 — not ±100.  The parent's
            // own propagation sign (positive = increase, negative = reduction) only
            // affects the parent row itself; the children's internal split target is
            // always 100% regardless of the parent's direction.
            const childPctSum = row.children.reduce((sum, child) => sum + child.propagationPct, 0);
            const pctDiff = childPctSum - 100;
            if (Math.abs(pctDiff) > 0.01) {
              return { usd: null, pct: pctDiff, parentName: row.name };
            }
          }

          const nestedDiff = findFirstLevelDiff(row.children);
          if (
            nestedDiff.usd !== null ||
            nestedDiff.pct !== null ||
            nestedDiff.parentName !== null
          ) return nestedDiff;
        }
      }

      return { usd: null, pct: null, parentName: null };
    };

    /**
     * Compute the first signed difference anywhere in the tree between a parent's
     * total and its immediate children. The banner is shown in both modes so the
     * user always sees when values are out of sync at any sibling level.
     *   positive  → children exceed the total  ("Over by …")
     *   negative  → children are below the total ("Under by …")
     *   null      → no deviation
     */
    return findFirstLevelDiff(rows);
  }, [rows]);
  const { usd: diffUSD, pct: diffPct, parentName: failingLevelName } = validationState;
  const validationMessage = useMemo(() => {
    if (diffUSD !== null) {
      const rootUSD = rows[0]?.adjustmentUSD ?? 0;
      const absUSD = Math.abs(diffUSD);
      const isOver = diffUSD > 0;
      const rawPct = rootUSD !== 0 ? (absUSD / Math.abs(rootUSD)) * 100 : 0;
      const pctOfRoot = rawPct === 0 ? "0" : rawPct < 0.01 ? rawPct.toPrecision(2) : rawPct.toFixed(2);
      const levelLabel = failingLevelName ? ` under ${failingLevelName}` : "";
      return isOver
        ? `Adjustment Value over by ${fmtAmt(absUSD)} (${pctOfRoot}%)${levelLabel}`
        : `Adjustment Value under by ${fmtAmt(absUSD)} (${pctOfRoot}%)${levelLabel}`;
    }

    if (diffPct !== null) {
      const absPct = Math.abs(diffPct);
      const isOver = diffPct > 0;
      const levelLabel = failingLevelName ? ` under ${failingLevelName}` : "";
      return isOver
        ? `Adjustment Percentage over by ${absPct.toLocaleString("en-US")}%${levelLabel}`
        : `Adjustment Percentage under by ${absPct.toLocaleString("en-US")}%${levelLabel}`;
    }

    return null;
  }, [fmtAmt, diffPct, diffUSD, failingLevelName, rows]);

  useEffect(() => {
    onValidationChange?.({
      isValid: diffUSD === null && diffPct === null,
      message: validationMessage,
    });
  }, [diffPct, diffUSD, onValidationChange, validationMessage]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleFieldChange = (
    id: string,
    field: "propagationPct" | "adjustmentUSD",
    newValue: number,
  ) => {
    if (!autoBalance) setLastEditedId(id);

    // Resolve the parent's adjustmentUSD once — used by both paths so the
    // paired field (pct↔USD) can be computed correctly (spec §4: Amount is
    // the source of truth; Percentage is derived from it).
    const parentUSD = findParentUSD(id, rows);

    if (autoBalance) {
      // Detect overflow: value exceeds parent's total — show inline error but
      // still allow the value to be entered (Auto-Balance only reacts to a value
      // modification; toggling the switch alone does nothing).
      // Use absolute-value comparison for both fields so negative amounts and
      // negative % values are caught symmetrically (e.g. -105% is as invalid
      // as +105%; -200,000 when parent is -100,000 is equally out of range).
      const exceedsParent =
        field === "adjustmentUSD"
          ? parentUSD !== null && Math.abs(newValue) > Math.abs(parentUSD)
          : Math.abs(newValue) > 100;

      if (exceedsParent) {
        // Record the overflow error so the inline notification is shown,
        // but still commit the value and let auto-balance redistribute siblings.
        setAutoBalanceError({ id, field, value: newValue });
        setRows((prev) => autoBalanceSiblings(id, field, newValue, prev, null));
        return;
      }

      // Value is within bounds — clear any previous overflow error and update rows.
      setAutoBalanceError(null);
      setRows((prev) => autoBalanceSiblings(id, field, newValue, prev, null));
      return;
    }

    // No auto-balance: sync only the paired field on the edited row,
    // then rescale that row's children. Siblings are untouched.
    // Pass the resolved parentUSD so pct↔USD sync fires correctly.
    // Clear any leftover overflow error from a prior auto-balance session.
    setAutoBalanceError(null);
    setRows((prev) => updateFieldWithSync(id, field, newValue, prev, parentUSD));
  };

  const handleReset = () => {
    setRows(seededRows);
    setSearchQuery("");
    setAutoBalance(true);
    setLastEditedId(null);
    setAutoBalanceError(null);
    setDraftValues(new Map());
    activeInputKeyRef.current = null;
    setExpandedIds(new Set(allParentIds));
    setPage(1);
    setPageSize(15);
    setColumnWidths(DEFAULT_COLUMN_WIDTHS);
    setResetModalOpen(false);
    onReset?.();
  };

  // Register the local reset with the parent so the page-wide Reset
  // Adjustments button (FOR-044) can reset this section alongside the others.
  // Uses a ref-indirection so the parent always invokes the LATEST handleReset
  // closure (which captures the current seededRows), regardless of when it was
  // registered. Without this, a stale closure could restore the wrong rows.
  const latestResetRef = useRef(handleReset);
  latestResetRef.current = handleReset;
  useEffect(() => {
    onRegisterReset?.(() => latestResetRef.current());
  }, [onRegisterReset]);

  const hasChildren = (row: MetricRow) => !!(row.children?.length);
  const isExpanded = (id: string) => expandedIds.has(id);

  const handleActionClick = (actionId: string) => {
    onActionClick?.(actionId);
    if (actionId === "import-excel") {
      setImportModalOpen(true);
    }
    if (actionId === "download-template" || actionId === "download-current") {
      const isBlank = actionId === "download-template";
      const flatRows = flattenRows(rows, new Set(getAllParentIds(rows)));
      const data = flatRows.map((row) => ({
        Metric: row.name,
        Level: row.depth + 1,
        "Current Share %": row.currentShare,
        "Adjustment Percentage (%)": isBlank ? "" : row.propagationPct,
        [adjustmentLabel]: isBlank ? "" : row.adjustmentUSD,
      }));
      downloadAsXlsx(
        data,
        isBlank ? "metric_hierarchy_template" : "metric_hierarchy_current_values",
      );
    }
  };

  // ── FOR-027: Structural import validation ────────────────────────────────────
  /**
   * Validates the uploaded Excel file structurally:
   *   1. Required columns present (Metric, Current Share %, Adjustment Percentage (%), adjustment amount col).
   *   2. All metric rows from the current tree are present (by name).
   *   3. Current Share % values are unchanged.
   * Percentage/amount balance validation is done by the UI after import (not here).
   */
  const validateMetricImport = useCallback(
    async (
      file: File,
    ): Promise<
      | { ok: true; summary: string }
      | { ok: false; errors: Array<{ message: string }> }
    > => {
      const errors: Array<{ message: string }> = [];

      try {
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        if (!sheetName) {
          return { ok: false, errors: [{ message: "The file contains no sheets." }] };
        }
        const sheet = workbook.Sheets[sheetName];
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: "",
        });

        if (jsonRows.length === 0) {
          return { ok: false, errors: [{ message: "The file contains no data rows." }] };
        }

        // 1. Required columns check
        const firstRow = jsonRows[0];
        const requiredCols = ["Metric", "Current Share %", "Adjustment Percentage (%)"];
        const missingCols = requiredCols.filter((col) => !(col in firstRow));
        // Also accept any column that starts with "Adjustment Amount" (handles dynamic unit suffix)
        const hasAdjAmount = Object.keys(firstRow).some((k) =>
          k.startsWith("Adjustment Amount"),
        );
        if (!hasAdjAmount) missingCols.push("Adjustment Amount (column)");
        if (missingCols.length > 0) {
          errors.push({
            message: `Missing required column(s): ${missingCols.join(", ")}.`,
          });
        }

        // 2. All expected metric names present
        const allFlatRows = flattenRows(rows, new Set(getAllParentIds(rows)));
        const expectedNames = new Set(allFlatRows.map((r) => r.name));
        const importedNames = new Set(
          jsonRows.map((r) => String(r["Metric"] ?? "").trim()),
        );
        const missingMetrics = [...expectedNames].filter(
          (name) => !importedNames.has(name),
        );
        if (missingMetrics.length > 0) {
          errors.push({
            message: `Missing metric row(s) in file: ${missingMetrics.join(", ")}.`,
          });
        }

        // 3. Current Share % unchanged
        const shareErrors: string[] = [];
        for (const flatRow of allFlatRows) {
          const importedRow = jsonRows.find(
            (r) => String(r["Metric"] ?? "").trim() === flatRow.name,
          );
          if (!importedRow) continue; // already reported above
          const importedShare = Number(importedRow["Current Share %"]);
          if (Math.abs(importedShare - flatRow.currentShare) > 0.01) {
            shareErrors.push(
              `"${flatRow.name}": expected ${flatRow.currentShare}%, got ${importedShare}%.`,
            );
          }
        }
        if (shareErrors.length > 0) {
          errors.push({
            message: `Current Share % must not be changed. Mismatch in: ${shareErrors.join(" ")}`,
          });
        }

        if (errors.length > 0) {
          return { ok: false, errors };
        }

        const rowCount = jsonRows.length;
        return {
          ok: true,
          summary: `Validated — ${rowCount} metric row${rowCount !== 1 ? "s" : ""} parsed. Adjustment values will be applied after import.`,
        };
      } catch {
        return {
          ok: false,
          errors: [{ message: "Could not read the file. Ensure it is a valid .xlsx file." }],
        };
      }
    },
    [rows],
  );

  // ── FOR-027: Apply imported Excel data to rows state ─────────────────────────
  /**
   * Parses the validated file and patches each MetricRow's propagationPct and
   * adjustmentUSD from the imported values, preserving tree structure and
   * currentShare (which is read-only per spec).
   */
  const handleMetricImport = useCallback(
    (file: File) => {
      file.arrayBuffer().then((buffer) => {
        const workbook = XLSX.read(buffer, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        if (!sheetName) return;
        const sheet = workbook.Sheets[sheetName];
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: "",
        });

        // Build a lookup from metric name → { propagationPct, adjustmentUSD }
        const amountColKey = Object.keys(jsonRows[0] ?? {}).find((k) =>
          k.startsWith("Adjustment Amount"),
        );
        const patchMap = new Map<
          string,
          { propagationPct: number; adjustmentUSD: number }
        >();
        for (const row of jsonRows) {
          const name = String(row["Metric"] ?? "").trim();
          if (!name) continue;
          const pct = Number(row["Adjustment Percentage (%)"]) || 0;
          const usd = amountColKey ? Number(row[amountColKey]) || 0 : 0;
          patchMap.set(name, { propagationPct: pct, adjustmentUSD: usd });
        }

        // Recursively apply patches to the tree
        const applyPatch = (r: MetricRow): MetricRow => {
          const patch = patchMap.get(r.name);
          return {
            ...r,
            propagationPct: patch !== undefined ? patch.propagationPct : r.propagationPct,
            adjustmentUSD: patch !== undefined ? patch.adjustmentUSD : r.adjustmentUSD,
            children: r.children?.map(applyPatch),
          };
        };

        setRows((prev) => prev.map(applyPatch));
        setDraftValues(new Map());
      });
    },
    [],
  );

  const handleResizeStart = (
    event: React.MouseEvent<HTMLSpanElement>,
    key: SortKey,
  ) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = columnWidths[key];

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const nextWidth = Math.max(160, startWidth + moveEvent.clientX - startX);
      setColumnWidths((prev) => ({ ...prev, [key]: nextWidth }));
    };

    const handleMouseUp = () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  const rootRef = useRef<HTMLDivElement>(null);

  return (
    <div ref={rootRef} className="metrics-hierarchy">
      {/* ── Section details row: description + reset + view switcher ── */}
      <div className="mh-section-details">
        <p className="mh-description">
          Adjust metrics in the hierarchy. Percentages reflect current revenue.
          Select a node to edit its percentage.
        </p>
        <div className="mh-section-actions">
          <div className="mh-reset-btn-wrapper">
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
          <ContentSwitcher
            selectedIndex={viewIndex}
            onChange={({ index }) => setViewIndex(index as number)}
            size="sm"
            className="mh-view-switcher"
          >
            <IconSwitch name="list" text="List view">
              <TableOfContents size={16} />
            </IconSwitch>
            <IconSwitch name="flow" text="Flow view">
              <Flow size={16} />
            </IconSwitch>
          </ContentSwitcher>
        </div>
      </div>

      {/* ── Flow view (always mounted; hidden when table view is active) ── */}
      <div style={{ display: viewIndex === 1 ? undefined : "none" }}>
        <MetricFlowView
          rows={rows}
          onRowsChange={setRows}
          adjustmentLabel={adjustmentLabel}
          isVisible={viewIndex === 1}
          autoBalance={autoBalance}
          autoBalanceError={autoBalanceError}
          adjustIn={adjustIn}
          onAutoBalanceChange={(checked) => {
            setAutoBalance(checked);
            setDraftValues(new Map());
            activeInputKeyRef.current = null;
            if (checked) {
              setLastEditedId(null);
              // Toggling ON alone does not trigger recalculation per spec —
              // recalculation happens only when the user exits an edited cell.
              // Do NOT clear autoBalanceError — if the data is already out of
              // sync the overflow banner must remain visible after toggling ON.
            }
            // Do NOT clear autoBalanceError on toggle-off either — the banner
            // must remain visible so the user knows values are still out of sync.
          }}
        />
      </div>

      {/* ── Table view (always mounted; hidden when flow view is active) ── */}
      <div style={{ display: viewIndex === 0 ? undefined : "none" }}>
        <>
          {/* ── Toggle + Toggletip row ── */}
          <div className="mh-toggle-row">
            <Toggle
              id="mh-auto-balance"
              toggled={autoBalance}
              onToggle={(checked) => {
                setAutoBalance(checked);
                setDraftValues(new Map());
                activeInputKeyRef.current = null;
                if (checked) {
                  setLastEditedId(null);
                  // Toggling ON alone does not trigger recalculation per spec —
                  // recalculation happens only when the user exits an edited cell.
                  // Do NOT clear autoBalanceError — if the data is already out of
                  // sync the overflow banner must remain visible after toggling ON.
                }
                // Do NOT clear autoBalanceError on toggle-off either — the banner
                // must remain visible so the user knows values are still out of sync.
              }}
              size="sm"
              labelText="Auto-balance"
              hideLabel
            />
            <AutoBalanceTooltip align="bottom" message={AUTO_BALANCE_MESSAGE_METRIC} />
          </div>

          {/* ── Inline deviation banner ── */}
          {(diffUSD !== null || diffPct !== null || autoBalanceError !== null) && (() => {
            const rootUSD = rows[0]?.adjustmentUSD ?? 0;

            const titleParts: string[] = [];
            const subtitleParts: string[] = [];

            // Auto-balance overflow: the entered value exceeded the parent total.
            // autoBalanceSiblings keeps the child sum equal to the parent (by
            // redistributing siblings to negative values), so diffUSD stays null.
            // We surface the overflow via autoBalanceError instead.
            if (autoBalanceError !== null && autoBalanceError.field === "adjustmentUSD") {
              const parentUSD = findParentUSD(autoBalanceError.id, rows);
              if (parentUSD !== null) {
                const overBy = autoBalanceError.value - parentUSD;
                const absOver = Math.abs(overBy);
                const rawPct = parentUSD !== 0 ? (absOver / Math.abs(parentUSD)) * 100 : 0;
                const pctOfRoot = rawPct === 0 ? "0" : rawPct < 0.01 ? rawPct.toPrecision(2) : rawPct.toFixed(2);
                titleParts.push(
                  `Adjustment Value over by ${fmtAmt(absOver)} (${pctOfRoot}%)`
                );
                subtitleParts.push(
                  `Reduce the Adjustment Value to total ${fmtAmt(parentUSD)}`
                );
              }
            } else if (autoBalanceError !== null && autoBalanceError.field === "propagationPct") {
              const overBy = autoBalanceError.value - 100;
              const absOver = Math.abs(overBy);
              titleParts.push(`Adjustment Percentage over by ${absOver.toLocaleString("en-US")}%`);
              subtitleParts.push(`Reduce the Adjustment Percentage to total 100%`);
            } else {
              if (diffUSD !== null) {
                const absUSD = Math.abs(diffUSD);
                const isOver = diffUSD > 0;
                const rawPct = rootUSD !== 0 ? (absUSD / Math.abs(rootUSD)) * 100 : 0;
                const pctOfRoot = rawPct === 0 ? "0" : rawPct < 0.01 ? rawPct.toPrecision(2) : rawPct.toFixed(2);
                const levelLabel = failingLevelName ? ` under ${failingLevelName}` : "";
                titleParts.push(
                  isOver
                    ? `Adjustment Value over by ${fmtAmt(absUSD)} (${pctOfRoot}%)${levelLabel}`
                    : `Adjustment Value under by ${fmtAmt(absUSD)} (${pctOfRoot}%)${levelLabel}`
                );
                subtitleParts.push(
                  isOver
                    ? `Reduce the Adjustment Value to total ${fmtAmt(rootUSD)}${levelLabel}`
                    : `Increase the Adjustment Value to total ${fmtAmt(rootUSD)}${levelLabel}`
                );
              }
            }

            if (diffPct !== null && diffUSD === null) {
              const absPct = Math.abs(diffPct);
              const isOver = diffPct > 0;
              const levelLabel = failingLevelName ? ` under ${failingLevelName}` : "";
              titleParts.push(
                isOver
                  ? `Adjustment Percentage over by ${absPct.toLocaleString("en-US")}%${levelLabel}`
                  : `Adjustment Percentage under by ${absPct.toLocaleString("en-US")}%${levelLabel}`
              );
              // Children's % always sums to 100 (their share of the parent envelope),
              // so the target in the subtitle is always 100, never -100.
              subtitleParts.push(
                isOver
                  ? `Reduce the Adjustment Percentage to total 100%${levelLabel}`
                  : `Increase the Adjustment Percentage to total 100%${levelLabel}`
              );
            }

            return (
              <InlineNotification
                kind="error"
                title={`${titleParts.join(" and ")}.`}
                subtitle={subtitleParts.join(" and ").concat(".")}
                lowContrast
                hideCloseButton
                className="mh-error-notification"
              />
            );
          })()}

          {/* ── Data table ── */}
          <DataTable
            rows={paginatedRows as unknown as { id: string }[]}
            headers={[
              { key: "name",          header: "Metric" },
              { key: "currentShare",  header: "Current share %" },
              { key: "propagationPct",header: "Adjustment Percentage (%)" },
              { key: "adjustmentUSD", header: adjustmentLabel },
            ]}
            isSortable={false}
          >
            {({ getTableProps }) => (
              <TableContainer className="mh-table-container">
                <TableToolbar size="sm">
                  <TableToolbarContent>
                    <TableToolbarSearch
                      placeholder="Search metrics..."
                      value={searchQuery}
                      onChange={(e) => {
                        if (e && typeof e === "object" && "target" in e) {
                          setSearchQuery((e as React.ChangeEvent<HTMLInputElement>).target.value);
                          setPage(1);
                        }
                      }}
                      persistent={true}
                    />
                    <MenuButton
                      label="Actions"
                      kind="primary"
                      size="sm"
                      menuAlignment="bottom-end"
                      className="mh-toolbar__menu-btn"
                      menuTarget={rootRef.current ?? undefined}
                    >
                      {METRIC_ACTIONS.map((action) => (
                        <MenuItem
                          key={action.id}
                          label={action.label}
                          onClick={() => handleActionClick(action.id)}
                        />
                      ))}
                    </MenuButton>
                  </TableToolbarContent>
                </TableToolbar>

                {/* table-layout:fixed so explicit widths are respected */}
                <div style={{ tableLayout: "fixed", width: "100%", display: "table" }}>
                  <Table {...getTableProps()} size="lg" useZebraStyles={false}>
                    <TableHead>
                      <TableRow>
                        {(["name", "currentShare", "propagationPct", "adjustmentUSD"] as SortKey[]).map((colKey) => {
                          const labelMap: Record<SortKey, string> = {
                            name:          "Metric",
                            currentShare:  "Current share %",
                            propagationPct:"Adjustment Percentage (%)",
                            adjustmentUSD: adjustmentLabel,
                          };
                          return (
                            <TableHeader
                              key={colKey}
                              style={{ width: columnWidths[colKey], position: "relative", overflow: "hidden" }}
                              className="mh-th-resizable"
                            >
                              <span className="mh-th-label">{labelMap[colKey]}</span>
                              <span
                                className="mh-column-resizer"
                                onMouseDown={(event) => handleResizeStart(event, colKey)}
                                aria-hidden="true"
                              />
                            </TableHeader>
                          );
                        })}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {metricHierarchyLoading ? (
                        <TableRow>
                          <TableCell colSpan={4} className="mh-empty-cell">
                            Loading metric data…
                          </TableCell>
                        </TableRow>
                      ) : paginatedRows.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} className="mh-empty-cell">
                            {searchQuery.trim()
                              ? `No rows match "${searchQuery.trim()}".`
                              : "No metric data available."}
                          </TableCell>
                        </TableRow>
                      ) : paginatedRows.map((row) => {
                        return (
                        <TableRow key={row.id} className={`mh-tr--depth-${row.depth}`}>

                          {/* Metric name with inline expander */}
                          <TableCell style={{ width: columnWidths.name, overflow: "hidden" }}>
                            <div
                              className="mh-metric-cell"
                              style={{ paddingLeft: `${row.depth * 24}px` }}
                            >
                              {hasChildren(row) ? (
                                <button
                                  className="mh-expander"
                                  onClick={() => toggleExpand(row.id)}
                                  aria-label={isExpanded(row.id) ? `Collapse ${row.name}` : `Expand ${row.name}`}
                                >
                                  {isExpanded(row.id) ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                </button>
                              ) : (
                                <span className="mh-expander-placeholder" />
                              )}
                              <span className={`mh-metric-name${row.depth === 0 ? " mh-metric-name--root" : ""}`}>{row.name}</span>
                            </div>
                          </TableCell>

                          {/* Current share % */}
                          <TableCell style={{ width: columnWidths.currentShare, overflow: "hidden" }} className="mh-td--current-share">
                            {row.currentShare}
                          </TableCell>

                          {/* Adjustment Percentage Propagation % */}
                          <TableCell style={{ width: columnWidths.propagationPct, overflow: "hidden" }}>
                            {row.depth === 0 ? (
                              // Root row: reflect sign of adjustment total in the read-only display.
                              // When computedAmount is 0 the adjustment is zero, so display 0.
                              <span className="mh-plain-value">{computedAmount === 0 ? 0 : rootAmountSign * row.propagationPct}</span>
                            ) : (
                              <div
                                className="mh-input-cell"
                                onBlur={(e) => {
                                  if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                                  const draftKey = `${row.id}-pct`;
                                  const draft = draftValues.get(draftKey);
                                  activeInputKeyRef.current = null;
                                  if (draft !== undefined) {
                                    // draft is in display-space (signed by rootAmountSign).
                                    // Convert back to internal propagationPct:
                                    //   internalPct = rootAmountSign × displayValue
                                    // This keeps the math layer unaware of the display sign.
                                    const displayClamped = Math.max(-100, Math.min(100, draft));
                                    const internalPct = rootAmountSign * displayClamped;
                                    handleFieldChange(row.id, "propagationPct", internalPct);
                                    setDraftValues((prev) => {
                                      const next = new Map(prev);
                                      next.delete(draftKey);
                                      return next;
                                    });
                                  }
                                }}
                              >
                                <NumberInput
                                  id={`mh-pct-${row.id}`}
                                  // Display = rootAmountSign × internalPropagationPct.
                                  // When root total is negative, 50 shows as −50.
                                  value={
                                    draftValues.has(`${row.id}-pct`)
                                      ? draftValues.get(`${row.id}-pct`)!
                                      : computedAmount === 0 ? 0 : rootAmountSign * row.propagationPct
                                  }
                                  min={-100}
                                  max={100}
                                  step={1}
                                  label={`Propagation for ${row.name}`}
                                  hideLabel
                                  size="sm"
                                  invalid={
                                    (!autoBalance && row.id === lastEditedId && diffPct !== null) ||
                                    (autoBalance && autoBalanceError?.id === row.id && autoBalanceError?.field === "propagationPct")
                                  }
                                  invalidText=""
                                  onChange={(_e, state) => {
                                    const s = state as { value: string | number; direction?: string };
                                    const val = Number(s.value);
                                    const isStepperClick = (_e as unknown as Event).type === "click";
                                    if (isStepperClick) {
                                      // Stepper operates on the display-space value.
                                      // Convert back: internalPct = rootAmountSign × steppedDisplayValue
                                      activeInputKeyRef.current = null;
                                      setDraftValues((prev) => {
                                        const next = new Map(prev);
                                        next.delete(`${row.id}-pct`);
                                        return next;
                                      });
                                      handleFieldChange(row.id, "propagationPct", rootAmountSign * val);
                                    } else {
                                      // Buffer display-space draft; convert on blur.
                                      activeInputKeyRef.current = `${row.id}-pct`;
                                      setDraftValues((prev) => new Map(prev).set(`${row.id}-pct`, val));
                                      if (autoBalance) {
                                        setAutoBalanceError(Math.abs(val) > 100
                                          ? { id: row.id, field: "propagationPct", value: rootAmountSign * val }
                                          : null);
                                      }
                                    }
                                  }}
                                />
                              </div>
                            )}
                          </TableCell>

                          {/* Adjustment Amount USD */}
                          <TableCell style={{ width: columnWidths.adjustmentUSD, overflow: "hidden" }}>
                            {row.depth === 0 ? (
                              <span className="mh-plain-value">
                                {row.adjustmentUSD.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                              </span>
                            ) : (
                              <div
                                className="mh-input-cell"
                                onBlur={(e) => {
                                  // Skip commit when focus moves to a sibling element inside
                                  // this same cell (e.g. a Carbon NumberInput stepper button).
                                  if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                                  const draftKey = `${row.id}-usd`;
                                  const draft = draftValues.get(draftKey);
                                  activeInputKeyRef.current = null;
                                  if (draft !== undefined) {
                                    handleFieldChange(row.id, "adjustmentUSD", draft);
                                    setDraftValues((prev) => {
                                      const next = new Map(prev);
                                      next.delete(draftKey);
                                      return next;
                                    });
                                  }
                                }}
                              >
                                <NumberInput
                                  id={`mh-usd-${row.id}`}
                                  value={draftValues.get(`${row.id}-usd`) ?? row.adjustmentUSD}
                                  min={undefined}
                                  step={1}
                                  label={`Adjustment amount for ${row.name}`}
                                  hideLabel
                                  size="sm"
                                  invalid={
                                    (!autoBalance && row.id === lastEditedId && diffUSD !== null) ||
                                    (autoBalance && autoBalanceError?.id === row.id && autoBalanceError?.field === "adjustmentUSD")
                                  }
                                  invalidText=""
                                  onChange={(_e, state) => {
                                    const s = state as { value: string | number; direction?: string };
                                    const val = Number(s.value);
                                    // Carbon sets direction on EVERY onChange (keyboard AND stepper).
                                    // The only reliable way to detect a real stepper button click
                                    // is the native event type: stepper fires "click" (MouseEvent),
                                    // keyboard fires "input"/"change". Never use direction alone.
                                    const isStepperClick = (_e as unknown as Event).type === "click";
                                    if (isStepperClick) {
                                      // Real stepper click — clear draft and commit immediately.
                                      activeInputKeyRef.current = null;
                                      setDraftValues((prev) => {
                                        const next = new Map(prev);
                                        next.delete(`${row.id}-usd`);
                                        return next;
                                      });
                                      handleFieldChange(row.id, "adjustmentUSD", val);
                                    } else {
                                      // Keyboard typing — mark active, buffer draft, commit on blur.
                                      activeInputKeyRef.current = `${row.id}-usd`;
                                      setDraftValues((prev) => new Map(prev).set(`${row.id}-usd`, val));
                                      // Show overflow error immediately while typing (auto-balance ON).
                                      // Sibling rebalance still only happens on blur — we only update
                                      // the error banner here so the user gets instant feedback.
                                      if (autoBalance) {
                                        const parentUSD = findParentUSD(row.id, rows);
                                        const exceeds = parentUSD !== null && Math.abs(val) > Math.abs(parentUSD);
                                        if (exceeds) {
                                          setAutoBalanceError({ id: row.id, field: "adjustmentUSD", value: val });
                                        } else {
                                          setAutoBalanceError(null);
                                        }
                                      }
                                    }
                                  }}
                                />
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                {visibleRows.length > 0 && (
                  <Pagination
                    page={page}
                    pageSize={pageSize}
                    pageSizes={DEFAULT_PAGE_SIZES}
                    totalItems={visibleRows.length}
                    onChange={({ page, pageSize }) => {
                      setPage(page);
                      setPageSize(pageSize);
                    }}
                  />
                )}
              </TableContainer>
            )}
          </DataTable>
        </>
      </div>

      {/* ── Import Excel Modal ── */}
      <ImportExcelModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onValidate={validateMetricImport}
        onImport={handleMetricImport}
      />

      {/* ── Reset Confirmation Modal ── */}
      <ResetModal
        open={resetModalOpen}
        heading="Reset metric propagation?"
        description= "Propagation percentages return to the AI-suggested distribution based on the current expense split. The period, adjustment value, and dimension propagation are not affected."
        onRequestSubmit={handleReset}
        onRequestClose={() => setResetModalOpen(false)}
      />
    </div>
  );
};

export default MetricHierarchy;
