import type { AxiosResponse } from "axios";
import type { HttpResponse } from "../types/globalTypes";
import axios from "axios";

const VITE_API_BASE_URL = import.meta.env.VITE_ADJUSTMENTS_BASE_URL;

const http = axios.create({
  baseURL: VITE_API_BASE_URL,
  timeout: 50000,
  headers: {
    "Content-Type": "application/json",
    // ngrok header removed for production security
    // Only add development-specific headers in local environment
    ...(import.meta.env.DEV && { "ngrok-skip-browser-warning": "true" }),
  },
});

//Helper function to handle responses
const handleResponse = (response: AxiosResponse): HttpResponse => {
  return response.data;
};

//Helper function to handle errors
const handleError = (error: any) => {
  console.error("API Error:", error.response?.data || error.message);
  throw error.response?.data || error;
};

// ── Dummy fallback data — returned when the Adjustments Service (port 8003)
// is unavailable. Mirrors the full ForecastAdjustment shape from globalTypes.
// Remove / swap for the live call once the service is stable.
const DUMMY_ADJUSTMENTS = [
  {
    forecast_id: 1,
    adjustment_name: "Q3 FSS delivery ramp",
    forecast_metric: "Revenue",
    forecast_frequency: "Month",
    dimension_grains: [
      { dim_level_value: "EMEA",            dim_name: "Geography",    dim_level_name: "Region",       dim_level_id: 1001 },
      { dim_level_value: "FSS",             dim_name: "Industry",     dim_level_name: "Sector",       dim_level_id: 2001 },
      { dim_level_value: "Cloud & Cognitive", dim_name: "Product Line", dim_level_name: "Portfolio",  dim_level_id: 3001 },
      { dim_level_value: "Direct",          dim_name: "Channel",      dim_level_name: "Sales Channel",dim_level_id: 4001 },
    ],
    status: "Applied" as const,
    last_updated: "11/15/2024",
    forecast_value: 238491,
    forecast_unit: "Currency",
    reason_of_adjustment: "The Q3 pipeline for EMEA financial services shows a 15% increase in active customer acquisition, requiring adjustments to the forecast baseline.",
    adjusted_by: "Emily Carter",
  },
  {
    forecast_id: 2,
    adjustment_name: "S&T contractor ramp — Iberia",
    forecast_metric: "Revenue",
    forecast_frequency: "Month",
    dimension_grains: [
      { dim_level_value: "EMEA",       dim_name: "Geography",    dim_level_name: "Region",       dim_level_id: 1001 },
      { dim_level_value: "FSS",        dim_name: "Industry",     dim_level_name: "Sector",       dim_level_id: 2001 },
      { dim_level_value: "Consulting", dim_name: "Product Line", dim_level_name: "Portfolio",    dim_level_id: 3002 },
      { dim_level_value: "Partner",    dim_name: "Channel",      dim_level_name: "Sales Channel",dim_level_id: 4002 },
    ],
    status: "Draft" as const,
    last_updated: "11/10/2024",
    forecast_value: 238491,
    forecast_unit: "Percentage",
    reason_of_adjustment: "The Q3 pipeline for EMEA financial services shows a 15% increase in active customer acquisition, requiring adjustments to the forecast baseline.",
    adjusted_by: "Olivia Martinez",
  },
  {
    forecast_id: 3,
    adjustment_name: "FSS org redesign, H2 costs",
    forecast_metric: "Cost",
    forecast_frequency: "Year",
    dimension_grains: [
      { dim_level_value: "EMEA",           dim_name: "Geography",    dim_level_name: "Region",       dim_level_id: 1001 },
      { dim_level_value: "FSS",            dim_name: "Industry",     dim_level_name: "Sector",       dim_level_id: 2001 },
      { dim_level_value: "Infrastructure", dim_name: "Product Line", dim_level_name: "Portfolio",    dim_level_id: 3003 },
      { dim_level_value: "Indirect",       dim_name: "Channel",      dim_level_name: "Sales Channel",dim_level_id: 4003 },
    ],
    status: "Draft" as const,
    last_updated: "11/08/2024",
    forecast_value: 317642,
    forecast_unit: "Quantity",
    reason_of_adjustment: "The Q3 pipeline for EMEA financial services shows a 15% increase in active customer acquisition, requiring adjustments to the forecast baseline.",
    adjusted_by: "James O'Connor",
  },
  {
    forecast_id: 4,
    adjustment_name: "EMEA Revenue baseline true-up",
    forecast_metric: "Revenue",
    forecast_frequency: "Year",
    dimension_grains: [
      { dim_level_value: "EMEA",     dim_name: "Geography",    dim_level_name: "Region",       dim_level_id: 1001 },
      { dim_level_value: "FSS",      dim_name: "Industry",     dim_level_name: "Sector",       dim_level_id: 2001 },
      { dim_level_value: "Security", dim_name: "Product Line", dim_level_name: "Portfolio",    dim_level_id: 3004 },
      { dim_level_value: "Digital",  dim_name: "Channel",      dim_level_name: "Sales Channel",dim_level_id: 4004 },
    ],
    status: "Not started" as const,
    last_updated: "11/05/2024",
    forecast_value: 459283,
    forecast_unit: "Currency",
    reason_of_adjustment: "Q3 pipeline in EMEA financial services indicates revenue growth, requiring baseline adjustments.",
    adjusted_by: "Michael Bennett",
  },
  {
    forecast_id: 5,
    adjustment_name: "Q3/Q4 phasing correction",
    forecast_metric: "Price",
    forecast_frequency: "Month",
    dimension_grains: [
      { dim_level_value: "EMEA",      dim_name: "Geography",    dim_level_name: "Region",       dim_level_id: 1001 },
      { dim_level_value: "FSS",       dim_name: "Industry",     dim_level_name: "Sector",       dim_level_id: 2001 },
      { dim_level_value: "Analytics", dim_name: "Product Line", dim_level_name: "Portfolio",    dim_level_id: 3005 },
      { dim_level_value: "Direct",    dim_name: "Channel",      dim_level_name: "Sales Channel",dim_level_id: 4001 },
    ],
    status: "Applied" as const,
    last_updated: "11/01/2024",
    forecast_value: 521374,
    forecast_unit: "Percentage",
    reason_of_adjustment: "In Q3, the EMEA financial services pricing strategy was revised, impacting the forecast baseline.",
    adjusted_by: "Sophia Ramirez",
  },
  {
    forecast_id: 6,
    adjustment_name: "Adjustment 002 Draft",
    forecast_metric: "Volume",
    forecast_frequency: "Year",
    dimension_grains: [
      { dim_level_value: "EMEA",              dim_name: "Geography",    dim_level_name: "Region",       dim_level_id: 1001 },
      { dim_level_value: "FSS",               dim_name: "Industry",     dim_level_name: "Sector",       dim_level_id: 2001 },
      { dim_level_value: "Cloud & Cognitive", dim_name: "Product Line", dim_level_name: "Portfolio",    dim_level_id: 3001 },
      { dim_level_value: "Partner",           dim_name: "Channel",      dim_level_name: "Sales Channel",dim_level_id: 4002 },
    ],
    status: "Draft" as const,
    last_updated: "10/28/2024",
    forecast_value: 689205,
    forecast_unit: "Quantity",
    reason_of_adjustment: "The Q3 sales outlook for EMEA financial services shows volume growth, requiring forecast adjustments.",
    adjusted_by: "David Kim",
  },
  {
    forecast_id: 7,
    adjustment_name: "EMEA Revenue Q4 uplift",
    forecast_metric: "Revenue",
    forecast_frequency: "Year",
    dimension_grains: [
      { dim_level_value: "EMEA",       dim_name: "Geography",    dim_level_name: "Region",       dim_level_id: 1001 },
      { dim_level_value: "FSS",        dim_name: "Industry",     dim_level_name: "Sector",       dim_level_id: 2001 },
      { dim_level_value: "Consulting", dim_name: "Product Line", dim_level_name: "Portfolio",    dim_level_id: 3002 },
      { dim_level_value: "Indirect",   dim_name: "Channel",      dim_level_name: "Sales Channel",dim_level_id: 4003 },
    ],
    status: "Applied" as const,
    last_updated: "10/25/2024",
    forecast_value: 734918,
    forecast_unit: "Currency",
    reason_of_adjustment: "The Q3 sales outlook for EMEA financial services shows revenue growth, requiring forecast adjustments.",
    adjusted_by: "Isabella Nguyen",
  },
  {
    forecast_id: 8,
    adjustment_name: "FX revision EUR/USD",
    forecast_metric: "Cost",
    forecast_frequency: "Month",
    dimension_grains: [
      { dim_level_value: "EMEA",           dim_name: "Geography",    dim_level_name: "Region",       dim_level_id: 1001 },
      { dim_level_value: "FSS",            dim_name: "Industry",     dim_level_name: "Sector",       dim_level_id: 2001 },
      { dim_level_value: "Infrastructure", dim_name: "Product Line", dim_level_name: "Portfolio",    dim_level_id: 3003 },
      { dim_level_value: "Digital",        dim_name: "Channel",      dim_level_name: "Sales Channel",dim_level_id: 4004 },
    ],
    status: "Draft" as const,
    last_updated: "10/20/2024",
    forecast_value: 812346,
    forecast_unit: "Percentage",
    reason_of_adjustment: "The Q3 sales outlook for EMEA financial services requires cost adjustments due to FX rate revisions.",
    adjusted_by: "Liam Thompson",
  },
  {
    forecast_id: 9,
    adjustment_name: "Baseline true-up post Q2 close",
    forecast_metric: "Revenue",
    forecast_frequency: "Year",
    dimension_grains: [
      { dim_level_value: "EMEA",     dim_name: "Geography",    dim_level_name: "Region",       dim_level_id: 1001 },
      { dim_level_value: "FSS",      dim_name: "Industry",     dim_level_name: "Sector",       dim_level_id: 2001 },
      { dim_level_value: "Security", dim_name: "Product Line", dim_level_name: "Portfolio",    dim_level_id: 3004 },
      { dim_level_value: "Direct",   dim_name: "Channel",      dim_level_name: "Sales Channel",dim_level_id: 4001 },
    ],
    status: "Draft" as const,
    last_updated: "10/15/2024",
    forecast_value: 967531,
    forecast_unit: "Quantity",
    reason_of_adjustment: "The Q3 sales outlook for EMEA financial services requires baseline true-up adjustments post Q2 close.",
    adjusted_by: "Mia Patel",
  },
  {
    forecast_id: 10,
    adjustment_name: "Model under-forecast, S&T expansion",
    forecast_metric: "Cost",
    forecast_frequency: "Year",
    dimension_grains: [
      { dim_level_value: "EMEA",      dim_name: "Geography",    dim_level_name: "Region",       dim_level_id: 1001 },
      { dim_level_value: "FSS",       dim_name: "Industry",     dim_level_name: "Sector",       dim_level_id: 2001 },
      { dim_level_value: "Analytics", dim_name: "Product Line", dim_level_name: "Portfolio",    dim_level_id: 3005 },
      { dim_level_value: "Partner",   dim_name: "Channel",      dim_level_name: "Sales Channel",dim_level_id: 4002 },
    ],
    status: "Draft" as const,
    last_updated: "10/10/2024",
    forecast_value: 1054827,
    forecast_unit: "Currency",
    reason_of_adjustment: "The Q3 sales outlook for EMEA financial services shows model under-forecast, requiring cost adjustments.",
    adjusted_by: "Ethan Brooks",
  },
  {
    forecast_id: 11,
    adjustment_name: "APAC new-logo pipeline adjustment",
    forecast_metric: "Revenue",
    forecast_frequency: "Quarter",
    dimension_grains: [
      { dim_level_value: "APAC",              dim_name: "Geography",    dim_level_name: "Region",       dim_level_id: 1003 },
      { dim_level_value: "Technology",        dim_name: "Industry",     dim_level_name: "Sector",       dim_level_id: 2003 },
      { dim_level_value: "Cloud & Cognitive", dim_name: "Product Line", dim_level_name: "Portfolio",    dim_level_id: 3001 },
      { dim_level_value: "Digital",           dim_name: "Channel",      dim_level_name: "Sales Channel",dim_level_id: 4004 },
    ],
    status: "Not started" as const,
    last_updated: "10/05/2024",
    forecast_value: 423700,
    forecast_unit: "Percentage",
    reason_of_adjustment: "New logo pipeline in APAC technology sector has not yet been incorporated into the baseline forecast.",
    adjusted_by: "Priya Sharma",
  },
];

const adjustmentsService = {
  /**
   * Endpoint 4 — GET /api/v1/forecast-adjustments
   * Fetch the most recent non-archived saved adjustment for the given
   * metric + dimension selection. Returns null (204 path) when none exists.
   */
  async fetchSavedAdjustment(params: {
    metric_id: number;
    dimension_filters: string;
    frequency_id?: number;
  }) {
    try {
      const response = await http.get(`/`, { params, validateStatus: (s) => s === 200 || s === 204 });
      if (response.status === 204) return null;
      return handleResponse(response);
    } catch (error) {
      handleError(error);
    }
  },

  /**
   * Endpoint 1 — GET /api/v1/forecast-adjustments/period-and-amount
   */
  async getPeriodAndAmount(params: {
    metric_id: number;
    dimension_filters: string;
    frequency_id?: number;
  }) {
    try {
      const response = await http.get(`/period-and-amount`, { params });
      return handleResponse(response);
    } catch (error) {
      handleError(error);
    }
  },

  /**
   * Endpoint 2 — GET /api/v1/forecast-adjustments/metric-hierarchy
   */
  async getAdjMetricHierarchy(params: {
    metric_id: number;
    dimension_filters: string;
    frequency_id?: number;
    period_start_date_id?: number;
    period_end_date_id?: number;
  }) {
    try {
      const response = await http.get(`/metric-hierarchy`, { params });
      return handleResponse(response);
    } catch (error) {
      handleError(error);
    }
  },

  /**
   * Endpoint 3 — GET /api/v1/forecast-adjustments/dimension-hierarchy
   */
  async getAdjDimensionHierarchy(params: {
    metric_id: number;
    dimension_filters: string;
    frequency_id?: number;
    period_start_date_id?: number;
    period_end_date_id?: number;
    dim_prop_filters?: string;
    page?: number;
    page_size?: number;
  }) {
    try {
      const response = await http.get(`/dimension-hierarchy`, { params });
      return handleResponse(response);
    } catch (error) {
      handleError(error);
    }
  },

  async duplicateAdjustment(payload: {
    source_forecast_id: number;
    adjustment_name: string;
    reason_for_adjustment: string;
  }) {
    try {
      const response = await http.post(`/duplicate`, payload);
      return handleResponse(response);
    } catch (error) {
      handleError(error);
    }
  },

  async deleteAdjustment(forecastId: number) {
    try {
      const response = await http.delete(`/delete/${forecastId}`);
      return handleResponse(response);
    } catch (error) {
      handleError(error);
    }
  },

  async getForecastAdjustments() {
    try {
      const response = await http.get(`/list`);
      return handleResponse(response);
    } catch {
      // API unavailable — return dummy data so the table is never empty
      console.warn("Adjustments Service unavailable, using dummy data.");
      return { data: DUMMY_ADJUSTMENTS };
    }
  },
};

export default adjustmentsService;
