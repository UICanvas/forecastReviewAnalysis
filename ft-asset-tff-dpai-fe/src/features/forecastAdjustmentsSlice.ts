import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type {
  ForecastAdjustment,
  ForecastAdjustmentsStateType,
  FetchSavedAdjustmentResponse,
  PeriodAndAmountResponse,
  MetricHierarchyResponse,
  DimensionHierarchyResponse,
} from "../types/globalTypes";

const initialState: ForecastAdjustmentsStateType = {
  // List adjustments
  forecastAdjustments: [],
  forecastAdjustmentsLoading: false,

  // Fetch saved adjustment (endpoint 4)
  savedAdjustment: null,
  savedAdjustmentLoading: false,
  savedAdjustmentEmpty: false,

  // Period and amount (endpoint 1)
  periodAndAmount: null,
  periodAndAmountLoading: false,

  // Metric hierarchy (endpoint 2)
  metricHierarchyData: null,
  metricHierarchyLoading: false,

  // Dimension hierarchy (endpoint 3)
  dimensionHierarchyData: null,
  dimensionHierarchyLoading: false,
};

const forecastadjustmentsSlice = createSlice({
  name: "forecastAdjustments",
  initialState,
  reducers: {
    // ── List adjustments ─────────────────────────────────────────────────────
    getForecastAdjustments: (state, _action: PayloadAction<any>) => {
      state.forecastAdjustments = [];
      state.forecastAdjustmentsLoading = true;
    },
    getForecastAdjustmentsSuccess: (state, action: PayloadAction<any>) => {
      state.forecastAdjustments = action.payload;
      state.forecastAdjustmentsLoading = false;
    },
    getForecastAdjustmentsFailure: (state, _action: PayloadAction<any>) => {
      state.forecastAdjustments = [];
      state.forecastAdjustmentsLoading = false;
    },

    // ── Duplicate ───────────────────────────────────────────────────────────
    /**
     * Optimistically insert a temporary duplicate row immediately so the table
     * updates without waiting for the API. The optimistic row has a negative
     * temp id (e.g. -Date.now()) so it can be identified and replaced/removed.
     */
    duplicateAdjustment: (
      state,
      action: PayloadAction<{
        optimisticRow: ForecastAdjustment;
        sourceForecastId: number;
        adjustmentName: string;
        reasonForAdjustment: string;
      }>,
    ) => {
      state.forecastAdjustments = [
        action.payload.optimisticRow,
        ...(state.forecastAdjustments ?? []),
      ];
    },
    /**
     * Replace the optimistic row with the real one returned by the API.
     */
    duplicateAdjustmentSuccess: (
      state,
      action: PayloadAction<{ tempId: number; realRow: ForecastAdjustment }>,
    ) => {
      if (state.forecastAdjustments) {
        state.forecastAdjustments = state.forecastAdjustments.map((row) =>
          row.forecast_id === action.payload.tempId
            ? action.payload.realRow
            : row,
        );
      }
    },
    /**
     * Remove the optimistic row on API failure so the table stays consistent.
     */
    duplicateAdjustmentFailure: (
      state,
      action: PayloadAction<{ tempId: number }>,
    ) => {
      if (state.forecastAdjustments) {
        state.forecastAdjustments = state.forecastAdjustments.filter(
          (row) => row.forecast_id !== action.payload.tempId,
        );
      }
    },

    // ── Delete ───────────────────────────────────────────────────────────────
    /**
     * Optimistically remove the adjustment row immediately so the table updates
     * without waiting for the API.
     */
    deleteAdjustment: (
      state,
      action: PayloadAction<{ forecastId: number; originalRow: ForecastAdjustment }>,
    ) => {
      if (state.forecastAdjustments) {
        state.forecastAdjustments = state.forecastAdjustments.filter(
          (row) => row.forecast_id !== action.payload.forecastId,
        );
      }
    },
    deleteAdjustmentSuccess: () => {
      // Already filtered optimistically
    },
    deleteAdjustmentFailure: (
      state,
      action: PayloadAction<{ originalRow: ForecastAdjustment }>,
    ) => {
      // Restore the deleted row
      if (state.forecastAdjustments) {
        state.forecastAdjustments = [
          action.payload.originalRow,
          ...state.forecastAdjustments,
        ];
      }
    },

    // ── Fetch saved adjustment (endpoint 4) ──────────────────────────────────
    fetchSavedAdjustment: (state, _action: PayloadAction<{
      metric_id: number;
      dimension_filters: string;
      frequency_id?: number;
    }>) => {
      state.savedAdjustment = null;
      state.savedAdjustmentLoading = true;
      state.savedAdjustmentEmpty = false;
    },
    fetchSavedAdjustmentSuccess: (
      state,
      action: PayloadAction<FetchSavedAdjustmentResponse>,
    ) => {
      state.savedAdjustment = action.payload;
      state.savedAdjustmentLoading = false;
      state.savedAdjustmentEmpty = false;
    },
    fetchSavedAdjustmentEmpty: (state) => {
      state.savedAdjustment = null;
      state.savedAdjustmentLoading = false;
      state.savedAdjustmentEmpty = true;
    },
    fetchSavedAdjustmentFailure: (state, _action: PayloadAction<any>) => {
      state.savedAdjustment = null;
      state.savedAdjustmentLoading = false;
      state.savedAdjustmentEmpty = false;
    },
    clearSavedAdjustment: (state) => {
      state.savedAdjustment = null;
      state.savedAdjustmentLoading = false;
      state.savedAdjustmentEmpty = false;
    },

    // ── Period and amount (endpoint 1) ────────────────────────────────────────
    getPeriodAndAmount: (state, _action: PayloadAction<{
      metric_id: number;
      dimension_filters: string;
      frequency_id?: number;
    }>) => {
      state.periodAndAmount = null;
      state.periodAndAmountLoading = true;
    },
    getPeriodAndAmountSuccess: (
      state,
      action: PayloadAction<PeriodAndAmountResponse>,
    ) => {
      state.periodAndAmount = action.payload;
      state.periodAndAmountLoading = false;
    },
    getPeriodAndAmountFailure: (state, _action: PayloadAction<any>) => {
      state.periodAndAmount = null;
      state.periodAndAmountLoading = false;
    },

    // ── Metric hierarchy (endpoint 2) ─────────────────────────────────────────
    getAdjMetricHierarchy: (state, _action: PayloadAction<{
      metric_id: number;
      dimension_filters: string;
      frequency_id?: number;
      period_start_date_id?: number;
      period_end_date_id?: number;
    }>) => {
      state.metricHierarchyData = null;
      state.metricHierarchyLoading = true;
    },
    getAdjMetricHierarchySuccess: (
      state,
      action: PayloadAction<MetricHierarchyResponse>,
    ) => {
      state.metricHierarchyData = action.payload;
      state.metricHierarchyLoading = false;
    },
    getAdjMetricHierarchyFailure: (state, _action: PayloadAction<any>) => {
      state.metricHierarchyData = null;
      state.metricHierarchyLoading = false;
    },

    // ── Dimension hierarchy (endpoint 3) ─────────────────────────────────────
    getAdjDimensionHierarchy: (state, _action: PayloadAction<{
      metric_id: number;
      dimension_filters: string;
      frequency_id?: number;
      period_start_date_id?: number;
      period_end_date_id?: number;
      dim_prop_filters?: string;
      page?: number;
      page_size?: number;
    }>) => {
      state.dimensionHierarchyData = null;
      state.dimensionHierarchyLoading = true;
    },
    getAdjDimensionHierarchySuccess: (
      state,
      action: PayloadAction<DimensionHierarchyResponse>,
    ) => {
      state.dimensionHierarchyData = action.payload;
      state.dimensionHierarchyLoading = false;
    },
    getAdjDimensionHierarchyFailure: (state, _action: PayloadAction<any>) => {
      state.dimensionHierarchyData = null;
      state.dimensionHierarchyLoading = false;
    },
  },
});

export const forecastAdjustmentsActions = forecastadjustmentsSlice.actions;

export default forecastadjustmentsSlice.reducer;
