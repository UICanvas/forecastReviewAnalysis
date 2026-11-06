import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import type { StateType } from "../../../../types/globalTypes";
import {
  Button,
  Column,
  DataTable,
  DatePicker,
  DatePickerInput,
  Dropdown,
  Grid,
  InlineNotification,
  MenuButton,
  MenuItem,
  NumberInput,
  Pagination,
  RadioButton,
  RadioButtonGroup,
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
import { Reset } from "@carbon/icons-react";
import AutoBalanceTooltip, {
  AUTO_BALANCE_MESSAGE_PERIOD,
} from "../../../shared/AutoBalanceTooltip";
import ResetModal from "../../../modals/ResetModal";
import ImportExcelModal from "../../../shared/ImportExcelModal";
import { downloadAsXlsx } from "../../../../Utilities/downloadXlsx";
import "./PeriodAndAmount.scss";

// ── Types ─────────────────────────────────────────────────────────────────────

interface PeriodRow {
  period: string;
  /** Static snapshot of the period's share before any adjustment — never mutated. */
  currentShare: number;
  amount: number;
  percentage: number;
  status: "Balanced" | "Exceeded";
}

// ── Constants ─────────────────────────────────────────────────────────────────

// Column definitions with default widths (px)
const PERIOD_COLS = [
  { key: "period", header: "Period", defaultWidth: 200 },
  { key: "currentShare", header: "Current Share %", defaultWidth: 180 },
  { key: "percentage", header: "Adjustment Percentage (%)", defaultWidth: 280 },
  { key: "amount", header: "Adjustment Amount", defaultWidth: 280 },
] as const;

type PeriodColKey = (typeof PERIOD_COLS)[number]["key"];

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Build fiscal period dropdown items from the Period-and-Amount API rows.
 * Each row supplies `fiscal_year_month` (dropdown label) and `forecast_value`
 * (used for currentShare and sumOfForecastValues calculations).
 */
function buildFiscalPeriodsFromAdjApi(
  rows: Array<{ fiscal_year_month: string; forecast_value: number; date_id?: number }> | null | undefined,
): Array<{ id: string; label: string; forecastTotal: number; dateId?: number }> {
  if (!rows?.length) return [];
  return rows.map((r) => ({
    id: r.fiscal_year_month.toLowerCase().replace(/\s+/g, "-"),
    label: r.fiscal_year_month,
    forecastTotal: r.forecast_value ?? 0,
    dateId: r.date_id,
  }));
}

/**
 * Build the initial PeriodRow table rows from the fiscal periods list.
 * `currentShare` reflects each period's real proportion of the total
 * forecast (based on API values), not a flat equal split.
 * Amounts start at 0 — seeded later when computedAmount is known.
 */
function buildInitialRows(
  fiscalPeriods: Array<{ id: string; label: string; forecastTotal: number }>,
): PeriodRow[] {
  if (fiscalPeriods.length === 0) return [];
  const grandTotal = fiscalPeriods.reduce((s, p) => s + p.forecastTotal, 0);
  return fiscalPeriods.map((p) => {
    const currentShare =
      grandTotal > 0
        ? parseFloat(((p.forecastTotal / grandTotal) * 100).toFixed(2))
        : parseFloat((100 / fiscalPeriods.length).toFixed(2));
    return {
      period: p.label,
      currentShare,
      amount: 0,
      percentage: 0,
      status: "Balanced" as const,
    };
  });
}

/**
 * Distribute `totalAmount` across rows proportionally using each row's
 * `currentShare` as the weight.
 *
 * Rounding strategy — Largest-Remainder Method:
 *   Pass 1 (percentage, 0.01 % resolution):
 *     Compute raw % = (share / totalShare) × 100 for each row. Multiply by
 *     100 to obtain integer "hundredths-of-a-percent" units, apply
 *     distributeExactly so the column sums exactly to 10 000 units (= 100 %),
 *     then divide back by 100 to get the 2-dp display value.
 *
 *   Pass 2 (amount, cent resolution):
 *     Compute raw cents = (pct / 100) × totalCents for each row and apply
 *     distributeExactly so the column sums exactly to totalCents (= totalAmount).
 *     The per-row amount is then fromCents(exactCents[i]) — guaranteed to match
 *     pctToUSD(percentage, totalAmount) within the cent tolerance.
 *
 * Both columns are reconciled by distributing the rounding correction across
 * the rows with the largest fractional remainders (not dumping it all on the
 * last row), so no single period absorbs a disproportionate $0.01 adjustment.
 */

/** Round a cent-level integer array and reconcile via largest-remainder. */
function distributeExactlyCents(rawValues: number[], targetCents: number): number[] {
  const rounded   = rawValues.map((v) => Math.round(v));
  const diff      = targetCents - rounded.reduce((s, v) => s + v, 0);
  if (diff === 0) return rounded;
  const remainders = rawValues.map((v, i) => ({ i, r: v - Math.round(v) }));
  const sorted = diff > 0
    ? [...remainders].sort((a, b) => b.r - a.r)
    : [...remainders].sort((a, b) => a.r - b.r);
  const result = [...rounded];
  for (let step = 0; step < Math.abs(diff); step++) {
    result[sorted[step % sorted.length].i] += diff > 0 ? 1 : -1;
  }
  return result;
}

function distributeByShare(
  rows: PeriodRow[],
  totalAmount: number,
): PeriodRow[] {
  if (rows.length === 0) return rows;
  // When totalAmount is 0, all percentages and amounts must be 0.
  if (totalAmount === 0) {
    return rows.map((row) => ({
      ...row,
      amount: 0,
      percentage: 0,
      status: "Balanced" as const,
    }));
  }
  const totalShare = rows.reduce((s, r) => s + r.currentShare, 0);
  if (totalShare === 0) return rows;

  // ── Pass 1: amount (cent) via largest-remainder — source of truth (spec §4) ─
  // Distribute totalCents proportionally by currentShare weight. Amount is the
  // value that must be exact; percentage is derived from it afterward.
  const totalCents = Math.round(totalAmount * 100);
  const rawCents   = rows.map((r) => (r.currentShare / totalShare) * totalCents);
  const exactCents = distributeExactlyCents(rawCents, totalCents);

  // ── Pass 2: percentage derived from amount (spec §4) ─────────────────────
  // Divide by |totalCents| (not totalCents) so the sign of the percentage
  // matches the sign of the amount — i.e. negative baseline → negative %.
  // Using totalCents directly cancels the signs (neg/neg = pos), which is wrong.
  const absTotalCents = Math.abs(totalCents);
  const percentages = exactCents.map((c) =>
    parseFloat(((c / absTotalCents) * 100).toFixed(2)),
  );

  return rows.map((row, idx) => ({
    ...row,
    percentage: percentages[idx],
    amount: parseFloat((exactCents[idx] / 100).toFixed(2)),
    status: "Balanced" as const,
  }));
}

const AMOUNT_STEP = 1;
const DEFAULT_PAGE_SIZES = [15, 20, 25];

// ── Props ─────────────────────────────────────────────────────────────────────

export interface PeriodAndAmountHandle {
  reset: () => void;
}

interface PeriodAndAmountProps {
  onReset?: (resetFn: () => void) => void;
  /** Called whenever the computed total adjustment amount changes. */
  onComputedAmountChange?: (amount: number) => void;
  /** Called whenever the selected period range label changes, e.g. "FY26 M04 – FY27 M09". */
  onPeriodRangeChange?: (label: string) => void;
  /** Called whenever the adjustment value/percentage label changes, e.g. "0% (0 $M)". */
  onAdjustmentChange?: (label: string) => void;
  /** Called whenever the "Adjust in" radio selection changes. */
  onAdjustInChange?: (val: "percentage" | "amount") => void;
  /**
   * Called whenever the selected fiscal period start/end date IDs change.
   * The parent uses these to re-fetch the metric-hierarchy API with the
   * correct period_start_date_id / period_end_date_id query params.
   */
  onPeriodDateIdsChange?: (startDateId: number | undefined, endDateId: number | undefined) => void;
  /**
   * Emits the section's validation state whenever the row sums (amount / %)
   * drift from the fixed baseline. Mirrors the MetricHierarchy contract so the
   * parent can gate Apply Adjustments on all three sections uniformly.
   *   isValid  = diffAmount === null && diffPct === null
   *   message  = human-readable description, or null when valid
   */
  onValidationChange?: (state: { isValid: boolean; message: string | null }) => void;
  /**
   * Pre-populated data from a saved adjustment (Fetch Saved Adjustment endpoint).
   * When provided, the form fields are seeded with the saved values on first render.
   */
  savedData?: import("../../../../types/globalTypes").SavedPeriodAndAmount | null;
}

// ── Component ─────────────────────────────────────────────────────────────────

const PeriodAndAmount = ({
  onReset,
  onComputedAmountChange,
  onPeriodRangeChange,
  onAdjustmentChange,
  onAdjustInChange,
  onPeriodDateIdsChange,
  onValidationChange,
  savedData,
}: PeriodAndAmountProps) => {
  const rootRef = useRef<HTMLDivElement>(null);

  // ── API-derived fiscal periods ────────────────────────────────────────────────
  /** Period-and-Amount API response — sole source of truth for all table data */
  const periodAndAmountRows = useSelector(
    (state: StateType) => state.forecastAdjustments.periodAndAmount?.rows ?? null,
  );

  /** True while the period-and-amount API call is in-flight */
  const periodAndAmountLoading = useSelector(
    (state: StateType) => state.forecastAdjustments.periodAndAmountLoading,
  );

  /**
   * metric_unit for the adjustment's metric, looked up from forecastReviewFilters
   * using the metric_id supplied by the /period-and-amount page_level_filter.
   * This keeps label derivation tied to the adjustment API context only.
   */
  const periodAndAmountMetricUnit = useSelector((state: StateType) => {
    const metricId = state.forecastAdjustments.periodAndAmount?.page_level_filter?.metric_id;
    if (!metricId) return null;
    return (
      state.forecastInsights.forecastReviewFilters?.available_metrics?.find(
        (m) => m.metric_id === metricId,
      )?.metric_unit ?? null
    );
  });

  /**
   * Dynamic column/input label for the Adjustment Amount column.
   * Derived from metric_unit resolved via the /period-and-amount page_level_filter.
   *   - API not loaded         → "Adjustment Amount"
   *   - metric_unit Percentage → "Adjustment Amount (%)"
   *   - metric_unit Currency   → "Adjustment Amount ($)"
   *   - metric_unit other      → "Adjustment Amount"
   */
  const adjustmentAmountLabel = useMemo(() => {
    if (!periodAndAmountMetricUnit) return "Adjustment Amount";
    if (periodAndAmountMetricUnit === "Percentage") return "Adjustment Amount (%)";
    if (periodAndAmountMetricUnit === "Currency") return "Adjustment Amount ($)";
    return "Adjustment Amount";
  }, [periodAndAmountMetricUnit]);

  /**
   * Unit suffix shown after the computed amount value, derived directly from
   * adjustmentAmountLabel — e.g. "$", "%", or "" when no API unit.
   * Extracted by reading the content inside the trailing parentheses, if any.
   */
  const computedAmountUnit = useMemo(() => {
    const match = adjustmentAmountLabel.match(/\(([^)]+)\)$/);
    return match ? match[1] : "";
  }, [adjustmentAmountLabel]);

  /**
   * Dropdown items for the fiscal period start/end pickers.
   * Built exclusively from the /period-and-amount API rows.
   */
  const fiscalPeriods = useMemo(() => {
    return buildFiscalPeriodsFromAdjApi(periodAndAmountRows);
  }, [periodAndAmountRows]);

  /** Initial table rows rebuilt whenever the API data changes. */
  const initialRows = useMemo(
    () => buildInitialRows(fiscalPeriods),
    [fiscalPeriods],
  );

  // ── Form state ────────────────────────────────────────────────────
  const [periodType, setPeriodType] = useState<"fiscal" | "calendar">("fiscal");
  const [adjustIn, setAdjustIn] = useState<"percentage" | "amount">(
    "percentage",
  );
  const [fiscalStart, setFiscalStart] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [fiscalEnd, setFiscalEnd] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [calendarStart, setCalendarStart] = useState<string>("");
  const [calendarEnd, setCalendarEnd] = useState<string>("");
  const [adjustmentPct, setAdjustmentPct] = useState(0);
  const [adjustmentAmt, setAdjustmentAmt] = useState(0);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [autoBalance, setAutoBalance] = useState(true);
  const [rows, setRows] = useState<PeriodRow[]>([]);
  /**
   * Tracks the (amount, rangeStart, rangeEnd) combination that was last used
   * to seed the rows. Re-seeding fires whenever any of these three change —
   * not just when the amount changes — so switching the period range always
   * redistributes the values across the new set of rows.
   */
  const [lastSeeded, setLastSeeded] = useState<{
    amount: number | null;
    start: number;
    end: number;
  }>({ amount: null, start: -1, end: -1 });
  /**
   * Draft values keyed by `"${rowIndex}-pct"` or `"${rowIndex}-amount"`.
   * Updated on every keystroke (onChange); committed to rows state on cell exit (onBlur).
   * Toggling auto-balance or resetting clears this map.
   */
  const [draftValues, setDraftValues] = useState<Map<string, number>>(new Map());
  /**
   * Ref tracking which input is currently being typed into (its draft key).
   * Using a ref (not state) is critical: it updates synchronously so the very
   * next onChange can already read the correct value without waiting for a
   * React re-render. Mirrors MetricHierarchy's activeInputKeyRef.
   */
  const activeInputKeyRef = useRef<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  /**
   * Whenever the API delivers (or updates) fiscal periods, initialise the
   * start/end dropdowns and the table rows.  We only do this when the list
   * changes so that in-progress user edits are not wiped on every render.
   */
  useEffect(() => {
    if (fiscalPeriods.length === 0) return;
    setFiscalStart(fiscalPeriods[0]);
    setFiscalEnd(fiscalPeriods[fiscalPeriods.length - 1]);
    setRows(buildInitialRows(fiscalPeriods));
  }, [fiscalPeriods]);

  /**
   * Seed form fields from saved adjustment data when it arrives.
   * Runs whenever savedData changes (e.g. after the fetch completes).
   * Does nothing when savedData is null/undefined (fresh form case).
   */
  useEffect(() => {
    if (!savedData) return;

    // Seed period type
    const savedPeriodType = savedData.period_type?.toUpperCase() === "FISCAL"
      ? "fiscal"
      : savedData.period_type?.toUpperCase() === "CALENDAR"
        ? "calendar"
        : "fiscal";
    setPeriodType(savedPeriodType as "fiscal" | "calendar");

    // Seed adjust-in mode
    const savedAdjustIn = savedData.adjust_mode?.toUpperCase() === "AMOUNT"
      ? "amount"
      : "percentage";
    setAdjustIn(savedAdjustIn as "percentage" | "amount");
    onAdjustInChange?.(savedAdjustIn as "percentage" | "amount");

    // Seed top-level adjustment values
    if (savedAdjustIn === "percentage") {
      setAdjustmentPct(savedData.adjustment_percentage ?? 0);
    } else {
      setAdjustmentAmt(savedData.adjustment_amount ?? 0);
    }

    // Seed fiscal period dropdowns from saved start/end labels
    if (savedPeriodType === "fiscal" && fiscalPeriods.length > 0) {
      const startItem = fiscalPeriods.find(
        (p) => p.label === savedData.fiscal_year_month_start,
      );
      const endItem = fiscalPeriods.find(
        (p) => p.label === savedData.fiscal_year_month_end,
      );
      if (startItem) setFiscalStart(startItem);
      if (endItem) setFiscalEnd(endItem);
    }

    // Seed per-row adjustment percentages from the saved rows array
    if (savedData.rows?.length) {
      setRows((prev) => {
        if (prev.length === 0) return prev;
        // Build a map from fiscal_year_month → adjustment_percentage for fast lookup
        const savedPctMap = new Map<string, number>(
          savedData.rows.map((r) => [r.fiscal_year_month, r.adjustment_percentage]),
        );
        return prev.map((row) => {
          const savedPct = savedPctMap.get(row.period);
          if (savedPct === undefined) return row;
          // Derive amount from percentage × baseline (sumOfForecastValues is not
          // available here; use 0 as amount — will be recalculated by seeding effect)
          return { ...row, percentage: savedPct };
        });
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedData]);

  /**
   * Tracks the index of the row the user last edited (toggle OFF only).
   * Only that row's Amount and Percentage inputs turn red when the totals
   * diverge from the target.  null = nothing edited yet / after reset.
   */
  const [lastEditedRow, setLastEditedRow] = useState<number | null>(null);

  /**
   * Per-row ceiling breach — mirrors MetricHierarchy's autoBalanceError. Fires
   * when a single row's absolute value exceeds the baseline's absolute value
   * (spec §8: "Row Amounts must never exceed the Computed Adjustment Amount in
   * absolute value"). Especially important when baseline is 0: any non-zero
   * row is by definition an overflow, and auto-balance masks this in the diff-
   * based checks because it keeps total = baseline = 0.
   */
  const [overflowError, setOverflowError] = useState<{
    rowIndex: number;
    field: "amount" | "percentage";
    value: number;
  } | null>(null);

  // ── Column resize state ───────────────────────────────────────────
  const [colWidths, setColWidths] = useState<Record<PeriodColKey, number>>(
    () =>
      Object.fromEntries(
        PERIOD_COLS.map((c) => [c.key, c.defaultWidth]),
      ) as Record<PeriodColKey, number>,
  );

  const resizeRef = useRef<{
    key: PeriodColKey;
    startX: number;
    startWidth: number;
  } | null>(null);

  // ── Derived ───────────────────────────────────────────────────────

  /** Index of the selected fiscal start in fiscalPeriods. */
  const fiscalStartIdx = useMemo(
    () => fiscalPeriods.findIndex((p) => p.id === fiscalStart?.id),
    [fiscalPeriods, fiscalStart],
  );

  /** Index of the selected fiscal end in fiscalPeriods. */
  const fiscalEndIdx = useMemo(
    () => fiscalPeriods.findIndex((p) => p.id === fiscalEnd?.id),
    [fiscalPeriods, fiscalEnd],
  );

  /**
   * Sum of forecast values for the selected start → end period range.
   * This is the baseline used for all computed-value (percentage ↔ amount)
   * calculations. Sourced exclusively from the /period-and-amount API rows.
   */
  const sumOfForecastValues = useMemo(() => {
    if (fiscalStartIdx < 0 || fiscalEndIdx < 0) return 0;

    const rangeLabels = new Set(
      fiscalPeriods.slice(fiscalStartIdx, fiscalEndIdx + 1).map((p) => p.label),
    );
    if (rangeLabels.size === 0) return 0;

    // Exclusively from Period-and-Amount API rows
    if (!periodAndAmountRows?.length) return 0;
    return periodAndAmountRows
      .filter((r) => rangeLabels.has(r.fiscal_year_month))
      .reduce((sum, r) => sum + (r.forecast_value ?? 0), 0);
  }, [periodAndAmountRows, fiscalPeriods, fiscalStartIdx, fiscalEndIdx]);

  /**
   * When the user switches to Amount mode, seed the adjustment amount input
   * with sumOfForecastValues so the default represents a 0% adjustment.
   * Re-seeds whenever the period range changes too.
   
  useEffect(() => {
    if (adjustIn === "amount" && sumOfForecastValues > 0) {
      setAdjustmentAmt(sumOfForecastValues);
    }
  }, [adjustIn, sumOfForecastValues]);
  */
  /**
   * Adjustment amount derived from the current inputs:
   *   - Percentage mode: (sumOfForecastValues × pct) / 100
   *   - Amount mode:     the value the user typed directly
   */
  const derivedAdjustmentAmt = useMemo(
    () =>
      adjustIn === "percentage"
        ? (sumOfForecastValues * adjustmentPct) / 100
        : adjustmentAmt,
    [adjustIn, sumOfForecastValues, adjustmentPct, adjustmentAmt],
  );

  /**
   * Derived adjustment percentage:
   *   - Percentage mode: the value the user typed directly
   *   - Amount mode:     (adjustmentAmt / sumOfForecastValues) × 100
   */
  const derivedAdjustmentPct = useMemo(
    () =>
      adjustIn === "amount"
        ? sumOfForecastValues > 0
          ? (adjustmentAmt / sumOfForecastValues) * 100
          : 0
        : adjustmentPct,
    [adjustIn, sumOfForecastValues, adjustmentAmt, adjustmentPct],
  );

  /**
   * Computed amount (percentage mode):
   *   = (sumOfForecastValues × pct) / 100  — the adjustment amount itself
   * Per spec: computedAmount = adjustmentAmount (NOT sum + adjustment)
   */
  const computedAmount = useMemo(
    () => derivedAdjustmentAmt,
    [derivedAdjustmentAmt],
  );

  // Notify parent whenever the computed total adjustment amount changes.
  useEffect(() => {
    onComputedAmountChange?.(computedAmount);
  }, [computedAmount, onComputedAmountChange]);

  // Notify parent whenever the selected period range changes.
  useEffect(() => {
    if (!onPeriodRangeChange) return;
    if (periodType === "fiscal") {
      const start = fiscalStart?.label ?? "";
      const end = fiscalEnd?.label ?? "";
      onPeriodRangeChange(
        start && end ? `${start} – ${end}` : start || end || "",
      );
    } else {
      const start = calendarStart ?? "";
      const end = calendarEnd ?? "";
      onPeriodRangeChange(
        start && end ? `${start} – ${end}` : start || end || "",
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodType, fiscalStart, fiscalEnd, calendarStart, calendarEnd]);

  // Notify parent whenever the selected fiscal period date IDs change so the
  // metric-hierarchy API can be re-fetched with the correct period bounds.
  useEffect(() => {
    if (!onPeriodDateIdsChange || periodType !== "fiscal") return;
    const startDateId = fiscalPeriods.find((p) => p.id === fiscalStart?.id)?.dateId;
    const endDateId = fiscalPeriods.find((p) => p.id === fiscalEnd?.id)?.dateId;
    onPeriodDateIdsChange(startDateId, endDateId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fiscalStart, fiscalEnd, fiscalPeriods, periodType]);

  // Notify parent whenever the adjustment value/percentage changes.
  useEffect(() => {
    if (!onAdjustmentChange) return;
    const amt = derivedAdjustmentAmt.toLocaleString("en-US", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
    // For currency units ($, $M): prefix symbol before number, e.g. "$100" or "$1,234 M"
    const formattedAmt = computedAmountUnit?.startsWith("$")
      ? `$${amt}${computedAmountUnit.length > 1 ? ` ${computedAmountUnit.slice(1)}` : ""}`
      : `${amt}${computedAmountUnit ? ` ${computedAmountUnit}` : ""}`;
    const pct = derivedAdjustmentPct.toFixed(2);
    const label =
      adjustIn === "percentage"
        ? `${pct}% (${formattedAmt})`
        : `${formattedAmt} (${pct}%)`;
    onAdjustmentChange(label);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    adjustIn,
    derivedAdjustmentPct,
    derivedAdjustmentAmt,
    computedAmountUnit,
  ]);

  /**
   * Seed the table rows whenever computedAmount OR the selected range changes.
   * Distributes the total proportionally across ALL rows by currentShare —
   * the same approach MetricHierarchy uses when its computedAmount prop
   * changes (seededRows → rescaleChildren).
   *
   * Only runs when (amount, rangeStart, rangeEnd) changes (lastSeeded guard),
   * so in-progress user row edits are not wiped on unrelated re-renders.
   * Both auto-balance ON and OFF modes are re-seeded; the lastEditedRow is
   * cleared so the red-border indicator resets along with the values.
   */
  /** Items available for fiscal period end (>= start). */
  const fiscalEndItems = useMemo(
    () => fiscalPeriods.slice(Math.max(0, fiscalStartIdx)),
    [fiscalPeriods, fiscalStartIdx],
  );

  /**
   * Slice indices of the selected fiscal range within the rows array.
   * Used by seeding and distributeByShare to operate only on the visible range.
   */
  const rangeIndices = useMemo(() => {
    if (periodType !== "fiscal") return { start: 0, end: rows.length - 1 };
    const startPos = fiscalPeriods.findIndex(
      (p) => p.label === fiscalPeriods[fiscalStartIdx]?.label,
    );
    const endPos = fiscalPeriods.findIndex(
      (p) => p.label === fiscalPeriods[fiscalEndIdx]?.label,
    );
    if (startPos < 0 || endPos < 0) return { start: 0, end: rows.length - 1 };
    return { start: startPos, end: endPos };
  }, [periodType, fiscalPeriods, fiscalStartIdx, fiscalEndIdx, rows.length]);

  useEffect(() => {
    const { start, end } = rangeIndices;
    // Re-seed whenever the computed amount OR the selected period range changes.
    if (
      computedAmount === lastSeeded.amount &&
      start === lastSeeded.start &&
      end === lastSeeded.end
    ) return;
    setLastSeeded({ amount: computedAmount, start, end });
    setLastEditedRow(null);
    setDraftValues(new Map());
    activeInputKeyRef.current = null;
    setRows((prev) => {
      if (prev.length === 0) return prev;
      const rangeSlice = prev.slice(start, end + 1);
      const distributed = distributeByShare(rangeSlice, computedAmount);
      return prev.map((row, i) =>
        i >= start && i <= end ? distributed[i - start] : row,
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [computedAmount, rangeIndices]);

  /**
   * Rows that fall within the selected fiscal start → end range.
   * currentShare is renormalized to the selected range so it always
   * sums to 100% for the visible periods (e.g. 2 periods → each shows
   * its share of those 2 periods, not the full year).
   */
  const rangeFilteredRows = useMemo(() => {
    const sliced = rows.slice(rangeIndices.start, rangeIndices.end + 1);
    const rangeShareTotal = sliced.reduce((s, r) => s + r.currentShare, 0);
    if (rangeShareTotal === 0) return sliced;
    let allocated = 0;
    return sliced.map((r, idx) => {
      const normalized =
        idx === sliced.length - 1
          ? parseFloat((100 - allocated).toFixed(2))
          : parseFloat(((r.currentShare / rangeShareTotal) * 100).toFixed(2));
      if (idx < sliced.length - 1) allocated += normalized;
      return { ...r, currentShare: normalized };
    });
  }, [rows, rangeIndices]);

  /** Further filter by toolbar search query, then used as pagination source. */
  const filteredRows = useMemo(() => {
    if (!searchQuery.trim()) return rangeFilteredRows;
    const q = searchQuery.toLowerCase();
    return rangeFilteredRows.filter((r) => r.period.toLowerCase().includes(q));
  }, [rangeFilteredRows, searchQuery]);

  // effectiveBaseline drives the auto-balance rebalancing logic in the table.
  // It equals the total adjustment being distributed across periods.
  const effectiveBaseline = derivedAdjustmentAmt;

  const totalAmount = useMemo(
    () => rangeFilteredRows.reduce((sum, row) => sum + row.amount, 0),
    [rangeFilteredRows],
  );
  const totalPct = useMemo(
    () => rangeFilteredRows.reduce((sum, row) => sum + row.percentage, 0),
    [rangeFilteredRows],
  );

  /**
   * Signed difference between the rows' column sum and the target.
   * Computed regardless of autoBalance state so the error banner persists
   * when the user toggles ON with values still out of sync — matching the
   * MetricHierarchy behaviour (diffUSD / diffPct are never gated by autoBalance).
   *   positive → sum exceeds target  ("Over by …")
   *   negative → sum is below target ("Under by …")
   *   null     → balanced (within 0.01 tolerance)
   */
  const diffAmount = useMemo<number | null>(() => {
    if (lastEditedRow === null) return null;
    // Round both sides to cents before subtracting so the displayed diff is
    // exact (e.g. "$1.00", not "$0.999"). effectiveBaseline can carry sub-cent
    // precision because it is derived from `sumOfForecastValues × pct / 100`;
    // row.amount values are already cent-clean from distributeExactlyCents.
    // NB: no baseline===0 guard here — when baseline is 0 and auto-balance is
    // OFF, a non-zero row total should still surface as "over by $X". The
    // per-row ceiling overflow when auto-balance is ON is handled separately
    // via overflowError.
    const totalCents = Math.round(totalAmount * 100);
    const baselineCents = Math.round(effectiveBaseline * 100);
    const diff = (totalCents - baselineCents) / 100;
    // Ignore sub-cent floating-point residuals — kept for symmetry, but the
    // rounding above already eliminates them in normal cases.
    if (Math.abs(diff) > 0.01) return diff;
    return null;
  }, [lastEditedRow, totalAmount, effectiveBaseline]);

  const diffPct = useMemo<number | null>(() => {
    if (lastEditedRow === null) return null;
    // No adjustment target set yet — nothing to validate against. Without this
    // guard, targetPct = 100 and totalPct = 0 always produce a false −100% diff
    // when the user hasn't yet entered an "Adjust in" value.
    if (effectiveBaseline === 0) return null;
    // Target is sign(baseline) × 100 (spec §8): +100 for positive baseline,
    // −100 for negative baseline. Hardcoding 100 always causes a false −200
    // diff when the rows correctly sum to −100 on a negative baseline.
    const targetPct = effectiveBaseline < 0 ? -100 : 100;
    const rawDiff = totalPct - targetPct;
    // Guard against NaN (e.g. per-row pct = amount / 0) — comparisons with NaN
    // are always false, so an explicit isFinite check keeps the banner off.
    if (!Number.isFinite(rawDiff)) return null;
    // Tolerance ±0.02% per FOR-018 — checked on raw diff to keep the boundary
    // unambiguous. Rounded to 2 dp only for display (matches MetricHierarchy
    // roundPct pattern) so a clean 1.00% never renders with sub-hundredth noise.
    if (Math.abs(rawDiff) <= 0.02) return null;
    return parseFloat(rawDiff.toFixed(2));
  }, [lastEditedRow, totalPct, effectiveBaseline]);

  /**
   * Clear lastEditedRow when values become balanced (both diffs are null).
   * This ensures the error banner disappears when the user reverts their edits
   * or when auto-balance redistributes siblings back to the target.
   */
  useEffect(() => {
    if (diffAmount === null && diffPct === null && lastEditedRow !== null) {
      setLastEditedRow(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diffAmount, diffPct, lastEditedRow]);

  /**
   * Emit validation state to the parent so Apply Adjustments can be gated
   * across all three sections (spec: errors block Apply, not Save Draft).
   * A short human-readable message is provided for the itemized error dialog.
   */
  useEffect(() => {
    if (!onValidationChange) return;
    const isValid =
      diffAmount === null && diffPct === null && overflowError === null;
    let message: string | null = null;
    if (!isValid) {
      if (overflowError !== null) {
        message = overflowError.field === "amount"
          ? "Period & Amount: a row's Adjustment Value exceeds the total"
          : "Period & Amount: a row's Adjustment Percentage exceeds 100%";
      } else if (diffAmount !== null) {
        message = diffAmount > 0
          ? "Period & Amount adjustment values exceed the total"
          : "Period & Amount adjustment values are below the total";
      } else if (diffPct !== null) {
        message = diffPct > 0
          ? "Period & Amount adjustment percentages exceed 100%"
          : "Period & Amount adjustment percentages are below 100%";
      }
    }
    onValidationChange({ isValid, message });
  }, [diffAmount, diffPct, overflowError, onValidationChange]);

  /**
   * A row shows red borders on both its Amount and Percentage inputs when:
   *   1. This is the specific row the user last edited AND totals are out of
   *      balance, OR
   *   2. This row is the current per-row overflow offender.
   * Works in both auto-balance ON and OFF states so the invalid indicator
   * persists after toggling ON until the user makes a correcting change.
   */
  const isEditedRowInvalid = (rowIndex: number): boolean =>
    (rowIndex === lastEditedRow && (diffAmount !== null || diffPct !== null)) ||
    (overflowError !== null && overflowError.rowIndex === rowIndex);

  // ── Handlers ──────────────────────────────────────────────────────
  /**
   * In-section reset — bound to the section's own Reset button. Resets ONLY
   * the table (rows, auto-balance, error state, search/pagination). The top-
   * of-section form fields (start/end dropdowns, Adjust in, adjustment % /
   * amount) are intentionally left alone so the user can quickly re-run a
   * different distribution against the same period/adjustment envelope.
   */
  const handleReset = useCallback(() => {
    setRows(initialRows);
    setAutoBalance(true);
    setLastEditedRow(null);
    setOverflowError(null);
    // Reset lastSeeded so the seeding effect always re-fires after reset,
    // even when computedAmount and rangeIndices haven't numerically changed.
    setLastSeeded({ amount: null, start: -1, end: -1 });
    setSearchQuery("");
    setPage(1);
    setResetModalOpen(false);
    setDraftValues(new Map());
    activeInputKeyRef.current = null;
  }, [initialRows]);

  /**
   * Full-section reset — bound to the page-wide Reset Adjustments button in
   * the footer. Runs the in-section reset AND snaps the top-of-section form
   * fields back to their initial-render state: full-horizon start/end, Adjust
   * in = Percentage, adjustment % / amount = 0 (so Computed amount reads $0).
   */
  const handleResetAll = useCallback(() => {
    handleReset();
    setPeriodType("fiscal");
    setAdjustIn("percentage");
    if (fiscalPeriods.length > 0) {
      setFiscalStart(fiscalPeriods[0]);
      setFiscalEnd(fiscalPeriods[fiscalPeriods.length - 1]);
    } else {
      setFiscalStart(null);
      setFiscalEnd(null);
    }
    setCalendarStart("");
    setCalendarEnd("");
    setAdjustmentPct(0);
    setAdjustmentAmt(0);
  }, [handleReset, fiscalPeriods]);

  const handleActionClick = useCallback(
    (actionId: string) => {
      if (actionId === "download-template" || actionId === "download-current") {
        const isBlank = actionId === "download-template";
        const data = filteredRows.map((row) => ({
          Period: row.period,
          "Current Share %": row.currentShare,
          "Adjustment Percentage (%)": isBlank ? "" : row.percentage,
          [adjustmentAmountLabel]: isBlank ? "" : row.amount,
        }));
        downloadAsXlsx(
          data,
          isBlank
            ? "period_adjustment_template"
            : "period_adjustment_current_values",
        );
      }
    },
    [filteredRows],
  );

  // Expose the FULL reset to the parent's page-wide "Reset adjustments"
  // button (FOR-044). handleResetAll includes the form-field reset that the
  // in-section Reset button intentionally skips. Re-registers whenever
  // handleResetAll changes so the parent's ref never holds a stale closure
  // that captured empty fiscalPeriods.
  useEffect(() => {
    onReset?.(handleResetAll);
  }, [handleResetAll, onReset]);

  // ── Rebalancing helpers (spec §2, §4, §5) ────────────────────────────────
  // All math in integer cents to avoid floating-point drift.
  // Percentage is derived from amount, never the other way round.

  /** Convert a dollar amount to integer cents. */
  const toCents = (v: number) => Math.round(v * 100);
  /** Convert integer cents back to a dollar amount (2 dp). */
  const fromCents = (v: number) => parseFloat((v / 100).toFixed(2));

  /**
   * Rebalance the period rows after editing one row.
   *
   * Auto-balance ON  — absolute-value-weighted rebalance (spec §2):
   *   correction = remaining − untouchedSum
   *   weight_i   = |row_i| / sum(|untouched|)  (equal split when all zero)
   *   new_row_i  = row_i + weight_i × correction
   *   Cent-exact via distributeExactly (spec §5).
   *   Percentage derived from amount (spec §4).
   *
   * Auto-balance OFF — only the edited row is updated; siblings untouched.
   */
  const rebalanceRows = (
    currentRows: PeriodRow[],
    rowIndex: number,
    editedAmountCents: number,
    baselineCents: number,
    isAutoBalance: boolean,
  ): PeriodRow[] => {
    // Always update the edited row first (amount + derived %).
    // Divide by |baselineCents| so sign of % matches sign of amount.
    const absBaselineCents = Math.abs(baselineCents);
    const editedPct = absBaselineCents !== 0
      ? parseFloat(((editedAmountCents / absBaselineCents) * 100).toFixed(2))
      : 0;
    const updatedRows = currentRows.map((row, index) =>
      index === rowIndex
        ? { ...row, amount: fromCents(editedAmountCents), percentage: editedPct }
        : { ...row },
    );

    if (!isAutoBalance) {
      // Manual mode: siblings are untouched; diffAmount/diffPct surface the imbalance.
      return updatedRows;
    }

    const otherIndexes = currentRows
      .map((_, i) => i)
      .filter((i) => i !== rowIndex);

    if (otherIndexes.length === 0) {
      return updatedRows.map((row) => ({ ...row, status: "Balanced" as const }));
    }

    // Spec §2: remaining = target − edited; correction = remaining − untouchedSum
    const remainingCents = baselineCents - editedAmountCents;
    const untouchedSumCents = otherIndexes.reduce(
      (sum, i) => sum + toCents(currentRows[i].amount),
      0,
    );
    const correctionCents = remainingCents - untouchedSumCents;
    const absSum = otherIndexes.reduce(
      (sum, i) => sum + Math.abs(toCents(currentRows[i].amount)),
      0,
    );

    // Raw (fractional-cent) new values for untouched rows.
    const rawCents = otherIndexes.map((i) => {
      const currentCents = toCents(currentRows[i].amount);
      const weight = absSum === 0
        ? 1 / otherIndexes.length
        : Math.abs(currentCents) / absSum;
      return currentCents + weight * correctionCents;
    });

    // Spec §5: largest-remainder rounding so untouched rows sum exactly to remaining.
    const exactCents = distributeExactlyCents(rawCents, remainingCents);

    otherIndexes.forEach((rowIdx, siblingPos) => {
      const nextCents = exactCents[siblingPos];
      const nextAmt = fromCents(nextCents);
      const nextPct = absBaselineCents !== 0
        ? parseFloat(((nextCents / absBaselineCents) * 100).toFixed(2))
        : 0;
      updatedRows[rowIdx] = {
        ...updatedRows[rowIdx],
        amount: nextAmt,
        percentage: nextPct,
        status: "Balanced" as const,
      };
    });

    return updatedRows.map((row) => ({ ...row, status: "Balanced" as const }));
  };

  const handleAmountChange = (rowIndex: number, value: number) => {
    if (!autoBalance) setLastEditedRow(rowIndex);
    // Snapshot baseline, autoBalance and range at call time so the setRows
    // updater always uses the correct values even under React 18 concurrent rendering.
    const baselineCents = toCents(effectiveBaseline);
    const editedCents = toCents(Number.isNaN(value) ? 0 : value);
    // Per-row ceiling check (spec §8): a single row's absolute value must not
    // exceed the baseline's absolute value. When baseline is 0, ANY non-zero
    // value overflows. Mirrors MetricHierarchy autoBalanceError semantics.
    if (Math.abs(editedCents) > Math.abs(baselineCents)) {
      setOverflowError({ rowIndex, field: "amount", value: Number.isNaN(value) ? 0 : value });
    } else {
      setOverflowError(null);
    }
    const isAutoBalance = autoBalance;
    const { start, end } = rangeIndices;
    setRows((prev) => {
      const rangeSlice = prev.slice(start, end + 1);
      const sliceIdx = rowIndex - start;
      const rebalanced = rebalanceRows(
        rangeSlice,
        sliceIdx,
        editedCents,
        baselineCents,
        isAutoBalance,
      );
      return prev.map((row, i) =>
        i >= start && i <= end ? rebalanced[i - start] : row,
      );
    });
  };

  const handlePercentageChange = (rowIndex: number, value: number) => {
    if (!autoBalance) setLastEditedRow(rowIndex);
    const clamped = Math.min(100, Math.max(-100, Number.isNaN(value) ? 0 : value));
    // Convert % → cents (spec §4: Amount is source of truth; % is derived display).
    // Multiply by |baselineCents| so the typed sign is preserved: entering -30%
    // on a negative baseline must produce a negative amount, not a positive one.
    const baselineCents = toCents(effectiveBaseline);
    const editedCents = Math.round((clamped / 100) * Math.abs(baselineCents));
    // Percentage input is already clamped to [-100, 100], so a pct edit can
    // only overflow when |input| > 100. Clear any prior amount-side overflow
    // since a fresh percentage edit supersedes it.
    if (Math.abs(value) > 100) {
      setOverflowError({ rowIndex, field: "percentage", value });
    } else {
      setOverflowError(null);
    }
    const isAutoBalance = autoBalance;
    const { start, end } = rangeIndices;
    setRows((prev) => {
      const rangeSlice = prev.slice(start, end + 1);
      const sliceIdx = rowIndex - start;
      const rebalanced = rebalanceRows(
        rangeSlice,
        sliceIdx,
        editedCents,
        baselineCents,
        isAutoBalance,
      );
      return prev.map((row, i) =>
        i >= start && i <= end ? rebalanced[i - start] : row,
      );
    });
  };

  const startResize = (e: React.PointerEvent, key: PeriodColKey) => {
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    resizeRef.current = { key, startX: e.clientX, startWidth: colWidths[key] };
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!resizeRef.current) return;
      const { key, startX, startWidth } = resizeRef.current;
      const delta = e.clientX - startX;
      setColWidths((prev) => ({
        ...prev,
        [key]: Math.max(60, startWidth + delta), // 60px minimum
      }));
    };
    const onUp = () => {
      resizeRef.current = null;
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
    };
  }, []);

  // ── Render ────────────────────────────────────────────────────────
  return (
    <div ref={rootRef} className="fa-section__body">
      {/*
        Reference layout — all items on the left half, stacked vertically:
          Row 1: [ Fiscal period start | Fiscal period end ]  (two dropdowns in one lg=8 col)
          Row 2: [ Adjust in label + radio buttons         ]
          Row 3: [ Adjustment input + Computed amount      ]
      */}
      <Grid narrow className="fa-form-grid fa-form-grid--top">

        {/* Row 1 — Period dropdowns side-by-side inside a single lg=8 column */}
        <Column lg={16} md={8} sm={4} className="fa-col--periods">
          <div className="fa-periods-row">
            {periodType === "fiscal" ? (
              <>
                <div className="fa-col--period-start">
                  <Dropdown
                    id="fiscal-period-start"
                    titleText="Fiscal period start"
                    label="Select"
                    items={fiscalPeriods}
                    itemToString={(item) => item?.label ?? ""}
                    selectedItem={fiscalStart}
                    onChange={({ selectedItem }) => {
                      if (!selectedItem) return;
                      setFiscalStart(selectedItem);
                      const newStartIdx = fiscalPeriods.findIndex(
                        (p) => p.id === selectedItem.id,
                      );
                      const endIdx = fiscalPeriods.findIndex(
                        (p) => p.id === fiscalEnd?.id,
                      );
                      if (endIdx < newStartIdx) {
                        setFiscalEnd(selectedItem);
                      }
                    }}
                    size="md"
                  />
                </div>
                <div className="fa-col--period-end">
                  <Dropdown
                    id="fiscal-period-end"
                    titleText="Fiscal period end"
                    label="Select"
                    items={fiscalEndItems}
                    itemToString={(item) => item?.label ?? ""}
                    selectedItem={fiscalEnd}
                    onChange={({ selectedItem }) =>
                      selectedItem && setFiscalEnd(selectedItem)
                    }
                    size="md"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="fa-col--period-start">
                  <DatePicker
                    datePickerType="single"
                    value={calendarStart}
                    onChange={([date]) =>
                      setCalendarStart(date ? date.toLocaleDateString("en-US") : "")
                    }
                  >
                    <DatePickerInput
                      id="calendar-start-date"
                      labelText="Calendar start date"
                      placeholder="mm/dd/yyyy"
                      size="md"
                    />
                  </DatePicker>
                </div>
                <div className="fa-col--period-end">
                  <DatePicker
                    datePickerType="single"
                    value={calendarEnd}
                    onChange={([date]) =>
                      setCalendarEnd(date ? date.toLocaleDateString("en-US") : "")
                    }
                  >
                    <DatePickerInput
                      id="calendar-end-date"
                      labelText="Calendar end date"
                      placeholder="mm/dd/yyyy"
                      size="md"
                    />
                  </DatePicker>
                </div>
              </>
            )}
          </div>
        </Column>

        {/* Row 2 — Adjust in */}
        <Column lg={16} md={8} sm={4} className="fa-col--adjust-in">
          <p className="fa-field-label">Adjust in</p>
          <RadioButtonGroup
            name="adjust-in"
            valueSelected={adjustIn}
            onChange={(val) => {
              const next = val as "percentage" | "amount";
              if (next === "amount") {
                setAdjustmentAmt(parseFloat(derivedAdjustmentAmt.toFixed(2)));
              } else {
                setAdjustmentPct(parseFloat(derivedAdjustmentPct.toFixed(2)));
              }
              setAdjustIn(next);
              onAdjustInChange?.(next);
            }}
            orientation="horizontal"
          >
            <RadioButton
              id="adjust-percentage"
              labelText="Percentage"
              value="percentage"
            />
            <RadioButton id="adjust-amount" labelText="Amount" value="amount" />
          </RadioButtonGroup>
        </Column>

        {/* Row 3 — Adjustment input */}
        <Column lg={16} md={8} sm={4} className="fa-col--adjustment">
          {adjustIn === "percentage" ? (
            <>
              <NumberInput
                id="adjustment-percentage"
                label="Adjustment percentage (%)"
                value={adjustmentPct}
                onChange={(_e: any, { value }: any) =>
                  setAdjustmentPct(Number(value))
                }
                step={1}
                size="md"
              />
              <p className="fa-computed-amount">
                Computed amount:{" "}
                <strong>
                  {computedAmountUnit?.startsWith("$") ? (
                    <>
                      {"$"}
                      {computedAmount.toLocaleString("en-US", {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 2,
                      })}
                    </>
                  ) : (
                    <>
                      {computedAmount.toLocaleString("en-US", {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 2,
                      })}
                      {computedAmountUnit ? ` ${computedAmountUnit}` : ""}
                    </>
                  )}
                </strong>
              </p>
            </>
          ) : (
            <>
              <NumberInput
                id="adjustment-amount"
                label={adjustmentAmountLabel}
                value={adjustmentAmt}
                onChange={(_e: any, { value }: any) =>
                  setAdjustmentAmt(Number(value))
                }
                step={1}
                size="md"
              />
              <p className="fa-computed-amount">
                Computed percentage:{" "}
                <strong>{derivedAdjustmentPct.toFixed(2)}%</strong>
              </p>
            </>
          )}
        </Column>
      </Grid>
      {/* Single grid — fa-form-grid--bottom removed */}

      {/* Auto-balance toggle */}
      <div className="fa-autobalance__header">
        <p className="fa-autobalance__heading">
          Specify the amount for each period.
        </p>
        <Button
          kind="ghost"
          size="sm"
          renderIcon={Reset}
          onClick={() => setResetModalOpen(true)}
          className="fa-autobalance__reset"
        >
          Reset
        </Button>
      </div>
      <div className="fa-autobalance">
        <Toggle
          id="auto-balance-toggle"
          aria-label="Auto-balance"
          labelText=""
          toggled={autoBalance}
          onToggle={(checked) => {
            setAutoBalance(checked);
            setDraftValues(new Map());
            activeInputKeyRef.current = null;
            // Do NOT clear lastEditedRow or reset rows on toggle ON/OFF.
            // Mirrors MetricHierarchy: toggling alone does not recalculate —
            // recalculation happens only when the user edits a cell.
            // The error banner must remain visible after toggling ON if values
            // are still out of sync, so the user knows action is still required.
          }}
          size="sm"
          hideLabel
        />
        <span className="fa-autobalance__label">Auto-balance</span>
        <AutoBalanceTooltip
          align="bottom"
          message={AUTO_BALANCE_MESSAGE_PERIOD}
        />
      </div>

      {/* ── Inline deviation banner — exact same logic as MetricHierarchy ── */}
      {(diffAmount !== null || diffPct !== null || overflowError !== null) &&
        (() => {
          // Mirrors MetricHierarchy fmtAmt: plain toLocaleString, currency prefix.
          // Round to 2 dp before formatting so unrounded baseline values (e.g.
          // 83,485,268.759 derived from `sumOfForecastValues × pct / 100`) do not
          // leak sub-cent noise into the banner text.
          const isCurrency = computedAmountUnit?.startsWith("$");
          const isPercentage = computedAmountUnit === "%";
          const fmtAmt = (n: number) => {
            const rounded = Math.round(n * 100) / 100;
            const formatted = rounded.toLocaleString("en-US");
            if (isCurrency) return `$${formatted}${computedAmountUnit!.length > 1 ? ` ${computedAmountUnit!.slice(1)}` : ""}`;
            if (isPercentage) return `${formatted}%`;
            return `${formatted}${computedAmountUnit ? ` ${computedAmountUnit}` : ""}`;
          };

          let title: string;
          let subtitle: string;

          // Per-row ceiling overflow — mirrors MetricHierarchy autoBalanceError.
          // Fires when a single row's absolute value exceeds the baseline; also
          // covers the baseline===0 case where any non-zero row is an overflow.
          // Takes priority over the diff-based totals check because auto-balance
          // keeps totals balanced while a single row still breaks the ceiling.
          if (overflowError !== null) {
            if (overflowError.field === "amount") {
              const absOver = Math.abs(overflowError.value - effectiveBaseline);
              const rawPct = effectiveBaseline !== 0
                ? (absOver / Math.abs(effectiveBaseline)) * 100
                : 0;
              const pctOfBaseline = rawPct === 0
                ? "0"
                : rawPct < 0.01
                  ? rawPct.toPrecision(2)
                  : rawPct.toFixed(2);
              title = `Adjustment Value over by ${fmtAmt(absOver)} (${pctOfBaseline}%).`;
              subtitle = `Reduce the Adjustment Value to total ${fmtAmt(effectiveBaseline)}.`;
            } else {
              const absOver = Math.abs(overflowError.value - 100);
              title = `Adjustment Percentage over by ${absOver.toLocaleString("en-US")}%.`;
              subtitle = "Reduce the Adjustment Percentage to total 100%.";
            }
          } else {
            // Totals imbalance (Auto-Balance OFF path) — Amount and % are
            // derived from each other, so a single Adjustment Value sentence
            // (matching MetricHierarchy) conveys both. When only diffPct is
            // non-null (tolerance edge case), derive the equivalent amount
            // deviation from the % delta.
            const effectiveDiffAmount =
              diffAmount !== null
                ? diffAmount
                : (diffPct! / 100) * Math.abs(effectiveBaseline);

            const absAmt = Math.abs(effectiveDiffAmount);
            const isOver = effectiveDiffAmount > 0;
            const rawPct =
              effectiveBaseline !== 0
                ? (absAmt / Math.abs(effectiveBaseline)) * 100
                : 0;
            const pctOfBaseline =
              rawPct === 0
                ? "0"
                : rawPct < 0.01
                  ? rawPct.toPrecision(2)
                  : rawPct.toFixed(2);

            title = isOver
              ? `Adjustment Value over by ${fmtAmt(absAmt)} (${pctOfBaseline}%).`
              : `Adjustment Value under by ${fmtAmt(absAmt)} (${pctOfBaseline}%).`;
            subtitle = isOver
              ? `Reduce the Adjustment Value to total ${fmtAmt(effectiveBaseline)}.`
              : `Increase the Adjustment Value to total ${fmtAmt(effectiveBaseline)}.`;
          }

          return (
            <InlineNotification
              kind="error"
              title={title}
              subtitle={subtitle}
              lowContrast
              hideCloseButton
              className="fa-error-notification"
            />
          );
        })()}

      {/* Period amount table — Carbon DataTable with resizable columns */}
      <DataTable
        rows={filteredRows
          .slice((page - 1) * pageSize, page * pageSize)
          .map((r) => ({
            // Use the period label as a stable id so that reference-equality
            // look-ups (rows.indexOf) cannot return -1 when rows is replaced
            // by a new array (e.g. after a filter change resets state).
            id: r.period,
            ...r,
          }))}
        headers={PERIOD_COLS.map((c) =>
          c.key === "amount"
            ? { key: c.key, header: adjustmentAmountLabel }
            : { key: c.key, header: c.header },
        )}
        isSortable={false}
      >
        {({
          rows: dtRows,
          headers,
          getTableProps,
          getHeaderProps,
          getRowProps,
        }) => (
          <>
            <TableContainer className="fa-period-table">
              <TableToolbar size="sm">
                <TableToolbarContent>
                  <TableToolbarSearch
                    placeholder="Search periods..."
                    value={searchQuery}
                    onChange={(_e, value) => {
                      setSearchQuery(value ?? "");
                      setPage(1);
                    }}
                    persistent={true}
                    size="sm"
                  />
                  <MenuButton
                    label="Actions"
                    kind="primary"
                    size="sm"
                    menuAlignment="bottom-end"
                    className="fa-actions-menu-btn"
                    menuTarget={rootRef.current ?? undefined}
                  >
                    <MenuItem
                      label="Import Excel sheet"
                      onClick={() => setImportModalOpen(true)}
                    />
                    <MenuItem
                      label="Download blank template"
                      onClick={() => handleActionClick("download-template")}
                    />
                    <MenuItem
                      label="Download current values"
                      onClick={() => handleActionClick("download-current")}
                    />
                  </MenuButton>
                </TableToolbarContent>
              </TableToolbar>

              {/* table-layout:fixed so explicit widths are respected */}
              <div
                style={{
                  tableLayout: "fixed",
                  width: "100%",
                  display: "table",
                }}
              >
                <Table {...getTableProps()} size="sm" useZebraStyles={false}>
                  <TableHead>
                    <TableRow>
                      {headers.map((header) => {
                        const colKey = header.key as PeriodColKey;
                        return (
                          <TableHeader
                            {...getHeaderProps({ header })}
                            style={{
                              width: colWidths[colKey],
                              position: "relative",
                              overflow: "hidden",
                            }}
                            className="fa-th-resizable"
                          >
                            {/* Visible label — truncates when column is narrow */}
                            <span className="fa-th-label">{header.header}</span>
                            {/* Resize handle — right edge of the header */}
                            <span
                              className="fa-col-resize-handle"
                              onPointerDown={(e) => startResize(e, colKey)}
                              aria-hidden="true"
                            />
                          </TableHeader>
                        );
                      })}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {periodAndAmountLoading ? (
                      <TableRow>
                        <TableCell colSpan={4} className="fa-empty-cell">
                          Loading period data…
                        </TableCell>
                      </TableRow>
                    ) : dtRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="fa-empty-cell">
                          {searchQuery.trim()
                            ? `No rows match "${searchQuery.trim()}".`
                            : "No period data available."}
                        </TableCell>
                      </TableRow>
                    ) : dtRows.map((dtRow) => {
                      // dtRow.id is now the period label (stable string key).
                      // Read from filteredRows (which has normalized currentShare)
                      // rather than the raw rows state (which has full-year values).
                      const row = filteredRows.find(
                        (r) => r.period === dtRow.id,
                      );
                      if (!row) return null;
                      const originalIdx = rows.findIndex(
                        (r) => r.period === dtRow.id,
                      );
                      return (
                        <TableRow {...getRowProps({ row: dtRow })}>
                          <TableCell
                            style={{
                              width: colWidths.period,
                              overflow: "hidden",
                            }}
                          >
                            {row.period}
                          </TableCell>
                          <TableCell
                            style={{
                              width: colWidths.currentShare,
                              overflow: "hidden",
                            }}
                          >
                            {row.currentShare.toFixed(2)}
                          </TableCell>
                          <TableCell
                            style={{
                              width: colWidths.percentage,
                              overflow: "hidden",
                            }}
                          >
                            <div
                              className="fa-amount-cell"
                              onBlur={(e) => {
                                // Only commit when focus leaves this cell entirely.
                                if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                                const draftKey = `${originalIdx}-pct`;
                                const draft = draftValues.get(draftKey);
                                activeInputKeyRef.current = null;
                                if (draft !== undefined) {
                                  handlePercentageChange(originalIdx, draft);
                                  setDraftValues((prev) => {
                                    const next = new Map(prev);
                                    next.delete(draftKey);
                                    return next;
                                  });
                                }
                              }}
                            >
                              <NumberInput
                                id={`percentage-${originalIdx}`}
                                value={
                                  draftValues.has(`${originalIdx}-pct`)
                                    ? draftValues.get(`${originalIdx}-pct`)!
                                    : row.percentage
                                }
                                min={-100}
                                max={100}
                                onChange={(_e: any, { value }: any) => {
                                  const val = Number(value);
                                  const isStepperClick = (_e as unknown as Event).type === "click";
                                  if (isStepperClick) {
                                    // Stepper click — commit immediately, no draft.
                                    activeInputKeyRef.current = null;
                                    setDraftValues((prev) => {
                                      const next = new Map(prev);
                                      next.delete(`${originalIdx}-pct`);
                                      return next;
                                    });
                                    handlePercentageChange(originalIdx, val);
                                  } else {
                                    // Keyboard typing — buffer draft, commit on blur.
                                    activeInputKeyRef.current = `${originalIdx}-pct`;
                                    setDraftValues((prev) => new Map(prev).set(`${originalIdx}-pct`, val));
                                  }
                                }}
                                step={1}
                                size="sm"
                                hideLabel
                                label=""
                                invalid={isEditedRowInvalid(originalIdx)}
                                invalidText=""
                              />
                            </div>
                          </TableCell>
                          <TableCell
                            style={{
                              width: colWidths.amount,
                              overflow: "hidden",
                            }}
                          >
                            <div
                              className="fa-amount-cell"
                              onBlur={(e) => {
                                // Only commit when focus leaves this cell entirely.
                                if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                                const draftKey = `${originalIdx}-amount`;
                                const draft = draftValues.get(draftKey);
                                activeInputKeyRef.current = null;
                                if (draft !== undefined) {
                                  handleAmountChange(originalIdx, draft);
                                  setDraftValues((prev) => {
                                    const next = new Map(prev);
                                    next.delete(draftKey);
                                    return next;
                                  });
                                }
                              }}
                            >
                              <NumberInput
                                id={`amount-${originalIdx}`}
                                value={
                                  draftValues.has(`${originalIdx}-amount`)
                                    ? draftValues.get(`${originalIdx}-amount`)!
                                    : row.amount
                                }
                                onChange={(_e: any, { value }: any) => {
                                  const val = Number(value);
                                  const isStepperClick = (_e as unknown as Event).type === "click";
                                  if (isStepperClick) {
                                    // Stepper click — commit immediately, no draft.
                                    activeInputKeyRef.current = null;
                                    setDraftValues((prev) => {
                                      const next = new Map(prev);
                                      next.delete(`${originalIdx}-amount`);
                                      return next;
                                    });
                                    handleAmountChange(originalIdx, val);
                                  } else {
                                    // Keyboard typing — buffer draft, commit on blur.
                                    activeInputKeyRef.current = `${originalIdx}-amount`;
                                    setDraftValues((prev) => new Map(prev).set(`${originalIdx}-amount`, val));
                                  }
                                }}
                                step={AMOUNT_STEP}
                                size="sm"
                                hideLabel
                                label=""
                                invalid={isEditedRowInvalid(originalIdx)}
                                invalidText=""
                              />
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </TableContainer>
            {!periodAndAmountLoading && filteredRows.length > 0 && (
              <Pagination
                page={page}
                pageSize={pageSize}
                pageSizes={DEFAULT_PAGE_SIZES}
                totalItems={filteredRows.length}
                onChange={({ page: newPage, pageSize: newPageSize }) => {
                  setPage(newPage);
                  setPageSize(newPageSize);
                }}
              />
            )}
          </>
        )}
      </DataTable>

      {/* ── Import Excel Modal ── */}
      <ImportExcelModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
      />

      {/* ── Reset Confirmation Modal ── */}
      <ResetModal
        open={resetModalOpen}
        heading="Reset period and amount?"
        description="All period adjustments return to their initial values. The metric hierarchy propagation and dimension propagation are not affected."
        onRequestSubmit={handleReset}
        onRequestClose={() => setResetModalOpen(false)}
      />
    </div>
  );
};

export default PeriodAndAmount;
