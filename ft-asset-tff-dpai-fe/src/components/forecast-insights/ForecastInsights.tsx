import {
  DonutChart,
  MeterChart,
  type DonutChartOptions,
} from "@carbon/charts-react";
import "./ForecastInsights.scss";
import emptyStateDark from "../../assets/images/empty_state_illustrations/dark-theme.png";
import emptyStateLight from "../../assets/images/empty_state_illustrations/light-theme.png";
import "@carbon/charts-react/styles.css";
import "@carbon/charts/styles.css";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChartBubble,
  CircleFill,
  DiamondFill,
  Information,
  TriangleSolid,
} from "@carbon/icons-react";
import {
  BreadcrumbItem,
  Button,
  ClickableTile,
  Column,
  Grid,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  ThemeContext,
  Tile,
  Tooltip,
} from "@carbon/react";
import { useDispatch, useSelector } from "react-redux";
import type { Reliability, StateType } from "../../types/globalTypes";
import React, { useContext, useEffect, useMemo, useState } from "react";
import { forecastInsightsActions } from "../../features/forecastInsightsSlice";
import { useNavigate } from "react-router-dom";
import { formatNumber } from "../../Utilities/formatNumbers";
import { buildMeterChartConfig } from "../../Utilities/meterChartUtils";
import { PageHeader } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeader";
import { PageHeaderBreadcrumbBar } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderBreadcrumbBar";
import { PageHeaderBreadcrumbOverflow } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderBreadcrumbOverflow";
import { PageHeaderContent } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderContent";
import { PageHeaderContentPageActions } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderContentPageActions";
import { PageHeaderContentText } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderContentText";
import { PageHeaderTabBar } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderTabBar";
import { PageHeaderTitleBreadcrumb } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderTitleBreadcrumb";
import { EmptyState } from "@carbon/ibm-products";

const STATUS_ICON_MAP: Record<string, React.ReactElement | null> = {
  critical: <TriangleSolid />,
  cautious: <DiamondFill />,
  stable: <CircleFill />,
};

const ForecastInsights = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((state: StateType) => state.main.user);
  const forecastSummary = useSelector(
    (state: StateType) => state.forecastInsights.summary,
  );
  const reliablities = useSelector(
    (state: StateType) => state.forecastInsights.reliablities,
  );
  const planPerformances = useSelector(
    (state: StateType) => state.forecastInsights.planPerformances,
  );
  const chartDataPoints = useSelector(
    (state: StateType) => state.forecastInsights.chartDataPoints,
  );
  const theme = useContext(ThemeContext);
  const isDark = theme.theme === "g100";

  // Use Carbon support color tokens — theme-aware, matches chart-color-04/03/01 in design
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

  const [chartData, setChartData] = useState<any[]>([]);
  const chartOptions: DonutChartOptions = useMemo(
    () => ({
      theme: theme.theme,
      resizable: true,
      toolbar: {
        enabled: false,
      },
      legend: {
        position: "bottom",
        truncation: {
          type: "none",
        },
        alignment: "center",
      },
      color: {
        scale: {
          Stable: isDark ? "#24A148" : "#198038",
          Cautious: isDark ? "#F1C21B" : "#F1C21B",
          Critical: isDark ? "#FA4D56" : "#DA1E28",
        },
      },
      donut: {
        center: {
          label: undefined,
          number: undefined,
        },
        alignment: "center",
      },
    }),
    [theme.theme, isDark],
  );
  const [meterChartData, setMeterChartData] = useState<any>(null);

  useEffect(() => {
    let payload = {
      user_id: user?.uid || null,
    };
    dispatch(forecastInsightsActions.getForecastSummary(payload));

    dispatch(forecastInsightsActions.getForecastReliability());
    dispatch(forecastInsightsActions.getPlanPerformance());
    dispatch(forecastInsightsActions.getChartDataPoints());
    dispatch(forecastInsightsActions.clearSelectedForecast());
  }, []);

  useEffect(() => {
    const points = chartDataPoints?.map((item) => ({
      group: item.label,
      value: item.value,
    }));
    setChartData(points);
  }, [chartDataPoints]);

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

  const navigateToOverview = (option: Reliability, label: string) => {
    dispatch(
      forecastInsightsActions.setSelectedOverviewOption({
        option: option,
        label: label,
      }),
    );
    navigate("/forecastoverview");
  };

  // Format currency
  const formatCurrency = (value: any) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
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
                          <div className="count-text">Forecasts in scope</div>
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
                          <div className="label">Not started</div>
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
                    <Tile className="card business-opportunities-card">
                      <div className="business-opp-body">
                        {/* <div className="business-opp-icon">
                            <ChartBubble size={64} />
                          </div>
                          <p className="coming-soon">Coming soon...</p> */}
                        <EmptyState
                          illustration={
                            isDark ? emptyStateDark : emptyStateLight
                          }
                          illustrationDescription="Test alt text"
                          subtitle={<>Coming soon..</>}
                          title="Business Opportunities"
                        />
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
              {/* Chart & Forecast Reliability */}
              <div className="tabs-outer-div">
                <div className="forecast-to-review">
                  <div className="forecast-to-review-row">
                    <div className="chart-column">
                      {chartData?.length > 0 && (
                        <div className="chart-div">
                          <DonutChart data={chartData} options={chartOptions} />

                          <div className="donut-center-text ">
                            <span>Overall Health</span>
                            <span>Status</span>
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="cards-column">
                      <div className="summary-cards">
                        <div className="forecast-reliability">
                          <h4 className="cards-outer-label">
                            Forecast Reliability
                            <Tooltip
                              align="right"
                              label="Assess forecast confidence, data quality, and prediction stability"
                            >
                              <Information />
                            </Tooltip>
                          </h4>
                          <div className="card-outer-div">
                            {reliablities?.length > 0 &&
                              reliablities?.map((obj) => {
                                const statusKey = obj.status.toLocaleLowerCase();
                                return (
                                <ClickableTile
                                  title=""
                                  className="card"
                                  key={obj.id}
                                  renderIcon={ArrowRight}
                                  onClick={() =>
                                    navigateToOverview(
                                      obj,
                                      "Forecast Reliability",
                                    )
                                  }
                                >
                                  <div className="card-header">
                                    <div className="label-text">
                                      <div
                                        className={"circle " + statusKey}
                                      >
                                        {STATUS_ICON_MAP[statusKey] ?? null}
                                      </div>
                                      {obj.status}
                                    </div>
                                  </div>
                                  <div className="card-label">{obj.label}</div>
                                  <div className="card-count">
                                    {formatNumber(obj.count)}
                                  </div>
                                  <div className="card-footer">
                                    <div
                                      className={`arrow-value ${obj.percentage_change?.startsWith("+") ? "success-text" : "error-text"}`}
                                    >
                                      {obj.percentage_change?.startsWith(
                                        "+",
                                      ) ? (
                                        <ArrowUp />
                                      ) : (
                                        <ArrowDown />
                                      )}
                                      {obj.percentage_change}
                                    </div>
                                    <span>vs. last forecast</span>
                                  </div>
                                </ClickableTile>
                                );
                              })}
                          </div>
                        </div>

                        <div className="plan-to-perform">
                          <h4 className="cards-outer-label">
                            Forecast Alignment to Plan
                            <Tooltip label="Monitor forecast performance against targets, plans, and expected trends.">
                              <Information />
                            </Tooltip>
                          </h4>
                          <div className="card-outer-div">
                            {planPerformances?.length > 0 &&
                              planPerformances?.map((obj) => {
                                const statusKey = obj.status.toLocaleLowerCase();
                                return (
                                <ClickableTile
                                  key={obj.id}
                                  title=""
                                  className="card"
                                  renderIcon={ArrowRight}
                                  onClick={() =>
                                    navigateToOverview(
                                      obj,
                                      "Forecast Alignment to Plan",
                                    )
                                  }
                                >
                                  <div className="card-header">
                                    <div className="label-text">
                                      <div
                                        className={"circle " + statusKey}
                                      >
                                        {STATUS_ICON_MAP[statusKey] ?? null}
                                      </div>
                                      {obj.status}
                                    </div>
                                  </div>
                                  <div className="card-label">{obj.label}</div>
                                  <div className="card-count">
                                    {formatNumber(obj.count)}
                                  </div>
                                  <div className="card-footer">
                                    <div
                                      className={`arrow-value ${obj.percentage_change?.startsWith("+") ? "success-text" : "error-text"}`}
                                    >
                                      {obj.percentage_change?.startsWith(
                                        "+",
                                      ) ? (
                                        <ArrowUp />
                                      ) : (
                                        <ArrowDown />
                                      )}
                                      {obj.percentage_change}
                                    </div>
                                    <span>vs. last forecast</span>
                                  </div>
                                </ClickableTile>
                                );
                              })}
                          </div>
                        </div>

                        <div className="fin-signals">
                          <h4 className="cards-outer-label">
                            Business Logic & Financial Signals
                            <Tooltip label="Identify counterintuitive patterns, financial anomalies, and business-rule exceptions.">
                              <Information />
                            </Tooltip>
                          </h4>
                          <div className="card-outer-div">
                            <Tile className="card">
                              <EmptyState
                                illustration={
                                  isDark ? emptyStateDark : emptyStateLight
                                }
                                illustrationDescription="Test alt text"
                                subtitle={<>Coming soon..</>}
                                title="No KPI's to show"
                              />
                            </Tile>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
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
