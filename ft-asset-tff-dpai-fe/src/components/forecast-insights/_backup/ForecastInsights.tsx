import { MeterChart } from "@carbon/charts-react";
import "./ForecastInsights.scss";
import ForecastCardView from "./ForecastCardView";
import emptyStateDark from "../../assets/images/empty_state_illustrations/dark-theme.png";
import emptyStateLight from "../../assets/images/empty_state_illustrations/light-theme.png";
import "@carbon/charts-react/styles.css";
import "@carbon/charts/styles.css";
import {
  Column,
  Grid,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  ThemeContext,
  Tile,
} from "@carbon/react";
import { useDispatch, useSelector } from "react-redux";
import type { StateType } from "../../types/globalTypes";
import React, { useContext, useEffect, useState } from "react";
import { forecastInsightsActions } from "../../features/forecastInsightsSlice";
import { formatNumber } from "../../Utilities/formatNumbers";
import { buildMeterChartConfig } from "../../Utilities/meterChartUtils";
import { PageHeader } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeader";
import { PageHeaderContent } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderContent";
import { PageHeaderTabBar } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderTabBar";
import { EmptyState } from "@carbon/ibm-products";

const ForecastInsights = () => {
  const dispatch = useDispatch();
  const user = useSelector((state: StateType) => state.main.user);
  const forecastSummary = useSelector(
    (state: StateType) => state.forecastInsights.summary,
  );
  const chartDataPoints = useSelector(
    (state: StateType) => state.forecastInsights.chartDataPoints,
  );
  const theme = useContext(ThemeContext);
  const isDark = theme.theme === "g100";

  const getCssVar = (name: string) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  const chartAlertColors = {
    Stable:
      getCssVar("--cds-support-success-inverse") ||
      (isDark ? "#6fdc8c" : "#42be65"),
    Cautious:
      getCssVar("--cds-support-warning") || (isDark ? "#f8d66d" : "#f1c21b"),
    Critical:
      getCssVar("--cds-support-error-inverse") ||
      (isDark ? "#ff8389" : "#da1e28"),
  };

  const [meterChartData, setMeterChartData] = useState<any>(null);

  useEffect(() => {
    dispatch(forecastInsightsActions.getForecastSummary({ user_id: user?.uid || null }));
    dispatch(forecastInsightsActions.getChartDataPoints());
    dispatch(forecastInsightsActions.getForecastReliability());
    dispatch(forecastInsightsActions.clearSelectedForecast());
  }, []);

  useEffect(() => {
    if (forecastSummary) {
      setMeterChartData(buildMeterChartConfig(forecastSummary, theme.theme ?? "white"));
    }
  }, [forecastSummary, theme?.theme]);

  const getPercentage = (value: number) => {
    if (!value) return null;
    const per = (value * 100) / Number(forecastSummary?.total_forecast);
    return per.toFixed(2) + "%";
  };

  return (
    <div className="f-insights-component">
      <div className={`forecast-container full-width`}>
        <Tabs>
          <PageHeader>
            <PageHeaderContent title={"undefined"}>
              {/* Status Overview */}
              <div className="status-overview-div">
                <div className="starter-text">
                  <p>Hello!</p>
                  <p className="username">{user?.name}</p>
                  <p className="desc">
                    Welcome to your Touchless Forecasting workspace. Boost
                    planning and finance performance with AI-driven forecasting,
                    scenario modeling, and proactive risk detection. Let's
                    identify risks before they affect your business.
                  </p>
                </div>

                <div className="tiles-col">
                  <div className="tile-over-div">
                    {/* Forecast Performance card */}
                    <Tile className="card progress-bar-card">
                      <div className="card-header">
                        <h4 className="card-inner-label">Forecast Performance</h4>
                      </div>

                      {chartDataPoints?.length > 0 && (() => {
                        const PERF_ORDER = ["Stable", "Cautious", "Critical"];
                        const sortedDataPoints = [...chartDataPoints].sort(
                          (a, b) => PERF_ORDER.indexOf(a.label) - PERF_ORDER.indexOf(b.label),
                        );
                        const total = sortedDataPoints.reduce((sum, p) => sum + p.value, 0);
                        const perfMeterData = sortedDataPoints.map((p) => ({
                          group: p.label,
                          value: p.value,
                        }));
                        const perfMeterOptions = {
                          height: "35px",
                          theme: theme.theme,
                          toolbar: { enabled: false },
                          legend: { enabled: false },
                          meter: {
                            proportional: { total, unit: "" },
                          },
                          color: {
                            scale: chartAlertColors,
                          },
                        };
                        return (
                          <>
                            <div className="count-div">
                              <div className="count">
                                {formatNumber(total)}
                              </div>
                              <div className="count-text count-text--attention">Requires your attention</div>
                            </div>
                            <div className="progress-bar-div">
                              <MeterChart
                                data={perfMeterData}
                                options={perfMeterOptions}
                              />
                            </div>
                            {(() => {
                              const DISPLAY_LABEL: Record<string, string> = {
                                Stable:   "Healthy",
                                Cautious: "Strained",
                                Critical: "Critical",
                              };
                              const ORDER = ["Stable", "Cautious", "Critical"];
                              const sorted = [...chartDataPoints].sort(
                                (a, b) => ORDER.indexOf(a.label) - ORDER.indexOf(b.label),
                              );
                              return sorted.map((p, i) => (
                                <React.Fragment key={p.label}>
                                  <div className="progress-value">
                                    <div className="text-div">
                                      <div
                                        className="color-swatch"
                                        style={{
                                          backgroundColor:
                                            chartAlertColors[p.label as keyof typeof chartAlertColors],
                                        }}
                                      ></div>
                                      <div className="label">{DISPLAY_LABEL[p.label] ?? p.label}</div>
                                    </div>
                                    <div className="value-div">
                                      <div className="actual-value">
                                        {formatNumber(p.value)}
                                      </div>
                                    </div>
                                  </div>
                                  {i < sorted.length - 1 && <hr />}
                                </React.Fragment>
                              ));
                            })()}
                          </>
                        );
                      })()}
                    </Tile>

                    {/* Forecast to Review card — rightmost */}
                    <Tile className="card progress-bar-card">
                      <div className="card-header">
                        <h4 className="card-inner-label">Forecast to Review</h4>
                        <div className="live">
                          <div className="circle"></div>
                          Live
                        </div>
                      </div>

                      {forecastSummary?.total_forecast && (
                        <div className="count-div">
                          <div className="count">
                            {formatNumber(forecastSummary?.total_forecast)}
                          </div>
                          <div className="count-text count-text--attention">Pending review</div>
                        </div>
                      )}

                      <div className="progress-bar-div">
                        {meterChartData?.options?.meter && (
                          <MeterChart
                            data={meterChartData?.data}
                            options={meterChartData?.options}
                          />
                        )}
                      </div>

                      <div className="progress-value">
                        <div className="text-div">
                          <div
                            className="color-swatch not-started"
                            style={{
                              backgroundColor: isDark
                                ? "rgb(138, 63, 252)"
                                : "#9f1853",
                            }}
                          ></div>
                          <div className="label">To review</div>
                        </div>
                        <div className="value-div">
                          <div className="actual-value">
                            {formatNumber(forecastSummary?.to_review)}
                          </div>
                          <div className="per-value">
                            ({getPercentage(Number(forecastSummary?.to_review))}
                            )
                          </div>
                        </div>
                      </div>
                      <hr></hr>

                      <div className="progress-value">
                        <div className="text-div">
                          <div
                            className="color-swatch inprogress"
                            style={{
                              backgroundColor: isDark ? "#ff7eb6" : "#fa4d56",
                            }}
                          ></div>
                          <div className="label">Review in Progress</div>
                        </div>
                        <div className="value-div">
                          <div className="actual-value">
                            {formatNumber(forecastSummary?.review_in_progress)}
                          </div>
                          <div className="per-value">
                            (
                            {getPercentage(
                              Number(forecastSummary?.review_in_progress),
                            )}
                            )
                          </div>
                        </div>
                      </div>
                      <hr></hr>

                      <div className="progress-value">
                        <div className="text-div">
                          <div
                            className="color-swatch approved"
                            style={{
                              backgroundColor: isDark ? "#fff1f1" : "#570408",
                            }}
                          ></div>
                          <div className="label">Approved</div>
                        </div>
                        <div className="value-div">
                          <div className="actual-value">
                            {formatNumber(forecastSummary?.forecast_approved)}
                          </div>
                          <div className="per-value">
                            (
                            {getPercentage(
                              Number(forecastSummary?.forecast_approved),
                            )}
                            )
                          </div>
                        </div>
                      </div>
                    </Tile>
                  </div>
                </div>
              </div>
            </PageHeaderContent>
            <PageHeaderTabBar>
              <TabList>
                <Tab>Forecast to Review</Tab>
                <Tab>Actions to Perform</Tab>
              </TabList>
            </PageHeaderTabBar>
          </PageHeader>
          <TabPanels>
            <TabPanel>
              <div className="tabs-outer-div">
                <ForecastCardView />
              </div>
            </TabPanel>

            <TabPanel>
              <div className="tabs-outer-div">
                <div className="action-to-perform">
                  <Grid fullWidth>
                    <Column lg={4} md={8} sm={4}>
                      <EmptyState
                        illustration={isDark ? emptyStateDark : emptyStateLight}
                        illustrationDescription="Test alt text"
                        subtitle={<>Coming soon..</>}
                        title="Actions to Perform"
                      />
                    </Column>
                  </Grid>
                </div>
              </div>
            </TabPanel>
          </TabPanels>
        </Tabs>
      </div>
    </div>
  );
};

export default ForecastInsights;
