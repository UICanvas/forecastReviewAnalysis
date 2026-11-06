import { useState, useCallback, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import isEqual from '../tools/isEqual.js';

const Selection = ({
  children = undefined,
  initialSelectedItems,
  mode = 'multi',
  onChange = undefined,
  render = undefined,
}) => {
  const [selectedItems, setSelectedItems] = useState(initialSelectedItems);
  const isFirstRender = useRef(true);

  useEffect(() => {
    setSelectedItems(prevSelectedItems =>
      isEqual(prevSelectedItems, initialSelectedItems)
        ? prevSelectedItems
        : initialSelectedItems
    );
  }, [initialSelectedItems]);

  useEffect(() => {
    if (!isFirstRender.current && onChange) {
      onChange({ selectedItems });
    }
  }, [onChange, selectedItems]);

  useEffect(() => {
    isFirstRender.current = false; // toggle flag after first render/mounting
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedItems([]);
  }, []);

  const handleSelectItem = useCallback(item => {
    const items = Array.isArray(item) ? item : [item];
    setSelectedItems(prevState => [...prevState, ...items]);
  }, []);

  const handleRemoveItem = useCallback(item => {
    const items = Array.isArray(item) ? item : [item];
    setSelectedItems(prevState =>
      prevState.filter(itemOnState => items.indexOf(itemOnState) === -1)
    );
  }, []);

  const handleOnItemChange = item => {
    const itemsToProcess = Array.isArray(item) ? item : [item];
    if (mode === 'single') {
      if (itemsToProcess[0] !== selectedItems[0]) {
        setSelectedItems(itemsToProcess);
      }
    } else {
      setSelectedItems(prevSelectedItems => {
        const result = itemsToProcess.reduce(
          (acc, theItem) => {
            let selectedIndex;
            prevSelectedItems.some((selectedItem, index) => {
              if (isEqual(selectedItem, theItem)) {
                selectedIndex = index;
                return true;
              }
              return false;
            });
            if (selectedIndex === undefined) {
              acc.itemsToSelect.push(theItem);
            } else {
              acc.itemsToRemove.push(prevSelectedItems[selectedIndex]);
            }
            return acc;
          },
          {
            itemsToSelect: [],
            itemsToRemove: [],
          }
        );

        const nextSelectedItems = prevSelectedItems
          .filter(itemOnState => result.itemsToRemove.indexOf(itemOnState) === -1)
          .concat(result.itemsToSelect);

        return nextSelectedItems;
      });
    }
  };

  const renderProps = {
    selectedItems,
    onItemChange: handleOnItemChange,
    clearSelection: handleClearSelection,
  };

  if (render !== undefined) {
    return render(renderProps);
  }

  if (children !== undefined) {
    return children(renderProps);
  }

  return null;
};

Selection.propTypes = {
  children: PropTypes.oneOfType([
    PropTypes.arrayOf(PropTypes.node),
    PropTypes.node,
  ]),
  initialSelectedItems: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  onChange: PropTypes.func,
  mode: PropTypes.oneOf(['single', 'multi']),
  render: PropTypes.func,
};

export default Selection;
