import {
  BreadcrumbItem,
  Button,
  Column,
  ContentSwitcher,
  Dropdown,
  Grid,
  OverflowMenu,
  OverflowMenuItem,
  SkeletonPlaceholder,
  SkeletonText,
  Switch,
  ThemeContext,
  Tile,
} from "@carbon/react";
import "./ForecastOverview.scss";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeader";
import { PageHeaderBreadcrumbBar } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderBreadcrumbBar";
import { PageHeaderBreadcrumbOverflow } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderBreadcrumbOverflow";
import { PageHeaderContent } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderContent";
import { PageHeaderTitleBreadcrumb } from "@carbon/ibm-products/es/components/PageHeader/next/PageHeaderTitleBreadcrumb";
import type {
  Dimension,
  ForecastOverviewType,
  FrequencyType,
  Level,
  StateType,
} from "../../types/globalTypes";
import { useContext, useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { forecastInsightsActions } from "../../features/forecastInsightsSlice";
import OverviewTable from "./overview-table/OverviewTable";
import { MeterChart } from "@carbon/charts-react";
import { formatNumber } from "../../Utilities/formatNumbers";
import { buildMeterChartConfig } from "../../Utilities/meterChartUtils";

const COLOR_PALETTE = [
  "blue", // 0
  "green", // 1
  "purple", // 2
  "cyan", // 3
  "magenta", // 4
  "teal", // 5
  "red", // 6
  "orange", // 7
  "yellow", // 8
  "warm-gray", // 9
  "cool-gray", // 10
  "brown", // 11
  "gray", // 12
  "high-contrast", // 13
  "support-error", // 14
  "support-warning", // 15
];

const ForecastOverview = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const openChatSection = useSelector(
    (state: StateType) => state.ui.openChatSection,
  );
  const forecastInsightsSummary = useSelector(
    (state: StateType) => state.forecastInsights.summary,
  );
  const forecastOverview = useSelector(
    (state: StateType) =>
      state.forecastInsights.forecastOverview as ForecastOverviewType,
  );
  // Prefer the summary embedded in the overview API response (self-contained).
  // Fall back to the Insights-page summary only if the overview has not yet loaded.
  const forecastSummary = forecastOverview?.summary ?? forecastInsightsSummary;
  const [isTableLoading, setIsTableLoading] = useState(true);
  const overviewOption = useSelector(
    (state: StateType) => state.forecastInsights.selectedOverviewOption,
  );

  const selectedPageFrequency = useSelector(
    (state: StateType) => state.forecastInsights.selectedPageFrequency,
  );
  const frequencyOptions =
    useSelector(
      (state: StateType) => state.forecastInsights.dimensionLevels?.frequency,
    ) || [];
  const [frequency, setFrequency] = useState<number>(
    selectedPageFrequency || 1,
  );

  const dimensionLevels =
    useSelector(
      (state: StateType) => state.forecastInsights.dimensionLevels?.dimensions,
    ) || [];
  const dimensionLevelsLoading = useSelector(
    (state: StateType) => state.forecastInsights.dimensionLevelsLoading,
  );
  const selectedDimLevels = useSelector(
    (state: StateType) => state.forecastInsights.selectedDimLevels,
  );
  const [selectedFilters, setSelectedFilters] = useState<any>(
    selectedDimLevels || {},
  );

  const reviewType =
    overviewOption?.label == "Forecast Reliability"
      ? "Reliability"
      : overviewOption?.label;
  const reviewSubType = overviewOption?.option?.label;

  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 10,
    totalItems: 0,
  });

  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("confidence_score");
  const [sortOrder, setSortOrder] = useState("asc");
  const [meterChartData, setMeterChartData] = useState<any>(null);
  const theme = useContext(ThemeContext);
  const isDark = theme.theme === "g100";
  const [colorMap, setColorMap] = useState<Record<string, string>>({});
  useEffect(() => {
    loadDimLevels();
    dispatch(forecastInsightsActions.clearSelectedForecast());
  }, []);

  //Set default frequency option
  useEffect(() => {
    if (frequencyOptions?.length > 0) {
      const frequency = frequencyOptions?.filter((obj: FrequencyType) => {
        if (obj.name?.toLowerCase() == "month") {
          return obj.id;
        }
      });

      setFrequency(
        selectedPageFrequency ?? frequency[0]?.id ?? frequencyOptions[0]?.id,
      );
    }
  }, [frequencyOptions]);

  useEffect(() => {
    if (forecastOverview) {
      setPagination((prev) => ({
        ...prev,
        totalItems: forecastOverview.total_count,
      }));
      setIsTableLoading(false);
    }
  }, [forecastOverview]);

  useEffect(() => {
    if (forecastSummary) {
      setMeterChartData(
        buildMeterChartConfig(forecastSummary, theme.theme ?? "white"),
      );
    }
  }, [forecastSummary, theme?.theme]);

  useEffect(() => {
    if (dimensionLevels?.length > 0) {
      prepareDimColors();

      // If filters already exist in Redux, use them
      if (selectedDimLevels && Object.keys(selectedDimLevels).length > 0) {
        setSelectedFilters(selectedDimLevels);
        return;
      }

      // Select default option - Store as array
      const defaultFilters: any = {};
      dimensionLevels.forEach((dim: Dimension) => {
        const defaultLevel = dim.levels?.find(
          (level) => level.level_code === 1,
        );
        if (defaultLevel) {
          defaultFilters[String(dim.dim_id)] = [defaultLevel.level_name_id];
        }
      });

      setSelectedFilters(defaultFilters);
    }
  }, [dimensionLevels]);

  useEffect(() => {
    if (frequency && Object.keys(selectedFilters)?.length > 0) {
      applyFilter();
    }
  }, [frequency]);

  const loadDimLevels = (): void => {
    const payload = {
      review_type: reviewType,
      review_subtype: reviewSubType,
    };
    dispatch(forecastInsightsActions.getDimensionLevels(payload));
  };

  const prepareDimColors = () => {
    const colors: { [key: string]: string } = {};

    dimensionLevels.forEach((dim, index) => {
      colors[dim.dim_name] = COLOR_PALETTE[index % COLOR_PALETTE.length];
    });

    setColorMap(colors);
  };

  //Prepare dimension filter - Store as array
  const handleFilterChange = (dimId: string, selectedItem: any) => {
    const newFilters = { ...selectedFilters };

    if (!selectedItem) {
      delete newFilters[dimId];
    } else {
      newFilters[dimId] = [selectedItem.level_name_id];
    }

    setSelectedFilters(newFilters);
    dispatch(forecastInsightsActions.setSelectedFilters(newFilters));
  };

  //Handles frequency change
  const handleFrequencyChange = (e: any) => {
    const frequency_id = frequencyOptions[e.index].id;
    setFrequency(frequency_id);

    dispatch(forecastInsightsActions.setSelectedPageFrequency(frequency_id));
  };

  // When converting back for MultiSelect display
  const getSelectedItem = (dimId: string, levels: Level[]) => {
    const storedValue = selectedFilters[dimId];

    // Handle both old string format and new array format
    if (!storedValue) return null;

    // If it's an array, get first element
    const storedId = Array.isArray(storedValue) ? storedValue[0] : storedValue;

    return levels?.find(
      (level: Level) => String(level.level_name_id) === String(storedId),
    );
  };

  //Apply filter
  const applyFilter = (
    overrideSearch?: string,
    overrideSortBy?: string,
    overrideSortOrder?: string,
  ) => {
    setPagination((prev) => ({ ...prev, page: 1 }));
    setIsTableLoading(true);

    const resolvedSearch =
      overrideSearch !== undefined ? overrideSearch : search;
    const resolvedSortBy =
      overrideSortBy !== undefined ? overrideSortBy : sortBy;
    const resolvedSortOrder =
      overrideSortOrder !== undefined ? overrideSortOrder : sortOrder;

    const payload: any = {
      dimension_filters: selectedFilters,
      frequency_id: frequency,
      page: 1,
      page_size: pagination.pageSize,
      review_subtype: reviewSubType,
      review_type: reviewType,
      ...(resolvedSearch && { search: resolvedSearch }),
      ...(resolvedSortBy && { sort_by: resolvedSortBy }),
      ...(resolvedSortOrder && { sort_order: resolvedSortOrder }),
    };
    dispatch(forecastInsightsActions.getForecastOverview(payload));
  };

  const getPercentage = (value: number) => {
    if (!value) return null;
    const per = (value * 100) / Number(forecastSummary?.total_forecast);
    return per.toFixed(2) + "%";
  };

  const handlePageChange = (page: number, pageSize: number) => {
    setPagination((prev) => ({ ...prev, page, pageSize }));

    if (dimensionLevelsLoading) {
      // Dimension levels are still loading — keep the table in a loading state
      // so the user sees feedback instead of a silent no-op.
      setIsTableLoading(true);
      return;
    }

    setIsTableLoading(true);
    const payload: any = {
      dimension_filters: selectedFilters,
      frequency_id: frequency,
      page,
      page_size: pageSize,
      review_subtype: reviewSubType,
      review_type: reviewType,
      ...(search && { search }),
      ...(sortBy && { sort_by: sortBy }),
      ...(sortOrder && { sort_order: sortOrder }),
    };
    dispatch(forecastInsightsActions.getForecastOverview(payload));
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    applyFilter(value, sortBy, sortOrder);
  };

  const handleSortChange = (column: string, direction: string) => {
    setSortBy(column);
    setSortOrder(direction);
    applyFilter(search, column, direction);
  };

  return (
    <div className="f-overview-component">
      <PageHeader>
        <PageHeaderBreadcrumbBar border>
          <PageHeaderBreadcrumbOverflow
            renderOverflowBreadcrumb={(hiddenItems) => (
              <BreadcrumbItem data-offset>
                <OverflowMenu
                  size="sm"
                  aria-label="More breadcrumbs"
                  menuOptionsClass={isDark ? "cds--g100" : "cds--g10"}
                  renderIcon={() => (
                    <span className="breadcrumb-overflow-trigger">...</span>
                  )}
                >
                  {hiddenItems.map((item, i) => (
                    <OverflowMenuItem
                      key={i}
                      itemText={item.textContent?.trim() ?? ""}
                      onClick={() =>
                        navigate(
                          item.querySelector("a")?.getAttribute("href") ??
                            "/forecastinsights",
                        )
                      }
                    />
                  ))}
                </OverflowMenu>
              </BreadcrumbItem>
            )}
          >
            <BreadcrumbItem href="/forecastinsights">Home</BreadcrumbItem>
            <BreadcrumbItem href="/forecastinsights">
              {overviewOption?.label}
            </BreadcrumbItem>
            <PageHeaderTitleBreadcrumb data-fixed>
              {overviewOption?.option?.label}
            </PageHeaderTitleBreadcrumb>
          </PageHeaderBreadcrumbOverflow>
        </PageHeaderBreadcrumbBar>
        <PageHeaderContent title={"undefined"}>
          <Grid fullWidth className="page-header-content-grid">
            <Column lg={10} md={8} sm={4} className="starter-text">
              <p className="page-title">{overviewOption?.option?.label}</p>
              <p className="desc">
                Comprehensive overview and analysis of{" "}
                {overviewOption?.option?.label} metrics and performance
                indicators.
              </p>
            </Column>

            <Column lg={6} md={8} sm={4} className="page-title-grid">
              <Tile className="card progress-bar-card">
                <div className="card-header">
                  <h4 className="card-inner-label">
                    Forecast to Review Status
                  </h4>
                </div>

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
                    <div className="label">Not Started</div>
                  </div>
                  <div className="value-div">
                    <div className="actual-value">
                      {formatNumber(forecastSummary?.to_review)}
                    </div>
                    <div className="per-value">
                      ({getPercentage(Number(forecastSummary?.to_review))})
                    </div>
                  </div>
                </div>
                <hr />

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
                <hr />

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
            </Column>
          </Grid>
        </PageHeaderContent>
      </PageHeader>

      {/* Filters */}
      <Grid fullWidth className="filters">
        <Column lg={11} md={8} sm={4}></Column>

        {/* Frequency skeleton / actual */}
        {dimensionLevelsLoading ? (
          <Column
            lg={
              openChatSection ? { span: 11, start: 11 } : { span: 5, start: 12 }
            }
            md={8}
            sm={4}
            className="right-filters-outer"
          >
            <SkeletonText width="120px" />
            <SkeletonPlaceholder className="overview-frequency-skeleton" />
          </Column>
        ) : (
          frequencyOptions?.length > 0 && (
            <Column
              lg={
                openChatSection
                  ? { span: 11, start: 11 }
                  : { span: 5, start: 12 }
              }
              md={8}
              sm={4}
              className="right-filters-outer"
            >
              <label className="cds--label" id="forecast-frequency-label">
                Forecast Frequency
              </label>

              <ContentSwitcher
                aria-label="Forecast Frequency"
                size="sm"
                selectionMode="manual"
                selectedIndex={frequencyOptions?.findIndex(
                  (obj) => obj.id === frequency,
                )}
                onChange={(e: any) => handleFrequencyChange(e)}
              >
                {frequencyOptions?.map((obj: FrequencyType) => (
                  <Switch key={obj.id} name={obj.name} text={obj.name} />
                ))}
              </ContentSwitcher>
            </Column>
          )
        )}

        {/* Dimension dropdowns skeleton / actual */}
        {dimensionLevelsLoading ? (
          <Column lg={16} md={8} sm={4} className="filters-outer">
            {[1, 2, 3].map((i) => (
              <div key={i} className="overview-filters-skeleton-dropdown">
                <SkeletonText width="100px" />
                <SkeletonPlaceholder className="overview-dropdown-skeleton" />
              </div>
            ))}
          </Column>
        ) : (
          dimensionLevels?.length > 0 && (
            <Column lg={16} md={8} sm={4} className="filters-outer">
              {dimensionLevels?.map((obj: Dimension, index) => (
                <Dropdown
                  size="sm"
                  key={obj.dim_id}
                  id={`dropdown-${obj.dim_name}-${index}`}
                  titleText={obj.dim_name}
                  label={`Select ${obj.dim_name}`}
                  items={obj.levels}
                  itemToString={(item: Level) => item?.level_name || ""}
                  selectedItem={getSelectedItem(String(obj.dim_id), obj.levels)}
                  onChange={({ selectedItem }) =>
                    handleFilterChange(String(obj.dim_id), selectedItem)
                  }
                />
              ))}
              <div className="apply-filter-btn-wrapper">
                <Button kind="primary" size="sm" onClick={() => applyFilter()}>
                  Apply Filter
                </Button>
              </div>
            </Column>
          )
        )}
      </Grid>

      {/* Overview Table*/}
      <Grid fullWidth className="overview-table-grid">
        <Column lg={16} md={8} sm={4}>
          <OverviewTable
            forecastOverview={forecastOverview}
            isLoading={isTableLoading}
            pagination={pagination}
            handlePageChange={handlePageChange}
            colorMap={colorMap}
            search={search}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSearchChange={handleSearchChange}
            onSortChange={handleSortChange}
          />
        </Column>
      </Grid>
    </div>
  );
};

export default ForecastOverview;
