import { useState } from "react";
import {
  Button,
  DataTableSkeleton,
  Link,
  Table,
  TableHead,
  TableRow,
  TableHeader,
  TableBody,
  TableCell,
  TableContainer,
  TableToolbar,
  TableToolbarContent,
  TextInput,
  Tooltip,
  DefinitionTooltip,
} from "@carbon/react";
import { Information, Search } from "@carbon/icons-react";
import "./OverviewTable.scss";
import type { ForecastOverviewType } from "../../../types/globalTypes";
import ServerPagination from "./ServerPagination";
import DimensionGrains from "../dimension-grains/DimensionGrains";
import { useDispatch } from "react-redux";
import { forecastInsightsActions } from "../../../features/forecastInsightsSlice";
import { formatNumber } from "../../../Utilities/formatNumbers";

interface PropsType {
  forecastOverview: ForecastOverviewType;
  isLoading: boolean;
  pagination: { page: number; pageSize: number; totalItems: number };
  handlePageChange: (page: number, pageSize: number) => void;
  colorMap: {};
  search: string;
  sortBy: string;
  sortOrder: string;
  onSearchChange: (value: string) => void;
  onSortChange: (column: string, direction: string) => void;
}

const OverviewTable = ({
  forecastOverview,
  isLoading,
  pagination,
  handlePageChange,
  colorMap,
  search,
  sortBy,
  sortOrder,
  onSearchChange,
  onSortChange,
}: PropsType) => {
  const dispatch = useDispatch();

  // Local input value — only commits to BE on Enter or Search button click
  const [localSearch, setLocalSearch] = useState(search);

  const triggerSearch = () => {
    onSearchChange(localSearch);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") triggerSearch();
  };

  // Transform data for display
  const rows =
    forecastOverview?.forecasts?.map((item) => ({
      id: item.forecast_id,
      metric: item.metric,
      horizon: item.horizon,
      dimensionGrain: item.dimension_grain,
      overallHealthScore: item.overall_health_score,
      confidenceScore: item.confidence_score,
      forecastValue: item.forecast_value,
      forecastViewLink: item.forecast_view_link,
      metricUnit: item.metric_unit,
    })) ?? [];

  // Column definitions
  const columns = [
    { key: "metric", header: "Metric", sortable: true, numeric: false },
    { key: "horizon", header: "Horizon", sortable: true, numeric: false },
    {
      key: "dimension_grain",
      header: "Dimension Grain",
      sortable: false,
      numeric: false,
    },
    {
      key: "overall_health_score",
      header: "Overall Health Score",
      sortable: true,
      numeric: true,
    },
    {
      key: "confidence_score",
      header: "Confidence Score",
      sortable: true,
      numeric: true,
    },
    {
      key: "forecast_value",
      header: "Forecast Value",
      sortable: false,
      numeric: true,
    },
    {
      key: "metric_unit",
      header: "Forecast Unit",
      sortable: false,
      numeric: false,
    },
    {
      key: "forecast_view_link",
      header: "Forecast View",
      sortable: false,
      numeric: false,
    },
  ];

  // Handle column header sort click — toggle direction when same column, else default ASC
  const handleSort = (column: string) => {
    if (sortBy === column) {
      onSortChange(column, sortOrder === "asc" ? "desc" : "asc");
    } else {
      onSortChange(column, "asc");
    }
  };

  // Map sort state to Carbon's expected values
  const getSortDirection = (colKey: string): "ASC" | "DESC" | "NONE" => {
    if (sortBy !== colKey) return "NONE";
    return sortOrder === "desc" ? "DESC" : "ASC";
  };

  //Update forecast status
  const updateForecastStatus = (forecast: any) => {
    if (forecast?.id) {
      const payload = {
        forecast_id: forecast?.id,
      };
      dispatch(forecastInsightsActions.updateForecastStatus(payload));
      dispatch(forecastInsightsActions.setSelectedForecast(forecast));
    }
  };

  if (isLoading || !forecastOverview) {
    return (
      <div className="overview-table-component">
        <DataTableSkeleton
          columnCount={8}
          rowCount={pagination.pageSize}
          showHeader={false}
          showToolbar
        />
      </div>
    );
  }

  return (
    <div className="overview-table-component">
      <TableContainer>
        <TableToolbar>
          <TableToolbarContent>
            <div className="search-with-button">
              <TextInput
                id="overview-search"
                labelText=""
                hideLabel
                placeholder="Search metrics, horizon, or dimension values..."
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                onKeyDown={handleKeyDown}
              />
              <Button
                kind="primary"
                size="md"
                renderIcon={Search}
                iconDescription="Search"
                onClick={triggerSearch}
              >
                Search
              </Button>
            </div>
          </TableToolbarContent>
        </TableToolbar>

        <Table size="lg" useZebraStyles>
          <TableHead>
            <TableRow>
              {columns?.map((column) => (
                <TableHeader
                  key={column.key}
                  className={column.numeric ? "numeric-col-header" : ""}
                  onClick={() => column.sortable && handleSort(column.key)}
                  isSortable={column.sortable}
                  isSortHeader={sortBy === column.key}
                  sortDirection={getSortDirection(column.key)}
                >
                  {column.header === "Overall Health Score" ||
                  column.header === "Confidence Score" ? (
                    <div className="flex-header-cell numeric-header-content">
                      {column.header}
                      {/* <Tooltip label="Formula/definition for calculation"> */}

                      <DefinitionTooltip
                        align="bottom-left"
                        definition="Formula/definition for calculation"
                        openOnHover
                      >
                        <Information />
                      </DefinitionTooltip>
                      {/* </Tooltip> */}
                    </div>
                  ) : (
                    column.header
                  )}
                </TableHeader>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length > 0 ? (
              rows.map((row, i) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <strong>{row.metric}</strong>
                  </TableCell>
                  <TableCell>{row.horizon}</TableCell>
                  <TableCell style={{ maxWidth: "300px" }}>
                    <div style={{ fontSize: "0.875rem" }}>
                      <DimensionGrains
                        colorMap={colorMap}
                        dimensionGrain={row.dimensionGrain}
                      />
                    </div>
                  </TableCell>
                  <TableCell className="numeric-col">
                    <span style={{ fontWeight: "bold" }}>
                      {Number(row.overallHealthScore)?.toFixed(2)}
                    </span>
                  </TableCell>
                  <TableCell className="numeric-col">
                    <span style={{ fontWeight: "bold" }}>
                      {Number(row.confidenceScore)?.toFixed(2)}
                    </span>
                  </TableCell>
                  <TableCell className="numeric-col">
                    <span style={{ fontWeight: 500 }}>
                      {row.forecastValue !== null &&
                      row.forecastValue !== undefined
                        ? formatNumber(row.forecastValue, { decimals: 2 })
                        : "N/A"}
                    </span>
                  </TableCell>
                  <TableCell>{row.metricUnit ?? ""}</TableCell>
                  <TableCell>
                    <Link
                      className="forecast-view-link"
                      onClick={() => updateForecastStatus(rows[i])}
                      href="#"
                    >
                      Link →
                    </Link>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow key={"no-data-found"}>
                <TableCell
                  colSpan={columns.length}
                  style={{ textAlign: "center", padding: "2rem" }}
                >
                  No forecasts found
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        <ServerPagination
          page={pagination.page}
          pageSize={pagination.pageSize}
          pageSizes={[5, 10, 25, 50]}
          totalItems={pagination.totalItems}
          onChange={handlePageChange}
        />
      </TableContainer>
    </div>
  );
};

export default OverviewTable;
