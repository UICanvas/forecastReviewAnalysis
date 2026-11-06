import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  TreeView,
  TreeNode,
  Checkbox,
  Layer,
  Button,
  TextInput,
} from "@carbon/react";
import "./DimensionTree.scss";

interface TreeNodeItem {
  id: number;
  name: string;
  children: TreeNodeItem[];
  isExpanded?: boolean;
}

interface DimensionTreeItem {
  dim_id?: number;
  dim_name: string;
  tree: TreeNodeItem[];
}

interface DimensionTreeProps {
  dimensions: DimensionTreeItem[];
  onSelectionChange?: (selectedIds: any, checked: boolean) => void;
  initialSelected?: number[];
  applyFilter: any;
}

const DimensionTree: React.FC<DimensionTreeProps> = ({
  dimensions,
  onSelectionChange,
  initialSelected = [],
  applyFilter,
}) => {
  const [checkedLeafIds, setCheckedLeafIds] = useState<Set<number>>(
    new Set(initialSelected),
  );
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [checkedDimension, setCheckedDimension] = useState<any>([]);
  const [treeData, setTreeData] = useState<DimensionTreeItem[]>([]);
  const [searchTerm, setSearchTerm] = useState<Record<string, string>>({});

  // Effect to handle clicking outside to close
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpenDropdownId(null);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Prepare Tree Data
  useEffect(() => {
    if (dimensions && dimensions.length > 0) {
      const dataWithExpanded = addIsExpandedToData(dimensions);
      setTreeData(dataWithExpanded);
    }
  }, [dimensions]);

  // Set default dimensions
  useEffect(() => {
    if (treeData?.length) {
      if (initialSelected && initialSelected.length > 0) {
        // Convert parent IDs to leaf IDs
        const leafIds = convertToLeafIds(initialSelected);
        setCheckedLeafIds(new Set(leafIds));
      }
    }
  }, [treeData, initialSelected]);

  // Auto-expand nodes when searching
  useEffect(() => {
    const currentDimension = openDropdownId;
    const currentSearchTerm = currentDimension
      ? searchTerm[currentDimension]
      : "";

    if (currentSearchTerm && currentSearchTerm.trim() && treeData.length > 0) {
      const dimensionIndex = treeData.findIndex(
        (d) => d.dim_name === currentDimension,
      );
      if (dimensionIndex !== -1) {
        setTreeData((prevData) => {
          const newData = [...prevData];
          const expandMatchingNodes = (
            nodes: TreeNodeItem[],
            searchString: string,
          ): boolean => {
            let hasMatch = false;
            for (const node of nodes) {
              const nodeMatches = node.name
                .toLowerCase()
                .includes(searchString.toLowerCase());
              const childMatches = node.children
                ? expandMatchingNodes(node.children, searchString)
                : false;

              if (nodeMatches || childMatches) {
                node.isExpanded = true;
                hasMatch = true;
              }
            }
            return hasMatch;
          };

          expandMatchingNodes(newData[dimensionIndex].tree, currentSearchTerm);
          return newData;
        });
      }
    }
  }, [searchTerm, openDropdownId]);

  // Convert any ID (parent or leaf) to leaf IDs
  const convertToLeafIds = (ids: number[]): number[] => {
    const leafIds: number[] = [];
    const allLeafIds = getAllLeafIdsFromData(treeData);

    ids.forEach((id) => {
      // Check if it's already a leaf ID
      if (allLeafIds.includes(id)) {
        leafIds.push(id);
      } else {
        // It's a parent ID - get all leaf children under it
        const getLeafChildren = (nodes: TreeNodeItem[]): void => {
          for (const node of nodes) {
            if (node.id === id) {
              // Found the parent, collect all leaf children
              const collectLeaves = (n: TreeNodeItem) => {
                if (n.children && n.children.length > 0) {
                  n.children.forEach((child) => collectLeaves(child));
                } else {
                  leafIds.push(n.id);
                }
              };
              collectLeaves(node);
              return;
            }
            if (node.children) {
              getLeafChildren(node.children);
            }
          }
        };

        treeData.forEach((dim) => getLeafChildren(dim.tree));
      }
    });

    return leafIds;
  };

  // Get all leaf IDs from tree data
  const getAllLeafIdsFromData = (treeData: DimensionTreeItem[]): number[] => {
    const leafIds: number[] = [];

    const extractLeafIds = (nodes: TreeNodeItem[]) => {
      nodes.forEach((node) => {
        if (node.children && node.children.length > 0) {
          extractLeafIds(node.children);
        } else {
          leafIds.push(node.id);
        }
      });
    };

    treeData.forEach((dim) => extractLeafIds(dim.tree));
    return leafIds;
  };

  // Simple function to add isExpanded to all nodes
  const addIsExpandedToData = (
    data: DimensionTreeItem[],
  ): DimensionTreeItem[] => {
    const addExpanded = (nodes: TreeNodeItem[]): TreeNodeItem[] => {
      return nodes.map((node) => ({
        ...node,
        isExpanded: false,
        children: node.children ? addExpanded(node.children) : [],
      }));
    };

    return data.map((dim) => ({
      ...dim,
      tree: addExpanded(dim.tree),
    }));
  };

  // Filter tree based on search term
  const getFilteredTree = useCallback(
    (tree: TreeNodeItem[], searchString: string): TreeNodeItem[] => {
      if (!searchString) return tree;

      const filterNodes = (nodes: TreeNodeItem[]): TreeNodeItem[] => {
        const result: TreeNodeItem[] = [];

        for (const node of nodes) {
          const nodeMatches = node.name
            .toLowerCase()
            .includes(searchString.toLowerCase());
          const filteredChildren = node.children
            ? filterNodes(node.children)
            : [];

          if (nodeMatches || filteredChildren.length > 0) {
            result.push({
              ...node,
              children: filteredChildren,
            });
          }
        }

        return result;
      };

      return filterNodes(tree);
    },
    [],
  );

  // Get filtered tree for dimension
  const getFilteredTreeForDimension = useCallback(
    (dimension: DimensionTreeItem) => {
      const searchValue = searchTerm[dimension.dim_name] || "";
      if (!searchValue) return dimension.tree;
      return getFilteredTree(dimension.tree, searchValue);
    },
    [searchTerm, getFilteredTree],
  );

  // Check if dimension has search results
  const hasSearchResults = useCallback(
    (dimension: DimensionTreeItem) => {
      const filteredTree = getFilteredTreeForDimension(dimension);
      return filteredTree.length > 0;
    },
    [getFilteredTreeForDimension],
  );

  // Handle search change
  const handleSearchChange = (dimensionName: string, value: string) => {
    setSearchTerm((prev) => ({
      ...prev,
      [dimensionName]: value,
    }));
  };

  // Highlight matching text
  const highlightText = useCallback((text: string, searchString: string) => {
    if (!searchString) return text;
    const regex = new RegExp(`(${searchString})`, "gi");
    const parts = text.split(regex);
    return parts.map((part, i) =>
      regex.test(part) ? (
        <mark key={i} className="highlight">
          {part}
        </mark>
      ) : (
        part
      ),
    );
  }, []);

  // Get all leaf node IDs from a tree branch
  const getAllLeafIds = useCallback((nodes: TreeNodeItem[]): number[] => {
    let leafIds: number[] = [];
    nodes.forEach((node) => {
      if (node.children && node.children.length > 0) {
        leafIds = leafIds.concat(getAllLeafIds(node.children));
      } else {
        leafIds.push(node.id);
      }
    });
    return leafIds;
  }, []);

  // Check if all leaf children under a node are selected
  const areAllLeafChildrenSelected = useCallback(
    (node: TreeNodeItem): boolean => {
      const leafIds = getAllLeafIds([node]);
      return (
        leafIds.length > 0 && leafIds.every((id) => checkedLeafIds.has(id))
      );
    },
    [checkedLeafIds, getAllLeafIds],
  );

  // Check if some leaf children under a node are selected (indeterminate)
  const areSomeLeafChildrenSelected = useCallback(
    (node: TreeNodeItem): boolean => {
      const leafIds = getAllLeafIds([node]);
      const anySelected = leafIds.some((id) => checkedLeafIds.has(id));
      const allSelected = areAllLeafChildrenSelected(node);
      return anySelected && !allSelected;
    },
    [checkedLeafIds, getAllLeafIds, areAllLeafChildrenSelected],
  );

  // Handle parent checkbox
  const handleParentCheck = useCallback(
    (node: TreeNodeItem, checked: boolean, dimension: any) => {
      const leafIds = getAllLeafIds([node]);
      const newChecked = new Set(checkedLeafIds);

      leafIds.forEach((id) => {
        if (checked) {
          newChecked.add(id);
        } else {
          newChecked.delete(id);
        }
      });
      setCheckedLeafIds(newChecked);

      // // Send all selected leaf IDs with their dim_id
      // if (onSelectionChange) {
      //   // Get all currently selected leaf IDs
      //   const allSelectedIds = Array.from(newChecked);

      //   // Send each selected leaf as a separate item
      //   allSelectedIds.forEach((id) => {
      //     onSelectionChange(
      //       { dim_id: dimension.dim_id, dim_level_id: id },
      //       true,
      //     );
      //   });
      // }

      // Send selected leaf ID with their dim_id
      if (onSelectionChange) {
        onSelectionChange(
          { dim_id: dimension.dim_id, dim_level_id: node.id },
          checked,
        );
      }

      // Update checkedDimension based on checked status
      if (checked) {
        setCheckedDimension((prev: any) => [...prev, dimension.dim_name]);
      } else {
        setCheckedDimension((prev: any) =>
          prev.filter((name: any) => name !== dimension.dim_name),
        );
      }
    },
    [checkedLeafIds, getAllLeafIds, onSelectionChange],
  );

  // Handle leaf child checkbox
  const handleLeafCheck = useCallback(
    (leafId: number, checked: boolean, dimension: any) => {
      const newChecked = new Set(checkedLeafIds);

      if (checked) {
        newChecked.add(leafId);
      } else {
        newChecked.delete(leafId);
      }

      setCheckedLeafIds(newChecked);

      if (onSelectionChange) {
        // Send single item directly
        const selectedItem = {
          dim_id: dimension.dim_id,
          dim_level_id: leafId,
        };

        // Send along with checked status
        onSelectionChange(selectedItem, checked);
      }

      // Update checkedDimension based on checked status
      if (checked) {
        setCheckedDimension((prev: any) => [...prev, dimension.dim_name]);
      } else {
        setCheckedDimension((prev: any) =>
          prev.filter((name: any) => name !== dimension.dim_name),
        );
      }
    },
    [checkedLeafIds, onSelectionChange],
  );

  // Render tree node recursively
  const renderTreeNode = useCallback(
    (
      node: TreeNodeItem,
      dimension: DimensionTreeItem,
      dimId: string,
      dimensionIndex: number,
      searchString: string,
    ) => {
      const hasChildren = node.children && node.children.length > 0;
      const isLeaf = !hasChildren;
      const allSelected = areAllLeafChildrenSelected(node);
      const someSelected = areSomeLeafChildrenSelected(node);
      const isExpanded = node.isExpanded || false;
      const displayName = highlightText(node.name, searchString);

      if (isLeaf) {
        return (
          <TreeNode
            key={`${dimId}_${node.id}`}
            label={
              <div
                style={{ display: "flex", alignItems: "center", gap: "8px" }}
              >
                <Checkbox
                  id={`leaf_${dimId}_${node.id}`}
                  labelText={displayName}
                  checked={checkedLeafIds.has(node.id)}
                  disabled={checkedDimension?.includes(dimension.dim_name)}
                  onChange={(e) =>
                    handleLeafCheck(node.id, e.target.checked, dimension)
                  }
                />
              </div>
            }
          />
        );
      }

      return (
        <TreeNode
          key={`${dimId}_${node.id}`}
          isExpanded={isExpanded}
          onToggle={() => toggleNode(dimensionIndex, node.id)}
          label={
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Checkbox
                id={`parent_${dimId}_${node.id}`}
                labelText={displayName}
                checked={allSelected}
                disabled={checkedDimension?.includes(dimension.dim_name)}
                indeterminate={someSelected && !allSelected}
                onChange={(e) =>
                  handleParentCheck(node, e.target.checked, dimension)
                }
              />
            </div>
          }
        >
          {node.children.map((child) =>
            renderTreeNode(
              child,
              dimension,
              dimId,
              dimensionIndex,
              searchString,
            ),
          )}
        </TreeNode>
      );
    },
    [
      checkedLeafIds,
      areAllLeafChildrenSelected,
      areSomeLeafChildrenSelected,
      handleParentCheck,
      handleLeafCheck,
      highlightText,
    ],
  );

  // Toggle node
  const toggleNode = (dimensionIndex: number, nodeId: number) => {
    setTreeData((prevData) => {
      const newData = prevData.map((dim, idx) => {
        if (idx === dimensionIndex) {
          return {
            ...dim,
            tree: JSON.parse(JSON.stringify(dim.tree)),
          };
        }
        return dim;
      });

      const updateNode = (nodes: TreeNodeItem[]): boolean => {
        for (const node of nodes) {
          if (node.id === nodeId) {
            node.isExpanded = !node.isExpanded;
            return true;
          }
          if (node.children && updateNode(node.children)) {
            return true;
          }
        }
        return false;
      };

      updateNode(newData[dimensionIndex].tree);
      return newData;
    });
  };

  // Reset all checkboxes
  const resetFilter = () => {
    const resetExpanded = (nodes: TreeNodeItem[]): TreeNodeItem[] => {
      return nodes.map((node) => ({
        ...node,
        isExpanded: false,
        children: node.children ? resetExpanded(node.children) : [],
      }));
    };

    setTreeData(
      treeData.map((dim) => ({
        ...dim,
        tree: resetExpanded(dim.tree),
      })),
    );
    setCheckedLeafIds(new Set());
    setCheckedDimension([]);
    setSearchTerm({});

    if (onSelectionChange) {
      onSelectionChange([], false);
    }
  };

  //Handle apply filter
  const handleApplyFilter = () => {
    setOpenDropdownId(null);
    applyFilter();
  };

  return (
    <div className="dimension-tree-container" ref={containerRef}>
      {treeData?.map((dimension, idx) => {
        const searchValue = searchTerm[dimension.dim_name] || "";
        const filteredTree = getFilteredTreeForDimension(dimension);
        const hasResults = hasSearchResults(dimension);

        return (
          <div key={idx} className="dimension-dropdown-wrapper">
            <TextInput
              placeholder="Search..."
              id={`combo-${idx}`}
              labelText={dimension.dim_name}
              value={searchValue}
              onChange={(e) =>
                handleSearchChange(dimension.dim_name, e.target.value)
              }
              onFocus={() => {
                setOpenDropdownId(
                  openDropdownId === dimension.dim_name
                    ? null
                    : dimension.dim_name,
                );
              }}
              size="sm"
            />
            {openDropdownId === dimension.dim_name && (
              <Layer className="custom-dropdown-menu" level={1}>
                <div className="dimension-section">
                  {!hasResults ? (
                    <div className="no-results">No matching items found</div>
                  ) : (
                    <TreeView
                      label={`${dimension.dim_name} hierarchy`}
                      hideLabel
                    >
                      {filteredTree.map((node) =>
                        renderTreeNode(
                          node,
                          dimension,
                          dimension.dim_name,
                          idx,
                          searchValue,
                        ),
                      )}
                    </TreeView>
                  )}
                </div>
              </Layer>
            )}
          </div>
        );
      })}
      <div className="inner-div button-div">
        <Button size="sm" onClick={handleApplyFilter}>
          Apply Filter
        </Button>

        <Button size="sm" kind="tertiary" onClick={resetFilter}>
          Reset
        </Button>
      </div>
    </div>
  );
};

export default DimensionTree;
