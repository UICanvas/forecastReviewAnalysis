import type { ForecastSummary } from "../types/globalTypes";

/**
 * Builds the data and options object for the meter chart used across
 * ForecastInsights, ForecastOverview, and ForecastReview.
 */
export const buildMeterChartConfig = (
  summary: ForecastSummary,
  theme: string,
) => ({
  data: [
    {
      group: "Not Started",
      value: summary.to_review,
    },
    {
      group: "Review in Progress",
      value: summary.review_in_progress,
    },
    {
      group: "Approved",
      value: summary.forecast_approved,
    },
  ],
  options: {
    height: "35px",
    theme,
    toolbar: {
      enabled: false,
    },
    legend: {
      enabled: false,
    },
    meter: {
      proportional: {
        total: summary.total_forecast,
        unit: "",
      },
    },
    color: {
      pairing: {
        option: 2, // Selects a specific Carbon palette variant
      },
    },
  },
});
