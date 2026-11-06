import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { ForecastInsightsStateType } from "../types/globalTypes";

const initialState: ForecastInsightsStateType = {
  summary: null,
  forecastInformation: null,
  reliablities: [],
  planPerformances: [],
  chartDataPoints: [],
  dimensionLevels: null,
  dimensionLevelsLoading: false,
  forecastOverview: null,
  selectedDimLevels: {},
  forecastReviewFilters: null,
  forecastReviewFiltersLoading: false,
  metricForecastLoading: false,
  combinedMetricForecast: null,
  multipleMetricsForecast: null,
  selectedPageFrequency: null,
  selectedForecast: null,
  forecastApprovalDetails: null,
  selectedOverviewOption: null,
};

const forecastInsightsSlice = createSlice({
  name: "forecastInsights",
  initialState,
  reducers: {
    // Summary
    getForecastSummary: (state, _action: PayloadAction<any>) => {
      state.summary = null;
    },
    getForecastSummarySuccess: (state, action: PayloadAction<any>) => {
      state.summary = action.payload;
    },
    getForecastSummaryFailure: (state) => {
      state.summary = null;
    },

    // Forecast Information
    getForecastInformation: (state) => {
      state.forecastInformation = null;
    },
    getForecastInformationSuccess: (state, action: PayloadAction<any>) => {
      state.forecastInformation = action.payload;
    },
    getForecastInformationFailure: (state, _action: PayloadAction<any>) => {
      state.forecastInformation = null;
    },

    // Forecast Reliability
    getForecastReliability: (state) => {
      state.reliablities = [];
    },
    getForecastReliabilitySuccess: (state, action: PayloadAction<any>) => {
      state.reliablities = action.payload;
    },
    getForecastReliabilityFailure: (state) => {
      state.reliablities = [];
    },

    // Plan Performance
    getPlanPerformance: (state) => {
      state.planPerformances = [];
    },
    getPlanPerformanceSuccess: (state, action: PayloadAction<any>) => {
      state.planPerformances = action.payload;
    },
    getPlanPerformanceFailure: (state, _action: PayloadAction<any>) => {
      state.planPerformances = [];
    },

    // Chart Data Points (Donut Chart)
    getChartDataPoints: (state) => {
      state.chartDataPoints = [];
    },
    getChartDataPointsSuccess: (state, action: PayloadAction<any>) => {
      state.chartDataPoints = action.payload;
    },
    getChartDataPointsFailure: (state, _action: PayloadAction<any>) => {
      state.chartDataPoints = [];
    },

    // Selected Forecast
    setSelectedOverviewOption: (state, action) => {
      state.selectedOverviewOption = action.payload;
    },
    clearSelectedOverviewOption: (state) => {
      state.selectedOverviewOption = null;
    },

    // Dimension Levels
    getDimensionLevels: (state, _action: PayloadAction<any>) => {
      state.dimensionLevels = null;
      state.dimensionLevelsLoading = true;
    },
    getDimensionLevelsSuccess: (state, action: PayloadAction<any>) => {
      state.dimensionLevels = action.payload;
      state.dimensionLevelsLoading = false;
    },
    getDimensionLevelsFailure: (state, _action: PayloadAction<any>) => {
      state.dimensionLevels = null;
      state.dimensionLevelsLoading = false;
    },

    /**** Forecast Overview *****/

    // Forecast Overview
    getForecastOverview: (state, _action: PayloadAction<any>) => {
      state.forecastOverview = null;
    },
    getForecastOverviewSuccess: (state, action: PayloadAction<any>) => {
      state.forecastOverview = action.payload;
    },
    getForecastOverviewFailure: (state, _action: PayloadAction<any>) => {
      state.forecastOverview = null;
    },

    // Update forecast status
    updateForecastStatus: (_state, _action: PayloadAction<any>) => {},
    updateForecastStatusSuccess: (_state, _action: PayloadAction<any>) => {},
    updateForecastStatusFailure: (_state, _action: PayloadAction<any>) => {},

    // Dimension filter actions
    setSelectedFilters: (state, action) => {
      state.selectedDimLevels = action.payload;
    },
    updateFilter: (state, action) => {
      const { dimId, levelCode } = action.payload;
      state.selectedDimLevels[dimId] = levelCode;
    },
    clearFilters: (state) => {
      state.selectedDimLevels = {};
    },

    // Frequency filter
    setSelectedPageFrequency: (state, action) => {
      state.selectedPageFrequency = action.payload;
    },
    updateSelectedPageFrequency: (state, action) => {
      state.selectedPageFrequency = action.payload;
    },
    clearSelectedPageFrequency: (state) => {
      state.selectedPageFrequency = 1;
    },

    // Selected Forecast
    setSelectedForecast: (state, action) => {
      state.selectedForecast = action.payload;
    },
    clearSelectedForecast: (state) => {
      state.selectedForecast = null;
    },

    /**** Forecast Review *****/

    //Filters
    getForecastReviewFilters: (state) => {
      state.forecastReviewFilters = null;
      state.forecastReviewFiltersLoading = true;
    },
    getForecastReviewFiltersSuccess: (state, action: PayloadAction<any>) => {
      state.forecastReviewFilters = action.payload;
      state.forecastReviewFiltersLoading = false;
    },
    getForecastReviewFiltersFailure: (state, _action: PayloadAction<any>) => {
      state.forecastReviewFilters = null;
      state.forecastReviewFiltersLoading = false;
    },

    //Metric Forecas
    getMetricForecast: (state, _action: PayloadAction<any>) => {
      state.combinedMetricForecast = null;
      state.metricForecastLoading = true;
    },
    getMetricForecastSuccess: (state, action: PayloadAction<any>) => {
      state.combinedMetricForecast = action.payload;
      state.metricForecastLoading = false;
    },
    getMetricForecastFailure: (state, _action: PayloadAction<any>) => {
      state.combinedMetricForecast = null;
      state.metricForecastLoading = false;
    },

    // Multiple Metrics Forecast
    getMultipleMetricsForecast: (state, _action: PayloadAction<any>) => {
      state.multipleMetricsForecast = null;
    },
    getMultipleMetricsForecastSuccess: (state, action: PayloadAction<any>) => {
      state.multipleMetricsForecast = action.payload;
    },
    getMultipleMetricsForecastFailure: (state, _action: PayloadAction<any>) => {
      state.multipleMetricsForecast = null;
    },
    resetMultipleMetricsForecastData: (state) => {
      state.multipleMetricsForecast = null;
    },

    //Approve Forecast
    approveForecast: (state, _action: PayloadAction<any>) => {
      state.forecastApprovalDetails = null;
    },
    approveForecastSuccess: (state, action: PayloadAction<any>) => {
      state.forecastApprovalDetails = action.payload;
    },
    approveForecastFailure: (state, _action: PayloadAction<any>) => {
      state.forecastApprovalDetails = null;
    },
    clearApprovalDetails: (state) => {
      state.forecastApprovalDetails = null;
    },

    // Undo Approve Forecast
    undoApproveForecast: (state, _action: PayloadAction<any>) => {
      state.forecastApprovalDetails = null;
    },
    undoApproveForecastSuccess: (state, action: PayloadAction<any>) => {
      state.forecastApprovalDetails = action.payload;
    },
    undoApproveForecastFailure: (state, _action: PayloadAction<any>) => {
      state.forecastApprovalDetails = null;
    },

  },
});

export const forecastInsightsActions = forecastInsightsSlice.actions;

export default forecastInsightsSlice.reducer;
