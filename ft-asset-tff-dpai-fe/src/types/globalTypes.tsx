import type { ReactNode } from "react";

export interface ThemeProviderType {
  children: ReactNode;
}

export interface ThemeContextType {
  theme: "white" | "g10" | "g90" | "g100";
  toggleTheme: () => void;
}

export interface HttpResponse {
  success: boolean;
  message: string;
  data: any;
  status: number;
  user?: {
    // ✅ Add user property for auth responses
    uid: string;
    name: string;
    email: string;
    preferred_username?: string;
    role?: string;
  };
}

export interface StateType {
  main: MainStateType;
  ui: UIStateType;
  chatbot: ChatBotStateType;
  forecastInsights: ForecastInsightsStateType;
  forecastAdjustments: ForecastAdjustmentsStateType;
}

export interface ForecastSummary {
  user_id: string;
  forecast_period: string;
  total_forecast: number;
  live_forecast: number;
  to_review: number;
  review_in_progress: number;
  forecast_approved: number;
}

export interface ForecastInformation {
  forecast_date: string;
  horizons: [any];
  training_period: string;
  model: any;
}

export interface Reliability {
  id: number;
  label: string;
  status: string; // "Critical", "Review", "Operational"
  count: number;
  percentage_change: string; // e.g., "+100.0%"
}

export interface PlanPerformance {
  id: number;
  label: string; // "Off Plan", "High Gap to Target", etc.
  status: string; // "Critical", "Review", "Operational"
  count: number;
  percentage_change: string;
}

export interface ChartDataPoint {
  label: string; // "Critical", "Review", "Operational"
  value: number;
  percentage: number;
  status: string; // "Critical", "Review", "Operational"
}

export interface Level {
  level_code: number;
  level_name: string;
  level_name_id: number;
}

export interface Dimension {
  dim_id: number;
  dim_name: string;
  levels: Level[];
}

export interface FrequencyType {
  id: number;
  name: string;
}

export interface DimensionLevelsType {
  dimensions: Dimension[];
  frequency: FrequencyType[];
}

export interface DimensionGrainItem {
  dim_level_value: string;
  dim_name: string;
  dim_level_name: string;
  dim_level_id: number;
}

export interface ForecastItem {
  forecast_id: number;
  metric: string;
  horizon: string;
  dimension_grain: DimensionGrainItem[];
  overall_health_score: number;
  confidence_score: number;
  forecast_value: number;
  forecast_view_link: string;
  metric_unit?: string;
}

export interface ForecastOverviewType {
  summary: ForecastSummary;
  forecasts: ForecastItem[];
  total_count: number;
}

// types/forecastTypes.ts

export interface AvailableMetric {
  metric_id: number;
  metric_name: string;
  metric_unit: string;
}

export interface DimLevelValue {
  id: number;
  name: string;
  children: DimLevelValue[];
}

export interface DimensionLevel {
  id: number;
  name: string;
  children: DimLevelValue[];
}

export interface DimensionHierarchy {
  dim_id: number;
  dim_name: string;
  tree: DimensionLevel[];
}

export interface Frequency {
  frequency_id: number;
  frequency_name: string;
}

export interface DateRange {
  start_date: string;
  end_date: string;
}

export interface ForecastReviewFiltersType {
  available_metrics: AvailableMetric[];
  dimension_hierarchy: DimensionHierarchy[];
  available_frequencies: Frequency[];
  date_range: {
    plot_date_range: DateRange;
    zoom_date_range: DateRange;
  };
}

// Date value pair
interface DateValue {
  date: string; // Format: YYYY-MM-DD
  value: number;
  fiscal_year_month?: string; // e.g. "FY23 M01"
  fiscal_year_quarter?: string; // e.g. "FY23 1Q"
}

// Dimension filters applied
interface DimensionFiltersApplied {
  dimension_level_ids: number[];
}

// Confidence interval data points (optional based on your data)
export interface ConfidenceIntervals {
  ci_75_lower?: DateValue[];
  ci_75_upper?: DateValue[];
  ci_80_lower?: DateValue[];
  ci_80_upper?: DateValue[];
  ci_85_lower?: DateValue[];
  ci_85_upper?: DateValue[];
  ci_90_lower?: DateValue[];
  ci_90_upper?: DateValue[];
  ci_95_lower?: DateValue[];
  ci_95_upper?: DateValue[];
}

// Time series data
export interface TimeSeriesData extends ConfidenceIntervals {
  actuals: DateValue[];
  forecast: DateValue[];
  goals: DateValue[];
  budgets: DateValue[];
  historical_forecast: DateValue[] | null;
}

// Zoom date range
export interface ZoomDateRange {
  start_date: string;
  end_date: string;
}

// Metric
export interface Metric {
  metric_id: number;
  metric_name: string;
  metric_unit: string;
  y_axis_label: string;
  time_series: TimeSeriesData;
}

//
export interface ApprovalStateType {
  forecast_exists: boolean;
  last_approval_timestamp: string;
  last_adjustment_timestamp: string;
  can_approve: boolean;
  can_adjust: boolean;
}

// combined Metric Forecast Type interface
export interface CombinedMetricForecastType {
  metrics: Metric[];
  zoom_date_range: ZoomDateRange;
  dimension_filters_applied: DimensionFiltersApplied;
  approval_state: ApprovalStateType;
}

export interface SelectedOverviewOptionType {
  label: string;
  option: Reliability;
}

export interface ForecastApprovalDetailsDimensionFilter {
  dim_id: number;
  dim_level_id: number;
}

export interface MetricCount {
  metric_id: number;
  metric_name: string;
  forecast_count: number;
}

export interface ForecastApprovalDetails {
  status: string;
  message: string;
  approval_id: number | null;
  metrics: MetricCount[];
  dimension_grains: any[];
  to_review: number;
  review_in_progress: number;
  approved: number;
  requires_confirmation: boolean;
  approval_date: string | null;
  undo_window_seconds: number | null;
  details: {
    frequency_id: number;
    metric_id: number;
    dimension_filters: ForecastApprovalDetailsDimensionFilter[];
  };
}

export interface ForecastInsightsStateType {
  summary: ForecastSummary | null;
  forecastInformation: ForecastInformation | null;
  reliablities: Reliability[];
  planPerformances: PlanPerformance[];
  chartDataPoints: ChartDataPoint[];
  dimensionLevels: DimensionLevelsType | null;
  dimensionLevelsLoading: boolean;
  selectedDimLevels: Record<string, string>;
  selectedPageFrequency: number | null;
  forecastOverview: ForecastOverviewType | null;
  forecastReviewFilters: ForecastReviewFiltersType | null;
  forecastReviewFiltersLoading: boolean;
  metricForecastLoading: boolean;
  combinedMetricForecast: CombinedMetricForecastType | null;
  multipleMetricsForecast: CombinedMetricForecastType | null;
  selectedForecast: ForecastItem | null;
  selectedOverviewOption: SelectedOverviewOptionType | null;
  forecastApprovalDetails: ForecastApprovalDetails | null;
}

export interface ForecastAdjustmentsStateType {
  forecastAdjustments: ForecastAdjustment[] | null;
  forecastAdjustmentsLoading: boolean;

  // ── Fetch saved adjustment (endpoint 4) ──────────────────────────────────
  savedAdjustment: FetchSavedAdjustmentResponse | null;
  /** true = request in-flight; false = done; null = not yet triggered */
  savedAdjustmentLoading: boolean;
  /** true when a 204 No Content came back (no saved adjustment exists) */
  savedAdjustmentEmpty: boolean;

  // ── Period and amount (endpoint 1) ────────────────────────────────────────
  periodAndAmount: PeriodAndAmountResponse | null;
  periodAndAmountLoading: boolean;

  // ── Metric hierarchy (endpoint 2) ─────────────────────────────────────────
  metricHierarchyData: MetricHierarchyResponse | null;
  metricHierarchyLoading: boolean;

  // ── Dimension hierarchy (endpoint 3) ─────────────────────────────────────
  dimensionHierarchyData: DimensionHierarchyResponse | null;
  dimensionHierarchyLoading: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Forecast Adjustment API response types
// ─────────────────────────────────────────────────────────────────────────────

/** Shared page-level filter echoed by every adjustment endpoint. */
export interface AdjPageLevelFilter {
  metric_id: number;
  metric_name: string;
  frequency_id: number;
  frequency_value: string;
  dimensions: Array<{
    dim_id: number;
    dim_name: string;
    dim_level_id: number;
    dim_level_value: string;
  }>;
}

// ── Endpoint 1: Period and amount ────────────────────────────────────────────
export interface PeriodAndAmountRow {
  date_id: number;
  forecast_id: number;
  fiscal_year_month: string;
  /** Forecast value for this period — used as the baseline for share/amount calculations */
  forecast_value: number;
}

export interface PeriodAndAmountResponse {
  page_level_filter: AdjPageLevelFilter;
  rows: PeriodAndAmountRow[];
}

// ── Endpoint 2: Metric hierarchy ─────────────────────────────────────────────
export interface MetricHierarchyApiRow {
  metric_id: number;
  metric_name: string;
  level: number;
  forecast_value: number;
  children: MetricHierarchyApiRow[];
}

export interface MetricHierarchyResponse {
  page_level_filter: AdjPageLevelFilter;
  rows: MetricHierarchyApiRow[];
}

// ── Endpoint 3: Dimension hierarchy ──────────────────────────────────────────
export interface DimPropFilter {
  dim_id: number;
  dim_level_ids: number[];
  is_enabled: boolean;
}

export interface DimensionHierarchyApiCell {
  dim_id: number;
  dim_level_id: number;
  dim_level_value: string;
}

export interface DimensionHierarchyApiRow {
  cells: DimensionHierarchyApiCell[];
  forecast_value: number | null;
}

export interface DimensionHierarchyApiPagination {
  page: number;
  page_size: number;
  total_items: number;
}

export interface DimensionHierarchyResponse {
  page_level_filter: AdjPageLevelFilter;
  dim_prop_filters: DimPropFilter[];
  rows: DimensionHierarchyApiRow[];
  pagination: DimensionHierarchyApiPagination;
  selection_forecast_total: number;
}

// ── Endpoint 4: Fetch saved adjustment ────────────────────────────────────────
export interface SavedPeriodAndAmount {
  period_type: string;
  adjust_mode: string;
  adjustment_percentage: number;
  adjustment_amount: number;
  auto_balance: boolean;
  period_start_date_id: number;
  fiscal_year_month_start: string;
  period_end_date_id: number;
  fiscal_year_month_end: string;
  rows: Array<{
    date_id: number;
    forecast_id: number;
    fiscal_year_month: string;
    adjustment_percentage: number;
  }>;
}

export interface SavedMetricHierarchyRow {
  metric_id: number;
  metric_name: string;
  level: number;
  propagation_percentage: number;
  children: SavedMetricHierarchyRow[];
}

export interface SavedMetricHierarchy {
  auto_balance: boolean;
  rows: SavedMetricHierarchyRow[];
}

export interface SavedDimHierarchyValue {
  dim_level_id: number;
  dim_level_value: string;
}

export interface SavedDimHierarchySelectedValue {
  dim_id: number;
  dim_name: string;
  is_enabled: boolean;
  values: SavedDimHierarchyValue[];
}

export interface SavedDimHierarchyRow {
  cells: DimensionHierarchyApiCell[];
  propagation_percentage: number;
}

export interface SavedDimensionHierarchy {
  auto_balance: boolean;
  selected_values: SavedDimHierarchySelectedValue[];
  rows: SavedDimHierarchyRow[];
}

export interface FetchSavedAdjustmentResponse {
  forecast_adjustment_id: number;
  forecast_adj_name: string;
  status: string;
  page_level_filter: AdjPageLevelFilter;
  period_and_amount: SavedPeriodAndAmount | null;
  metric_hierarchy: SavedMetricHierarchy | null;
  dimension_hierarchy: SavedDimensionHierarchy | null;
  reason_for_adjustment: string;
}

export interface MainStateType {
  token: string | null; // ⚠️ DEPRECATED: Keep for backward compatibility
  loggedInUser: any;
  isAuthenticated: boolean; // ✅ NEW: Track authentication status
  user: {
    // ✅ NEW: Store user info from /api/auth/me
    uid: string;
    name: string;
    email: string;
    preferred_username?: string;
    role?: string;
  } | null;
}

export interface UIStateType {
  loading: boolean;
  toast: ToastType | null;
  openChatSection: boolean;
}

export interface ToastType {
  toastMessage: string;
  toastType:
    | "error"
    | "info"
    | "info-square"
    | "success"
    | "warning"
    | "warning-alt"
    | undefined;
  redirectTo?: string | null;
}

export interface ChatBotStateType {
  loading: boolean;
  conversations: [any];
  messages: [any];
}

export interface AdjustmentDimensionGrain {
  dim_level_value: string;
  dim_name: string;
  dim_level_name: string;
  dim_level_id: number;
}

export interface ForecastAdjustment {
  forecast_id: number;
  adjustment_name: string;
  forecast_metric: string;
  forecast_frequency: string;
  dimension_grains: AdjustmentDimensionGrain[];
  status: "Applied" | "Draft" | "Not started";
  last_updated: string;
  forecast_value?: number;
  forecast_unit?: string;
  reason_of_adjustment?: string;
  reason_for_adjustment?: string;
  adjusted_by: string;
}
