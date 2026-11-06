import type { AxiosResponse } from "axios";
import type { HttpResponse } from "../types/globalTypes";
import axios from "axios";

const VITE_API_BASE_URL = import.meta.env.VITE_FORECAST_BASE_URL;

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

const forecastService = {
  // Summary
  async getForecastSummary(payload: any) {
    try {
      const response = await http.get<AxiosResponse>(`/home`, {
        params: payload,
      });
      return handleResponse(response);
    } catch (error) {
      handleError(error);
    }
  },

  // Forecast Reliability
  async getForecastReliability() {
    try {
      const response = await http.get<AxiosResponse>(`/home/reliability`);
      return handleResponse(response);
    } catch (error) {
      handleError(error);
    }
  },

  // Forecast Information
  async getForecastInformation() {
    try {
      const response = await http.get<AxiosResponse>(`/home/information`);
      return handleResponse(response);
    } catch (error) {
      handleError(error);
    }
  },

  // Plan Performance
  async getPlanPerformance() {
    try {
      const response = await http.get<AxiosResponse>(`/home/plan-performance`);
      return handleResponse(response);
    } catch (error) {
      handleError(error);
    }
  },

  // Chart Data Points (Donut Chart)
  async getChartDataPoints() {
    try {
      const response = await http.get<AxiosResponse>(`/home/donut-chart`);
      return handleResponse(response);
    } catch (error) {
      handleError(error);
    }
  },

  // Dimension Levels
  async getDimensionLevels(payload: any) {
    try {
      const response = await http.get<AxiosResponse>(
        `/overview/dimension-levels`,
      );
      return handleResponse(response);
    } catch (error) {
      handleError(error);
    }
  },

  // Forecast Overview
  async getForecastOverview(payload: any) {
    try {
      const response = await http.post<AxiosResponse>(`/overview`, payload);
      // const data = {
      //     data: {
      //         "summary": {
      //             "total_flagged": 12,
      //             "percentage_impacted": 4.6
      //         },
      //         "forecasts": [
      //             {
      //                 "forecast_id": 1,
      //                 "metric": "Alumini",
      //                 "horizon": "Jan FY26",
      //                 "dimension_grain": [
      //                     { "dim_level_value": "France", "dim_name": "Geography", "dim_level_name": "Country" },
      //                     { "dim_level_value": "Germany", "dim_name": "Geography", "dim_level_name": "Country" },
      //                     { "dim_level_value": "Retail", "dim_name": "Industry", "dim_level_name": "Sector" },
      //                     { "dim_level_value": "Technology", "dim_name": "Industry", "dim_level_name": "Sector" },
      //                     { "dim_level_value": "HR", "dim_name": "Department", "dim_level_name": "Team" },
      //                     { "dim_level_value": "IT", "dim_name": "Department", "dim_level_name": "Team" },
      //                     { "dim_level_value": "Laptop Pro X1", "dim_name": "Product", "dim_level_name": "Unit" },
      //                     { "dim_level_value": "Smartphone Ultra", "dim_name": "Product", "dim_level_name": "Unit" },
      //                     { "dim_level_value": "North America", "dim_name": "Region", "dim_level_name": "Region" },
      //                     { "dim_level_value": "EMEA", "dim_name": "Region", "dim_level_name": "Region" },
      //                     { "dim_level_value": "Marketing", "dim_name": "Team", "dim_level_name": "Team" },
      //                     { "dim_level_value": "Sales", "dim_name": "Team", "dim_level_name": "Team" },
      //                     { "dim_level_value": "Total UT", "dim_name": "Unified Taxonomy", "dim_level_name": "Total" },
      //                     { "dim_level_value": "UT10 - Unit", "dim_name": "Unified Taxonomy", "dim_level_name": "Unit" }
      //                 ],
      //                 "overall_health_score": 85.5,
      //                 "confidence_score": 78.3,
      //                 "forecast_value": 1250000.50,
      //                 "forecast_view_link": "/forecast/view/1"
      //             },
      //             {
      //                 "forecast_id": 2,
      //                 "metric": "Revenue",
      //                 "horizon": "Jan FY25",
      //                 "dimension_grain": [
      //                     { "dim_level_value": "Smartphone Ultra", "dim_name": "Product", "dim_level_name": "Unit" },
      //                     { "dim_level_value": "North America", "dim_name": "Region", "dim_level_name": "Region" },
      //                     { "dim_level_value": "EMEA", "dim_name": "Region", "dim_level_name": "Region" },
      //                     { "dim_level_value": "Marketing", "dim_name": "Team", "dim_level_name": "Team" },
      //                     { "dim_level_value": "Sales", "dim_name": "Team", "dim_level_name": "Team" },
      //                     { "dim_level_value": "Total UT", "dim_name": "Unified Taxonomy", "dim_level_name": "Total" },
      //                     { "dim_level_value": "UT10 - Unit", "dim_name": "Unified Taxonomy", "dim_level_name": "Unit" }
      //                 ],
      //                 "overall_health_score": 85,
      //                 "confidence_score": 78,
      //                 "forecast_value": 1250000,
      //                 "forecast_view_link": "/forecast/view/1"
      //             }
      //         ],
      //         "total_count": 12
      //     },
      //     status: 200,        // HTTP status code
      //     statusText: "OK",   // Status text
      //     headers: {},        // Response headers
      //     config: {
      //         headers: {} as any
      //     },         // Axios config
      //     request: {}         // Request object
      // }
      return handleResponse(response);
      // return handleResponse(data);
    } catch (error) {
      handleError(error);
    }
  },

  // Update forecast status
  async updateForecastStatus(payload: any) {
    try {
      const response = await http.patch<AxiosResponse>(
        `/overview/review-status`,
        payload,
      );
      return handleResponse(response);
    } catch (error) {
      console.error("Error while updating forecast status:", error);
      handleError(error);
    }
  },

  // Get forecast review filters
  async getForecastReviewFilters() {
    try {
      const response = await http.get<AxiosResponse>(`/review/filters`);
      return handleResponse(response);
    } catch (error) {
      console.error("Error fetching forecast filters:", error);
      handleError(error);
    }
  },

  // Get metric forecast
  async getMetricForecast(payload: any) {
    try {
      const response = await http.post<AxiosResponse>(
        `/review/metric-forecast`,
        payload,
      );
      return handleResponse(response);
    } catch (error) {
      console.error("Error while fetching metric forecast :", error);
      handleError(error);
    }
  },

  // Approve forecast
  async approveForecast(payload: any) {
    try {
      const response = await http.patch<AxiosResponse>(
        `/review/approve-forecast`,
        payload,
      );
      return handleResponse(response);
    } catch (error) {
      console.error("Error while approving forecast :", error);
      handleError(error);
    }
  },

  // Undo Approve forecast
  async undoApproveForecast(payload: any) {
    try {
      const response = await http.patch<AxiosResponse>(
        `/review/approvals/${payload}/cancel`,
      );
      return handleResponse(response);
    } catch (error) {
      console.error("Error while undoing approve forecast:", error);
      handleError(error);
    }
  },

  //**** Forecast Adjustmemts *****//

  // Forecast Adjustments
};

export default forecastService;
