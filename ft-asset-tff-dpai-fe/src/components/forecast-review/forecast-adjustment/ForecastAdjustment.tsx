import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { Button, Loading, Modal } from "@carbon/react";
import {
  ChevronDown,
  ChevronUp,
  Checkmark,
  RecentlyViewed,
  Renew,
  Save,
} from "@carbon/icons-react";
import PeriodAndAmount from "./period-and-amount/PeriodAndAmount";
import MetricHierarchy from "./metric-hierarchy/MetricHierarchy";
import DimensionHierarchy from "./dimension-hierarchy/DimensionHierarchy";
import ReviewApply from "./review-apply/ReviewApply";
import ResetModal from "../../modals/ResetModal";
import type {
  StateType,
  DimensionHierarchyResponse,
} from "../../../types/globalTypes";
import { forecastAdjustmentsActions } from "../../../features/forecastAdjustmentsSlice";
import "./ForecastAdjustment.scss";

const NAV_SECTIONS = [
  { id: "period-amount",       label: "Period and amount" },
  { id: "metric-hierarchy",    label: "Metric hierarchy" },
  { id: "dimension-hierarchy", label: "Dimension hierarchy" },
  { id: "review-apply",        label: "Review and apply" },
];

const TAG_COLOURS = [
  "blue", "teal", "purple", "green", "magenta", "cyan",
] as const;

interface SelectedDim {
  dim_id: number | null;
  dim_level_id: number;
}

interface ForecastAdjustmentProps {
  /** The name of the selected metric from the Forecast Review filters */
  selectedMetricName?: string;
  /** The id of the selected metric — used to call the adjustment APIs */
  selectedMetricId?: number | null;
  /** Selected frequency id from the Forecast Review filters */
  selectedFrequency?: number | null;
  /** Display labels for each selected dimension grain */
  dimensionGrainLabels?: string[];
  /** Dimension selections from Forecast Review — scopes Dimension Hierarchy dropdowns */
  selectedDimensions?: SelectedDim[];
}

const ForecastAdjustment = ({
  selectedMetricName,
  selectedMetricId = null,
  selectedFrequency = null,
  dimensionGrainLabels = [],
  selectedDimensions = [],
}: ForecastAdjustmentProps) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  // ── Redux selectors ──────────────────────────────────────────────────────────

  // Pull dimension hierarchy and metrics from Redux (loaded by ForecastReview)
  const forecastReviewFilters = useSelector(
    (state: StateType) => state.forecastInsights.forecastReviewFilters,
  );
  const dimensionHierarchy = forecastReviewFilters?.dimension_hierarchy ?? [];
  // Treat "not yet fetched" (null) the same as "loading" so DimensionHierarchy
  // shows a spinner instead of "No data" while the API call is in-flight.
  const filtersLoading = useSelector(
    (state: StateType) =>
      state.forecastInsights.forecastReviewFiltersLoading ||
      state.forecastInsights.forecastReviewFilters === null,
  );

  // ── Adjustment API state ─────────────────────────────────────────────────────
  // Fetched saved adjustment (Draft/Applied/Archived) for the current grain.
  // When present, its section slices are passed down as `savedData` so each
  // section seeds itself from the saved record instead of the current forecast.
  const savedAdjustment = useSelector(
    (state: StateType) => state.forecastAdjustments.savedAdjustment,
  );
  const savedAdjustmentLoading = useSelector(
    (state: StateType) => state.forecastAdjustments.savedAdjustmentLoading,
  );
  const periodAndAmountData = useSelector(
    (state: StateType) => state.forecastAdjustments.periodAndAmount,
  );
  const periodAndAmountLoading = useSelector(
    (state: StateType) => state.forecastAdjustments.periodAndAmountLoading,
  );
  const metricHierarchyData = useSelector(
    (state: StateType) => state.forecastAdjustments.metricHierarchyData,
  );
  const metricHierarchyLoading = useSelector(
    (state: StateType) => state.forecastAdjustments.metricHierarchyLoading,
  );
  const dimensionHierarchyLoading = useSelector(
    (state: StateType) => state.forecastAdjustments.dimensionHierarchyLoading,
  );
  const dimensionHierarchyData = useSelector(
    (state: StateType) => state.forecastAdjustments.dimensionHierarchyData,
  );

  // ── Track whether we have already triggered APIs for the current selection ───
  /**
   * We store the key that was used for the last fetch so we can re-fetch only
   * when the metric or dimensions actually change — not on every render.
   */
  const lastFetchKey = useRef<string>("");

  /**
   * Guards Steps 2b–2d: set to true only after fetchSavedAdjustment returns
   * empty (204) for the *current* fetch cycle. Reset to false at the start of
   * every new fetch cycle so stale Redux periodAndAmount data from a previous
   * session (persisted via redux-persist) cannot trigger metric-hierarchy
   * before the current period-and-amount call completes.
   */
  const chainUnlockedRef = useRef<boolean>(false);

  // Period date IDs lifted from PeriodAndAmount — passed to metric-hierarchy API re-fetch
  const [periodStartDateId, setPeriodStartDateId] = useState<number | undefined>(undefined);
  const [periodEndDateId, setPeriodEndDateId] = useState<number | undefined>(undefined);

  /**
   * Tracks the period key ("startId|endId") used for the most recent
   * metric-hierarchy dispatch. Prevents duplicate calls when both the
   * periodAndAmountData effect and the onPeriodDateIdsChange callback
   * set the same date IDs on initial load.
   */
  const lastMetricHierarchyPeriodKey = useRef<string>("");

  // ── Build a stable key from the current metric + frequency + dimension selection ─
  // frequency is included so a frequency change (e.g. Quarter → Month) is treated
  // as a new fetch cycle and re-runs the full fetchSavedAdjustment → period-and-amount
  // → metric-hierarchy → dimension-hierarchy chain.
  const buildFetchKey = (): string => {
    if (!selectedMetricId || selectedDimensions.length === 0) return "";
    const dimStr = JSON.stringify(
      [...selectedDimensions].sort((a, b) => (a.dim_id ?? 0) - (b.dim_id ?? 0)),
    );
    return `${selectedMetricId}|${selectedFrequency ?? ""}|${dimStr}`;
  };

  // ── Build the URL-encoded dimension_filters param (JSON array of {dim_id, dim_level_id}) ─
  const buildDimFilters = (): string => {
    const arr = selectedDimensions
      .filter((d) => d.dim_id !== null)
      .map((d) => ({ dim_id: d.dim_id, dim_level_id: d.dim_level_id }));
    return JSON.stringify(arr);
  };

  // ── Step 1: Orchestrate API calls when metric/dimensions are ready ───────────
  // Fires getPeriodAndAmount directly; metric-hierarchy follows once it resolves.
  useEffect(() => {
    if (!selectedMetricId || selectedDimensions.length === 0) return;

    const fetchKey = buildFetchKey();
    if (fetchKey === lastFetchKey.current) return; // same selection → skip
    lastFetchKey.current = fetchKey;

    // Reset downstream chain guards.
    chainUnlockedRef.current = true;
    lastMetricHierarchyPeriodKey.current = "";
    setPeriodStartDateId(undefined);
    setPeriodEndDateId(undefined);

    const dimension_filters = buildDimFilters();
    const baseParams: { metric_id: number; dimension_filters: string; frequency_id?: number } = {
      metric_id: selectedMetricId,
      dimension_filters,
    };
    if (selectedFrequency) baseParams.frequency_id = selectedFrequency;

    dispatch(forecastAdjustmentsActions.getPeriodAndAmount(baseParams));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMetricId, selectedDimensions, selectedFrequency]);

  // ── Step 2b: Seed period date IDs from period-and-amount rows when they land ─
  // Only runs when the chain is unlocked (i.e. savedAdjustment was empty for
  // the current fetch cycle) to prevent stale Redux data from bypassing Step 1.
  useEffect(() => {
    if (!chainUnlockedRef.current) return;
    if (!periodAndAmountData?.rows?.length) return;
    const rows = periodAndAmountData.rows;
    setPeriodStartDateId(rows[0]?.date_id);
    setPeriodEndDateId(rows[rows.length - 1]?.date_id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodAndAmountData]);

  // ── Step 2c: Call metric-hierarchy when period date IDs are set/changed ───────
  // Handles both initial load (seeded from periodAndAmountData above) and
  // user-driven dropdown changes (emitted via onPeriodDateIdsChange).
  // The lastMetricHierarchyPeriodKey ref deduplicates calls when both the
  // periodAndAmountData seeding and the onPeriodDateIdsChange callback set
  // the same date IDs on initial load.
  // The chainUnlockedRef guard ensures this never fires from stale persisted
  // state before fetchSavedAdjustment has returned empty for this cycle.
  useEffect(() => {
    if (!chainUnlockedRef.current) return;
    if (periodStartDateId === undefined || periodEndDateId === undefined) return;
    if (!selectedMetricId || selectedDimensions.length === 0) return;

    const periodKey = `${periodStartDateId}|${periodEndDateId}`;
    if (periodKey === lastMetricHierarchyPeriodKey.current) return;
    lastMetricHierarchyPeriodKey.current = periodKey;

    const dimension_filters = buildDimFilters();
    dispatch(
      forecastAdjustmentsActions.getAdjMetricHierarchy({
        metric_id: selectedMetricId,
        dimension_filters,
        ...(selectedFrequency ? { frequency_id: selectedFrequency } : {}),
        period_start_date_id: periodStartDateId,
        period_end_date_id: periodEndDateId,
      }),
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodStartDateId, periodEndDateId]);

  // ── Step 2d: Call dimension-hierarchy after metric-hierarchy resolves ─────────
  // Forwards the same period IDs used by the metric-hierarchy call so the
  // dimension-hierarchy response is scoped to the selected forecast period
  // (per FOR-031: "Must re-fetch on Period/selection change").
  useEffect(() => {
    if (!metricHierarchyData?.rows?.length) return;
    if (!selectedMetricId || selectedDimensions.length === 0) return;

    const dimension_filters = buildDimFilters();
    dispatch(
      forecastAdjustmentsActions.getAdjDimensionHierarchy({
        metric_id: selectedMetricId,
        dimension_filters,
        ...(selectedFrequency ? { frequency_id: selectedFrequency } : {}),
        ...(periodStartDateId !== undefined ? { period_start_date_id: periodStartDateId } : {}),
        ...(periodEndDateId   !== undefined ? { period_end_date_id: periodEndDateId } : {}),
      }),
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metricHierarchyData]);

  // ── Cleanup: reset chain guard when the component unmounts ───────────────────
  useEffect(() => {
    return () => {
      chainUnlockedRef.current = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Loading state: any adjustment API is in-flight ───────────────────────────
  const isAdjustmentLoading =
    savedAdjustmentLoading ||
    periodAndAmountLoading ||
    metricHierarchyLoading ||
    dimensionHierarchyLoading;

  // ── Local UI state ───────────────────────────────────────────────────────────
  // Initial accordion + active-nav state, kept as constants so the page-wide
  // Reset Adjustments handler can restore them exactly (per FOR-044: reset
  // brings the whole page back to how it looked on initial render).
  const INITIAL_ACTIVE_NAV = "period-amount";
  const INITIAL_OPEN_SECTIONS: Record<string, boolean> = {
    "period-amount":       true,
    "metric-hierarchy":    false,
    "dimension-hierarchy": false,
    "review-apply":        false,
  };
  const [activeNav, setActiveNav] = useState(INITIAL_ACTIVE_NAV);

  // Collapsible section state
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(
    INITIAL_OPEN_SECTIONS,
  );

  // Refs to each section's internal reset function, called by the page-wide
  // Reset Adjustments button (FOR-044). Each section registers its reset via
  // its onReset/onRegisterReset callback on mount.
  const periodResetRef    = useRef<() => void>(() => {});
  const metricResetRef    = useRef<() => void>(() => {});
  const dimensionResetRef = useRef<() => void>(() => {});

  // Stable register callbacks — memoized so the child effect only fires on
  // mount, not on every parent re-render. Without this the child would
  // re-register on every render, which is wasteful and can mask staleness.
  const registerMetricReset = useCallback((fn: () => void) => {
    metricResetRef.current = fn;
  }, []);
  const registerDimensionReset = useCallback((fn: () => void) => {
    dimensionResetRef.current = fn;
  }, []);

  // Period range label lifted from PeriodAndAmount (e.g. "FY 26 M5 – FY 26 M8")
  const [selectedPeriod, setSelectedPeriod] = useState<string>("");

  // Adjustment label lifted from PeriodAndAmount (e.g. "10% (≈ $100,000.00 USD)")
  const [selectedAdjustment, setSelectedAdjustment] = useState<string>("");

  // Dimension propagation summary label lifted from DimensionHierarchy.
  // Updated via the onDimensionPropagationChange callback; falls back to a
  // sensible default derived from the current selectedDimensions count so the
  // label is correct even before DimensionHierarchy fires its first callback.
  const [dimensionPropagationOverride, setDimensionPropagationOverride] =
    useState<string | null>(null);

  const dimensionPropagation =
    dimensionPropagationOverride ??
    (selectedDimensions.length > 0
      ? `${selectedDimensions.length} dimension grains - Current share propagation`
      : "—");

  const setDimensionPropagation = (label: string) => {
    setDimensionPropagationOverride(label);
  };

  // Metric propagation summary label lifted from MetricHierarchy.
  // Default is "current" because MetricHierarchy starts with DEFAULT_ROWS.
  const [metricPropagation, setMetricPropagation] = useState<string>("Current share propagation");

  // Adjustment Name and Reason — lifted from ReviewApply so FOR-045 validation
  // can enforce non-empty Name and non-empty Reason before Apply Adjustments
  // proceeds, and so both values are available when the Apply payload is built.
  const [adjustmentName, setAdjustmentName] = useState<string>("");
  const [reason, setReason] = useState<string>("");

  // Seed Name/Reason from a saved adjustment (FOR-007). Runs when the saved
  // record's identity changes so switching between adjustments reloads their
  // fields; user edits after that stay in local state until the identity
  // changes again.
  useEffect(() => {
    if (savedAdjustment?.forecast_adjustment_id !== undefined) {
      setAdjustmentName(savedAdjustment.forecast_adj_name ?? "");
      setReason(savedAdjustment.reason_for_adjustment ?? "");
    }
  }, [savedAdjustment?.forecast_adjustment_id]);

  const toggleSection = (id: string) => {
    setOpenSections((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      // Opening a section makes it the active nav so the sidebar reflects the
      // section the user is now working in. Closing a section leaves activeNav
      // as-is; the next open/focus event will move it.
      if (next[id]) setActiveNav(id);
      return next;
    });
  };

  // Mark a section active when the user clicks or focuses inside its body.
  // Guards against re-renders when the section is already active.
  const handleSectionActivate = (id: string) => {
    setActiveNav((prev) => (prev === id ? prev : id));
  };

  const handleNavClick = (id: string) => {
    setActiveNav(id);
    setOpenSections(
      Object.fromEntries(NAV_SECTIONS.map((s) => [s.id, s.id === id])),
    );
  };

  // Computed total adjustment amount lifted from PeriodAndAmount
  const [computedAmount, setComputedAmount] = useState(0);

  // "Adjust in" selection lifted from PeriodAndAmount — shared with MetricHierarchy/MetricFlowView
  const [adjustIn, setAdjustIn] = useState<"percentage" | "amount">("percentage");

  // ── Modal open states ────────────────────────────────────────────────────────
  const [resetModalOpen,  setResetModalOpen]  = useState(false);
  const [saveModalOpen,   setSaveModalOpen]   = useState(false);
  const [applyModalOpen,  setApplyModalOpen]  = useState(false);
  // ── Per-section validation state (spec: errors block Apply, not Save Draft) ──
  // Each section emits { isValid, message } via its onValidationChange prop.
  // Apply is blocked when ANY section is invalid; an itemized list of failing
  // sections is shown in the Apply modal so the user knows exactly what to fix.
  const [periodValidation, setPeriodValidation] = useState<{
    isValid: boolean;
    message: string | null;
  }>({ isValid: true, message: null });
  const [metricValidation, setMetricValidation] = useState<{
    isValid: boolean;
    message: string | null;
  }>({ isValid: true, message: null });
  const [dimensionValidation, setDimensionValidation] = useState<{
    isValid: boolean;
    message: string | null;
  }>({ isValid: true, message: null });

  const combinedValidation = useMemo(() => {
    const messages: string[] = [];
    // FOR-045 (Apply Adjustments): itemized error message lists every failing
    // section at once — amount ceiling exceeded, % not balanced, incomplete
    // section, empty Name, empty Reason. Order: per-section math first, then
    // the ReviewApply text fields so a user reading top-to-bottom fixes
    // structural issues before naming the adjustment.
    if (!periodValidation.isValid && periodValidation.message)
      messages.push(periodValidation.message);
    if (!metricValidation.isValid && metricValidation.message)
      messages.push(metricValidation.message);
    if (!dimensionValidation.isValid && dimensionValidation.message)
      messages.push(dimensionValidation.message);

    const nameMissing = adjustmentName.trim().length === 0;
    const reasonMissing = reason.trim().length === 0;
    if (nameMissing) messages.push("Adjustment Name is required");
    if (reasonMissing) messages.push("Reason for adjustment is required");

    return {
      isValid:
        periodValidation.isValid &&
        metricValidation.isValid &&
        dimensionValidation.isValid &&
        !nameMissing &&
        !reasonMissing,
      messages,
    };
  }, [
    periodValidation,
    metricValidation,
    dimensionValidation,
    adjustmentName,
    reason,
  ]);

  const handleViewAdjustmentHistory = () => {
    navigate("/forecastadjustments", {
      state: {
        metric: selectedMetricName
          ? forecastReviewFilters?.available_metrics?.find(
              (metric) => metric.metric_name === selectedMetricName,
            ) ?? null
          : null,
        frequency: selectedFrequency,
        dimensions: selectedDimensions,
      },
    });
  };

  return (
    <div className="forecast-adjustment">
      {/* Left navigation */}
      <nav className="fa-sidenav" aria-label="Forecast adjustment sections">
        {NAV_SECTIONS.map((section) => (
          <button
            key={section.id}
            className={`fa-sidenav__item${activeNav === section.id ? " fa-sidenav__item--active" : ""}`}
            onClick={() => handleNavClick(section.id)}
          >
            {section.label}
          </button>
        ))}
      </nav>

      {/* Main content */}
      <div className="fa-content">

        {/* ── Period and amount ── */}
        <section
          id="period-amount"
          className={`fa-section${openSections["period-amount"] ? " fa-section--open" : ""}`}
        >
          <button
            className="fa-section__header"
            onClick={() => toggleSection("period-amount")}
            aria-expanded={openSections["period-amount"]}
          >
            {openSections["period-amount"] ? (
              <ChevronUp size={16} />
            ) : (
              <ChevronDown size={16} />
            )}
            <span>Period and amount</span>
          </button>

          <div
            className={openSections["period-amount"] ? undefined : "fa-section__body--hidden"}
            onMouseDownCapture={() => handleSectionActivate("period-amount")}
            onFocusCapture={() => handleSectionActivate("period-amount")}
          >
            <PeriodAndAmount
              onReset={(fn) => {
                periodResetRef.current = fn;
              }}
              onComputedAmountChange={setComputedAmount}
              onPeriodRangeChange={setSelectedPeriod}
              onAdjustmentChange={setSelectedAdjustment}
              onAdjustInChange={setAdjustIn}
              onPeriodDateIdsChange={(startId, endId) => {
                setPeriodStartDateId(startId);
                setPeriodEndDateId(endId);
              }}
              onValidationChange={setPeriodValidation}
              savedData={savedAdjustment?.period_and_amount ?? null}
            />
          </div>
        </section>

        {/* ── Metric hierarchy propagation ── */}
        <section
          id="metric-hierarchy"
          className={`fa-section${openSections["metric-hierarchy"] ? " fa-section--open" : ""}`}
        >
          <button
            className="fa-section__header"
            onClick={() => toggleSection("metric-hierarchy")}
            aria-expanded={openSections["metric-hierarchy"]}
          >
            {openSections["metric-hierarchy"] ? (
              <ChevronUp size={16} />
            ) : (
              <ChevronDown size={16} />
            )}
            <span>Metric hierarchy propagation</span>
          </button>
          <div
            className={`fa-section__body${openSections["metric-hierarchy"] ? "" : " fa-section__body--hidden"}`}
            onMouseDownCapture={() => handleSectionActivate("metric-hierarchy")}
            onFocusCapture={() => handleSectionActivate("metric-hierarchy")}
          >
            <MetricHierarchy
              computedAmount={computedAmount}
              adjustIn={adjustIn}
              onMetricPropagationChange={setMetricPropagation}
              onValidationChange={setMetricValidation}
              onRegisterReset={registerMetricReset}
              savedData={savedAdjustment?.metric_hierarchy ?? null}
            />
          </div>
        </section>

        {/* ── Dimension hierarchy propagation ── */}
        <section
          id="dimension-hierarchy"
          className={`fa-section${openSections["dimension-hierarchy"] ? " fa-section--open" : ""}`}
        >
          <button
            className="fa-section__header"
            onClick={() => toggleSection("dimension-hierarchy")}
            aria-expanded={openSections["dimension-hierarchy"]}
          >
            {openSections["dimension-hierarchy"] ? (
              <ChevronUp size={16} />
            ) : (
              <ChevronDown size={16} />
            )}
            <span>Dimension hierarchy propagation</span>
          </button>

          <div
            className={`fa-section__body${openSections["dimension-hierarchy"] ? "" : " fa-section__body--hidden"}`}
            onMouseDownCapture={() => handleSectionActivate("dimension-hierarchy")}
            onFocusCapture={() => handleSectionActivate("dimension-hierarchy")}
          >
            <DimensionHierarchy
              computedAmount={computedAmount}
              dimensionHierarchy={dimensionHierarchy}
              dimensionHierarchyData={dimensionHierarchyData as DimensionHierarchyResponse | null}
              filtersLoading={filtersLoading}
              dataLoading={dimensionHierarchyLoading}
              selectedDimensions={selectedDimensions}
              metricId={selectedMetricId}
              frequencyId={selectedFrequency}
              periodStartDateId={periodStartDateId}
              periodEndDateId={periodEndDateId}
              onDimensionPropagationChange={setDimensionPropagation}
              onValidationChange={setDimensionValidation}
              onRegisterReset={registerDimensionReset}
              savedData={savedAdjustment?.dimension_hierarchy ?? null}
            />
          </div>
        </section>

        {/* ── Review and apply ── */}
        <section
          id="review-apply"
          className={`fa-section${openSections["review-apply"] ? " fa-section--open" : ""}`}
        >
          <button
            className="fa-section__header"
            onClick={() => toggleSection("review-apply")}
            aria-expanded={openSections["review-apply"]}
          >
            {openSections["review-apply"] ? (
              <ChevronUp size={16} />
            ) : (
              <ChevronDown size={16} />
            )}
            <span>Review and apply</span>
          </button>
          <div
            className={`fa-section__body${openSections["review-apply"] ? "" : " fa-section__body--hidden"}`}
            onMouseDownCapture={() => handleSectionActivate("review-apply")}
            onFocusCapture={() => handleSectionActivate("review-apply")}
          >
            <ReviewApply
              metric={selectedMetricName}
              dimensionTags={dimensionGrainLabels.map((label, i) => ({
                label,
                type: TAG_COLOURS[i % TAG_COLOURS.length],
              }))}
              period={selectedPeriod || "—"}
              adjustment={selectedAdjustment || "—"}
              metricPropagation={metricPropagation}
              dimensionPropagation={dimensionPropagation}
              adjustmentName={adjustmentName}
              onAdjustmentNameChange={setAdjustmentName}
              reason={reason}
              onReasonChange={setReason}
            />
          </div>
        </section>

        {/* ── Bottom action bar ── */}
        <div className="fa-action-bar">
          {/* Left: View adjustment history */}
          <Button
            kind="ghost"
            renderIcon={RecentlyViewed}
            size="md"
            className="fa-action-bar__history-btn"
            onClick={handleViewAdjustmentHistory}
          >
            View Forecast Adjustment History
          </Button>

          {/* Right: action buttons */}
          <div className="fa-action-bar__actions">
            <Button
              kind="secondary"
              renderIcon={Renew}
              size="md"
              className="fa-action-bar__reset-btn"
              onClick={() => setResetModalOpen(true)}
            >
              Reset adjustments
            </Button>
            <Button
              kind="secondary"
              renderIcon={Save}
              size="md"
              className="fa-action-bar__save-btn"
              onClick={() => setSaveModalOpen(true)}
            >
              Save as draft
            </Button>
            {/*
              FOR-045: Apply Adjustments button stays ENABLED at all times —
              never disabled. Validation runs when the user clicks (opens the
              modal), not continuously — the button click is the trigger, and
              the modal renders the itemized error list from combinedValidation.
            */}
            <Button
              kind="primary"
              renderIcon={Checkmark}
              size="md"
              className="fa-action-bar__apply-btn"
              onClick={() => setApplyModalOpen(true)}
            >
              Apply adjustments
            </Button>
          </div>
        </div>
      </div>

      {/* ── Full-page loading overlay for adjustment APIs ── */}
      {isAdjustmentLoading && (
        <div className="fa-page-loader">
          <Loading description="Loading adjustment data…" withOverlay={false} />
        </div>
      )}

      {/* ── Reset this setting modal ── */}
      <ResetModal
        open={resetModalOpen}
        heading="Reset this setting?"
        description="Period, amount, and propagation values will return to default. The forecast chart will update based on your chosen metric, frequency, and dimension."
        primaryButtonText="Reset"
        secondaryButtonText="Cancel"
        onRequestSubmit={() => {
          // FOR-044: page-wide Reset restores the whole page to its initial-
          // render state — data, accordion state, active nav, and the
          // Review-and-Apply text fields. Distinct from each section's own
          // in-section Reset button, which resets only that section's table.
          periodResetRef.current();
          metricResetRef.current();
          dimensionResetRef.current();
          setOpenSections(INITIAL_OPEN_SECTIONS);
          setActiveNav(INITIAL_ACTIVE_NAV);
          setAdjustmentName("");
          setReason("");
          setResetModalOpen(false);
        }}
        onRequestClose={() => setResetModalOpen(false)}
      />

      {/* ── Save changes modal ── */}
      <Modal
        className="reset-modal"
        open={saveModalOpen}
        modalHeading="Save changes?"
        primaryButtonText="Save"
        secondaryButtonText="Don't save"
        onRequestSubmit={() => setSaveModalOpen(false)}
        onRequestClose={() => setSaveModalOpen(false)}
        onSecondarySubmit={() => setSaveModalOpen(false)}
      >
        <p className="reset-modal__description">
          Your changes will be lost if you don't save. Would you like to save before leaving?
        </p>
      </Modal>

      {/* ── Apply adjustments modal ── */}
      <Modal
        className="reset-modal"
        open={applyModalOpen}
        modalHeading={combinedValidation.isValid ? "Apply adjustments?" : "Cannot apply adjustments"}
        primaryButtonText={combinedValidation.isValid ? "Apply" : "Close"}
        secondaryButtonText={combinedValidation.isValid ? "Cancel" : undefined}
        onRequestSubmit={() => {
          // FOR-045 valid path: "applies and creates a NEW record — editing an
          // existing Applied/Archived adjustment never overwrites the original".
          // The Save Draft / Apply Adjustments API contract is not yet wired
          // (see item 4 in the ship-readiness plan). When it lands, dispatch
          // the create-adjustment action here with { adjustmentName, reason,
          // metric_id, dimension_filters, period_start_date_id, period_end_date_id,
          // and the three sections' current values }, and gate the modal close
          // on the request's success.
          setApplyModalOpen(false);
        }}
        onRequestClose={() => setApplyModalOpen(false)}
        onSecondarySubmit={() => setApplyModalOpen(false)}
      >
        {combinedValidation.isValid ? (
          <p className="reset-modal__description">
            Are you sure you want to apply the{" "}
            <strong>
              {selectedMetricName ?? "adjustment"}
              {selectedPeriod ? ` (${selectedPeriod})` : ""}
            </strong>{" "}
            adjustments?
          </p>
        ) : (
          <div className="reset-modal__description">
            <p>Fix the following before applying:</p>
            <ul style={{ marginTop: "0.5rem", paddingLeft: "1.25rem", listStyleType: "disc" }}>
              {combinedValidation.messages.map((msg) => (
                <li key={msg}>{msg}.</li>
              ))}
            </ul>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ForecastAdjustment;
