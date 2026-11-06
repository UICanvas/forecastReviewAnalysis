import { Dropdown, SkeletonPlaceholder, SkeletonText } from "@carbon/react";
import type {
  AvailableMetric,
  Frequency,
  StateType,
} from "../../../types/globalTypes";
import "./ReviewFilters.scss";
import { useEffect, useState } from "react";
import CustomNestedFilterableDropdown from "../../shared/CustomNestedFilterableDropdown";
import { useSelector } from "react-redux";
interface SelectedDimensionsType {
  dim_id: number | null;
  dim_level_id: number;
}

interface ReviewFiltersProps {
  metrics: AvailableMetric[];
  selectedMetric: AvailableMetric | null;
  handleMetricChange: (selectedItem: AvailableMetric) => void;
  metricsToCompare: AvailableMetric[] | [];
  setMetricsToCompare: any;
  frequencyOptions: Frequency[];
  frequency: number | null | undefined;
  setFrequency: (value: number) => void;
  dimension_hierarchy: any[];
  handleTreeSelection: (selectedDimensions: any) => void;
  applyFilter: () => void;
  isCompareTab: boolean;
  selectedDimensions: SelectedDimensionsType[];
  defaultDimensions: SelectedDimensionsType[];
  filtersLoading?: boolean;
  inFlyout?: boolean;
}

const ReviewFilters = ({
  metrics,
  selectedMetric,
  metricsToCompare,
  handleMetricChange,
  setMetricsToCompare,
  frequencyOptions,
  frequency,
  setFrequency,
  dimension_hierarchy,
  handleTreeSelection,
  applyFilter,
  isCompareTab,
  selectedDimensions,
  defaultDimensions,
  filtersLoading = false,
  inFlyout = false,
}: ReviewFiltersProps) => {
  const MAX_SELECTION = 5;
  const [isInvalid, setIsInvalid] = useState(false);
  const openChatSection = useSelector(
    (state: StateType) => state.ui.openChatSection,
  );

  useEffect(() => {
    if (selectedMetric?.metric_id) {
      setMetricsToCompare([]);
    }
  }, [selectedMetric]);

  if (filtersLoading) {
    return (
      <div
        className={`review-filters-component ${openChatSection ? "chat-opened" : null}`}
      >
        {/* Row 1 skeleton: frequency switcher */}
        <div className="frequency-row">
          <div className="frequency-group filters-skeleton-group">
            <SkeletonText width="120px" />
            <SkeletonPlaceholder className="frequency-skeleton" />
          </div>
        </div>

        {/* Row 2 skeleton: metric dropdown(s) */}
        <div className="metric-row">
          <div className="filters-skeleton-dropdown">
            <SkeletonText width="120px" />
            <SkeletonPlaceholder className="dropdown-skeleton" />
          </div>
          {isCompareTab && (
            <div className="filters-skeleton-dropdown">
              <SkeletonText width="140px" />
              <SkeletonPlaceholder className="dropdown-skeleton" />
            </div>
          )}
        </div>

        {/* Row 3 skeleton: dimension dropdowns */}
        <div className="dimensions-row filters-skeleton-dimensions">
          {[1, 2, 3].map((i) => (
            <div key={i} className="filters-skeleton-dropdown">
              <SkeletonText width="100px" />
              <SkeletonPlaceholder className="dropdown-skeleton" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Flyout layout — 2-col grid, frequency as Dropdown, Dimensions section heading
  if (inFlyout) {
    const selectedFrequencyItem =
      frequencyOptions.find((f) => f.frequency_id === frequency) ?? null;

    return (
      <div className="review-filters-component review-filters-flyout">
        {/* Row 1: Forecasted Metric + Forecast Frequency side-by-side */}
        <div className="flyout-filter-row">
          <Dropdown
            size="md"
            id="flyout-metric-dropdown"
            titleText="Forecasted Metric"
            label="Select Metric"
            items={metrics}
            selectedItem={selectedMetric}
            itemToString={(item: AvailableMetric) => item?.metric_name || ""}
            onChange={({ selectedItem }) =>
              handleMetricChange(selectedItem as AvailableMetric)
            }
          />
          {frequencyOptions?.length > 0 && (
            <Dropdown
              size="md"
              id="flyout-frequency-dropdown"
              titleText="Forecast Frequency"
              label="Select Frequency"
              items={frequencyOptions}
              selectedItem={selectedFrequencyItem}
              itemToString={(item: Frequency) =>
                item?.frequency_name ? item.frequency_name : ""
              }
              onChange={({ selectedItem }) => {
                console.log(selectedItem);
                if (selectedItem)
                  setFrequency((selectedItem as Frequency).frequency_id);
              }}
            />
          )}
        </div>

        {/* Divider + Dimensions section */}
        {dimension_hierarchy?.length > 0 && (
          <>
            <hr className="flyout-divider" />
            <p className="flyout-dimensions-heading">Dimensions</p>
            <div className="flyout-dimensions-row">
              <CustomNestedFilterableDropdown
                applyFilter={applyFilter}
                dimensions={dimension_hierarchy}
                onSelectionChange={handleTreeSelection}
                defaultDimensions={defaultDimensions}
                selectedDimensions={selectedDimensions}
                size="md"
              />
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      className={`review-filters-component ${openChatSection ? "chat-opened" : null}`}
    >
      {/* Row 1: Forecasted Metric */}
      <div className="metric-row">
        <Dropdown
          size="sm"
          id="metric-dropdown"
          titleText="Forecasted Metric"
          label="Select Metric"
          items={metrics}
          selectedItem={selectedMetric}
          itemToString={(item: AvailableMetric) => item?.metric_name || ""}
          onChange={({ selectedItem }) =>
            handleMetricChange(selectedItem as AvailableMetric)
          }
        />
      </div>

      {/* Row 2: Dimension dropdowns + Apply Filter */}
      {dimension_hierarchy?.length > 0 && (
        <div className="dimensions-row">
          <CustomNestedFilterableDropdown
            applyFilter={applyFilter}
            dimensions={dimension_hierarchy}
            onSelectionChange={handleTreeSelection}
            defaultDimensions={defaultDimensions}
            selectedDimensions={selectedDimensions}
          />
        </div>
      )}
    </div>
  );
};

export default ReviewFilters;
