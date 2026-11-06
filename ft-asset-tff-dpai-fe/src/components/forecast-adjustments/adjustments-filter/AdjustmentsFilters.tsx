import { Dropdown, SkeletonPlaceholder, SkeletonText } from "@carbon/react";
import type { AvailableMetric, Frequency } from "../../../types/globalTypes";
import "./AdjustmentsFilters.scss";
import CustomNestedFilterableDropdown from "../../shared/CustomNestedFilterableDropdown";

interface SelectedDimensionsType {
  dim_id: number | null;
  dim_level_id: number;
}

interface AdjustmentsFiltersProps {
  metrics: AvailableMetric[];
  selectedMetric: AvailableMetric | null;
  handleMetricChange: (selectedItem: AvailableMetric) => void;
  frequencyOptions: Frequency[];
  frequency: number | null | undefined;
  setFrequency: (value: number) => void;
  dimension_hierarchy: any[];
  handleTreeSelection: (selectedDimensions: any) => void;
  applyFilter: () => void;
  selectedDimensions: SelectedDimensionsType[];
  defaultDimensions: SelectedDimensionsType[];
  filtersLoading?: boolean;
}

const AdjustmentsFilters = ({
  metrics,
  selectedMetric,
  handleMetricChange,
  frequencyOptions,
  frequency,
  setFrequency,
  dimension_hierarchy,
  handleTreeSelection,
  applyFilter,
  selectedDimensions,
  defaultDimensions,
  filtersLoading = false,
}: AdjustmentsFiltersProps) => {
  if (filtersLoading) {
    return (
      <div className="adj-filters-component">
        <div className="adj-flyout-filter-row">
          <div className="adj-filters-skeleton-dropdown">
            <SkeletonText width="120px" />
            <SkeletonPlaceholder className="adj-dropdown-skeleton" />
          </div>
          <div className="adj-filters-skeleton-dropdown">
            <SkeletonText width="140px" />
            <SkeletonPlaceholder className="adj-dropdown-skeleton" />
          </div>
        </div>
        <hr className="adj-flyout-divider" />
        <p className="adj-flyout-dimensions-heading">Dimensions</p>
        <div className="adj-flyout-dimensions-row adj-filters-skeleton-dimensions">
          {[1, 2, 3].map((i) => (
            <div key={i} className="adj-filters-skeleton-dropdown">
              <SkeletonText width="100px" />
              <SkeletonPlaceholder className="adj-dropdown-skeleton" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const selectedFrequencyItem =
    frequencyOptions.find((f) => f.frequency_id === frequency) ?? null;

  return (
    <div className="adj-filters-component">
      {/* Row 1: Forecasted Metric + Forecast Frequency side-by-side */}
      <div className="adj-flyout-filter-row">
        <Dropdown
          size="md"
          id="adj-flyout-metric-dropdown"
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
            id="adj-flyout-frequency-dropdown"
            titleText="Forecast Frequency"
            label="Select Frequency"
            items={frequencyOptions}
            selectedItem={selectedFrequencyItem}
            itemToString={(item: Frequency) =>
              item?.frequency_name ? item.frequency_name : ""
            }
            onChange={({ selectedItem }) => {
              if (selectedItem)
                setFrequency((selectedItem as Frequency).frequency_id);
            }}
          />
        )}
      </div>

      {/* Divider + Dimensions section */}
      {dimension_hierarchy?.length > 0 && (
        <>
          <hr className="adj-flyout-divider" />
          <p className="adj-flyout-dimensions-heading">Dimensions</p>
          <div className="adj-flyout-dimensions-row">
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
};

export default AdjustmentsFilters;
