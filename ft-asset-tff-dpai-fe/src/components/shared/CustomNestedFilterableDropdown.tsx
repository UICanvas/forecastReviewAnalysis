import React, { useMemo } from "react";
import { Button } from "@carbon/react";
import NestedFilterableDropdown from "./NestedFilterableDropdown";
import "./NestedFilterableDropdown/_styles.scss";
import "./CustomNestedFilterableDropdown.scss";

interface TreeNode {
  id: number;
  name: string;
  children: TreeNode[];
}

interface DimensionData {
  dim_name: string;
  dim_id: number;
  tree: TreeNode[];
}

interface DropdownItem {
  id: string;
  label: string;
  parentId?: string;
  category: string;
}

interface DropdownChangeEvent {
  selectedItems: DropdownItem[];
}

interface SelectedDimensionsType {
  dim_id: number | null;
  dim_level_id: number;
}

interface DimensionTreeProps {
  dimensions: DimensionData[];
  applyFilter: () => void;
  defaultDimensions: SelectedDimensionsType[];
  selectedDimensions: SelectedDimensionsType[];
  onSelectionChange: (selectedDimensions: SelectedDimensionsType[]) => void;
  size?: "sm" | "md" | "lg";
}

// Flatten hierarchy function to convert nested tree to flat array with parentId
const flattenHierarchy = (
  items: TreeNode[],
  initialParentId?: string,
): DropdownItem[] => {
  const result: DropdownItem[] = [];

  const flatten = (
    items: TreeNode[],
    parentId?: string,
    category: string = "",
  ) => {
    items.forEach((item) => {
      result.push({
        id: item.id.toString(),
        label: item.name,
        parentId: parentId,
        category: category,
      });

      if (item.children && item.children.length > 0) {
        flatten(item.children, item.id.toString(), category);
      }
    });
  };

  flatten(items, initialParentId);
  return result;
};

const CustomNestedFilterableDropdown: React.FC<DimensionTreeProps> = ({
  dimensions,
  defaultDimensions,
  selectedDimensions,
  onSelectionChange,
  applyFilter,
  size = "sm",
}) => {
  // Create flattened items for each dimension (must be defined first)
  const dimensionFilters = dimensions.map((dimension) => ({
    id: dimension.dim_id.toString(),
    name: dimension.dim_name,
    items: flattenHierarchy(dimension.tree),
  }));

  // Calculate default selections using useMemo
  const defaultSelections = useMemo(() => {
    const sourceDimensions =
      selectedDimensions.length > 0 ? selectedDimensions : defaultDimensions;

    if (!sourceDimensions || sourceDimensions.length === 0) {
      return {};
    }

    const defaults: { [key: string]: DropdownItem[] } = {};

    sourceDimensions.forEach((selection: SelectedDimensionsType) => {
      const dimIdStr = selection?.dim_id?.toString();

      if (!dimIdStr) return;

      const filter = dimensionFilters.find((f) => f.id === dimIdStr);

      if (filter) {
        const matchedItem = filter.items.find(
          (item) => parseInt(item.id) === selection.dim_level_id,
        );

        if (matchedItem) {
          defaults[dimIdStr] = [matchedItem];
        }
      }
    });

    return defaults;
  }, [defaultDimensions, selectedDimensions, dimensionFilters]);

  const componentKey = useMemo(() => {
    return Object.entries(defaultSelections)
      .map(([dimId, items]) => `${dimId}-${items[0]?.id || "empty"}`)
      .join("_");
  }, [defaultSelections]);

  // Handle slection change event
  const handleFilterChange =
    (dimensionId: string) => (changes: DropdownChangeEvent) => {
      // Update state with new selection
      const updatedFilters = {
        ...defaultSelections,
        [dimensionId]: changes.selectedItems || [],
      };

      // Format selected filters directly to the required format
      const formattedData = Object.entries(updatedFilters)
        .filter(([, items]) => items && items.length > 0)
        .map(([dimId, items]) => ({
          dim_id: parseInt(dimId),
          dim_level_id: parseInt(items[0].id),
        }));

      // Call onSelectionChange immediately when filter changes (including when cleared)
      if (onSelectionChange) {
        onSelectionChange(formattedData);
      }
    };

  //Handle apply filter
  const handleApplyFilter = () => {
    applyFilter();
  };

  return (
    <div className="custom-nested-filterable-container">
      {dimensionFilters.map((filter) => (
        <div className="nested-filterable-wrapper" key={filter.id}>
          <NestedFilterableDropdown
            key={`${filter.id}-${componentKey}`}
            id={`filter-${filter.id}`}
            titleText={filter.name}
            helperText={`Select ${filter.name.toLowerCase()}`}
            items={filter.items}
            itemToString={(item: DropdownItem | null) => item?.label || ""}
            onChange={handleFilterChange(filter.id)}
            placeholder={`Search ${filter.name.toLowerCase()}...`}
            mode="single"
            autoSelectChildren={false}
            initialSelectedItems={defaultSelections[filter.id] || []}
            size={size}
          />
        </div>
      ))}
    </div>
  );
};

export default CustomNestedFilterableDropdown;

// Made with Bob
