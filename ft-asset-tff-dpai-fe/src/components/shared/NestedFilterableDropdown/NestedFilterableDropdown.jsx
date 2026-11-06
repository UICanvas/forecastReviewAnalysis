import React, {
  Fragment,
  useReducer,
  useRef,
  useState,
  useCallback,
  useImperativeHandle,
} from 'react';
import cx from 'classnames';
import PropTypes from 'prop-types';
import Downshift from 'downshift';
import { Checkmark } from '@carbon/icons-react';
import { Checkbox, Tag } from '@carbon/react';
import debounce from 'src/Utilities/debounce/index.js';
import { useTranslation } from 'src/Utilities/i18n/index.js';
import { documentLanguage } from 'src/Utilities/locale/index.js';
import {
  ListBox,
  ListBoxField,
  ListBoxSelection,
  ListBoxMenu,
  ListBoxMenuItem,
} from './internal/ListBox/index.js';
import isEqual from './tools/isEqual.js';
import DropdownIcon from './components/DropdownIcon.jsx';
import ExpandIcon from './components/ExpandIcon.jsx';
import GroupLabel from './components/GroupLabel.jsx';
import Selection from './components/Selection.js';
import { defaultItemToString } from './tools/itemToString.js';
import { groupedByCategory } from './tools/groupedByCategory.js';
import {
  buildHierarchy,
  defaultSortItems,
  defaultCompareItems,
  findParent,
} from './tools/sorting.js';
import { defaultFilterItems, getAllChildren } from './tools/filter.js';
import NestedFilterableDropdownSkeleton from './skeleton.js';

import { emptyArray } from 'src/Utilities/propHelpers/defaultProps.ts';

const find = (items = emptyArray, target = {}) => {
  let found;
  items.some(item => {
    if (item.id === target.id) {
      found = item;
      return true;
    }
    return false;
  });
  return found;
};

const computeId = ({ item, itemToString = defaultItemToString, parentId }) =>
  `${parentId ? `${parentId}-` : ''}${item.id || itemToString(item)}`;

const flatten = ({
  category,
  items = emptyArray,
  level,
  parentId,
  itemToString = defaultItemToString,
}) =>
  items.reduce((list, item) => {
    const mappedItem = {
      ...item,
      id: computeId({
        item,
        itemToString,
        parentId,
      }),
      category: category || item.category,
      level: level || 0,
      hasChildren: !!item.options,
      parentId,
    };
    list.push(mappedItem);
    if (Array.isArray(item.options) && item.options.length > 0) {
      list.push(
        ...flatten({
          category: mappedItem.category,
          items: item.options,
          level: mappedItem.level + 1,
          parentId: mappedItem.id,
          itemToString,
        })
      );
    }
    return list;
  }, []);

const cleanItem = item => {
  const result = { ...item };
  delete result.options;
  delete result.checked;
  return result;
};

const updateCheckedState = ({
  options = emptyArray,
  itemToString = defaultItemToString,
  parentId,
  selectedItems,
}) =>
  options.map(option => {
    const optionId = computeId({
      item: option,
      itemToString,
      parentId,
    });
    const result = { ...option };
    if (result.options) {
      result.options = updateCheckedState({
        options: result.options,
        itemToString,
        parentId: optionId,
        selectedItems,
      });
      // The parent is checked only if all its children is checked
      result.checked = !result.options.some(opt => !opt.checked);
    } else {
      result.checked = selectedItems.some(
        selectedItem => selectedItem.id === optionId
      );
    }
    return result;
  });

const getSelectionCount = selectedItems =>
  selectedItems.filter(item =>
    !item.hasChildren ||
    !selectedItems.some(candidate => candidate.parentId === item.id)
  ).length;

// eslint-disable-next-line react/display-name
const NestedFilterableDropdown = React.forwardRef(
  (
    {
      autoSelectChildren = true,
      filterItems = defaultFilterItems,
      itemToString = defaultItemToString,
      mode = 'multi',
      items,
      onChange = undefined,
      canClear = true,
      className: containerClassName = undefined,
      disabled = false,
      hideLabel = undefined,
      id = undefined,
      locale = documentLanguage,
      placeholder,
      ariaLabel = undefined,
      sortItems = defaultSortItems,
      compareItems = defaultCompareItems,
      customCategorySorting = undefined,
      showTag = true,
      showTooltip = true,
      size = undefined,
      titleText = undefined,
      overrideTranslations = undefined,
      initialSelectedItems = emptyArray,
    },
    ref
  ) => {
    const { t } = useTranslation();
    const [expandedItems, setExpandedItems] = useState([]);
    const [flattenedItems, setFlattenedItems] = useState([]);
    const [inputValue, setInputValue] = useState('');
    const [typing, setTyping] = useState();
    const [highlightedIndex, setHighLightedIndex] = useState(null);
    const [isOpen, setIsOpen] = useState(false);
    const [isInputFocus, setIsInputFocus] = useState(false);
    const [flattenedSelectedItems, setFlattenedSelectedItems] = useState([]);
    const [initialSelectedItemsCache, setInitialSelectedItemsCache] = useState(
      []
    );
    const [hasInitialized, setHasInitialized] = useState(false);
    const [, forceUpdate] = useReducer(x => x + 1, 0);
    const inputNode = useRef();
    // True between a mousedown inside the menu and the deferred outerClick/blur —
    // prevents handleOnOuterClick from closing the dropdown on a checkbox click.
    const mouseDownInMenu = useRef(false);

    // mainly doing this to reuse the inputNode ref.
    // react docs also suggest it for limiting access, so only passing focus() back, since it's all we need
    useImperativeHandle(ref, () => {
      return {
        focus() {
          if (inputNode.current) inputNode.current.focus();
        },
      };
    });

    const handleOnInputValueChange = debounce((value, { type }) => {
      if (type === Downshift.stateChangeTypes.changeInput) {
        setInputValue(prevInputValue => {
          const newInputValue = Array.isArray(value) ? prevInputValue : value;
          const normalizedInputValue = (newInputValue || '').toLowerCase();
          const expandedItemIds = new Set(expandedItems.map(item => item.id));

          const itemsToExpand = normalizedInputValue
            ? items.reduce((toExpand, item) => {
                const allChildren = getAllChildren(item, items);
                const hasMatchingChild = allChildren.some(child => {
                  const label = itemToString(child);
                  return (
                    (label &&
                      label.toLowerCase().includes(normalizedInputValue)) ||
                    (child.tag &&
                      child.tag.toLowerCase().includes(normalizedInputValue))
                  );
                });

                if (
                  hasMatchingChild &&
                  !expandedItemIds.has(item.id) &&
                  !toExpand.some(expandedItem => expandedItem.id === item.id)
                ) {
                  toExpand.push(item);
                }

                return toExpand;
              }, [])
            : [];

          setExpandedItems([...expandedItems, ...itemsToExpand]);
          if (mode !== 'multi') {
            setTyping(true);
          }
          return newInputValue || '';
        });
      }
    }, 20);

    const localFlattenedItems = flattenedItems;
    const localFlattenedSelectedItems = flattenedSelectedItems;
    const localInitialSelectedItemsCache = initialSelectedItemsCache;

    const shouldResetSelection =
      hasInitialized &&
      Array.isArray(initialSelectedItems) &&
      initialSelectedItems.length === 0 &&
      localInitialSelectedItemsCache.length > 0;

    // Only use initialSelectedItems for the first initialization
    const itemsToProcess = (!hasInitialized && initialSelectedItems)
      ? items.map(obj => initialSelectedItems.find(o => o.id === obj.id) || obj)
      : items;
    const isHierarchical = items.some(item => !!item.options);
    const updatedItems = isHierarchical
      ? flatten({
          items: itemsToProcess,
          itemToString,
        }).map(cleanItem)
      : itemsToProcess.map(item => {
          const copy = item;
          const { id: localId, hasChildren, level, parentId } = item;
          if (parentId && typeof level === 'undefined') {
            copy.level = buildHierarchy(item, itemsToProcess).length - 1;
          }
          if (typeof hasChildren === 'undefined') {
            const hasChildrenFlag = itemsToProcess.some(
              i => i.parentId === localId
            );
            copy.hasChildren = hasChildrenFlag;
          }
          return copy;
        });

    if (
      shouldResetSelection ||
      (!hasInitialized && !isEqual(initialSelectedItems, localInitialSelectedItemsCache)) ||
      !isEqual(updatedItems, localFlattenedItems)
    ) {
      const updatedSelectedItems = shouldResetSelection
        ? []
        : isHierarchical
          ? flatten({
              items: initialSelectedItems,
              itemToString,
            })
              .filter((item, index, itemArray) => {
                if (!item.parentId || item.checked) {
                  return true;
                }

                // Any parent checked will make all its children checked if autoSelectChildren is true
                const hierarchy = buildHierarchy(item, itemArray);
                const parentChecked = hierarchy.some(parent => parent.checked);
                if (autoSelectChildren && parentChecked) {
                  return true;
                }

                // Any child checked will make its parent checked
                const allChildren = getAllChildren(item, itemArray);
                const childChecked = allChildren.some(child => child.checked);
                if (childChecked) {
                  return true;
                }

                // If none of the children has the `checked` flag,
                // all children are considered checked if autoSelectChildren is true
                const rootAllChildren = getAllChildren(hierarchy[0], itemArray);
                return (
                  autoSelectChildren &&
                  rootAllChildren.length > 0 &&
                  !rootAllChildren.some(child => child.checked)
                );
              })
              .map(cleanItem)
          : initialSelectedItems.reduce(
                (list, item) => {
                  if (autoSelectChildren) {
                    // Any parent checked will make all its ancestors checked
                    const hierarchy = buildHierarchy(item, updatedItems);
                    hierarchy.forEach(parent => {
                      if (!find(list, parent)) {
                        list.push({ ...parent });
                      }
                    });
  
                    // If none of the children has the `checked` flag,
                    // all children are considered checked.
                    const allChildren = getAllChildren(item, updatedItems);
                    if (!allChildren.some(child => find(list, child))) {
                      list.push(...allChildren.map(child => ({ ...child })));
                    }
                  }
  
                  return list;
                },
                [...initialSelectedItems]
              );

      localFlattenedItems.splice(
        0,
        localFlattenedItems.length,
        ...updatedItems
      );
      localFlattenedSelectedItems.splice(
        0,
        localFlattenedSelectedItems.length,
        ...updatedSelectedItems
      );

      if (mode === 'single') {
        localFlattenedSelectedItems.splice(1);

        // MODIFIED: Allow parent selection in single mode
        let selectedItemLabel = '';
        if (localFlattenedSelectedItems[0]) {
          selectedItemLabel = itemToString(localFlattenedSelectedItems[0]);
        }
        
        setFlattenedItems(localFlattenedItems);
        setFlattenedSelectedItems(localFlattenedSelectedItems);
        setInitialSelectedItemsCache(initialSelectedItems);
        setInputValue(selectedItemLabel || '');
        setHasInitialized(true);
      } else {
        setFlattenedItems(localFlattenedItems);
        setFlattenedSelectedItems(localFlattenedSelectedItems);
        setInitialSelectedItemsCache(initialSelectedItems);
        setHasInitialized(true);
      }
    }

    const onChangeDeps = useRef();
    onChangeDeps.current = {
      itemToString,
      items,
      mode,
      onChange,
    };
    const handleOnChange = useCallback(
      ({ selectedItems = [] }) => {
        const isMulti = onChangeDeps.current.mode === 'multi';
        const localIsHierarchical = onChangeDeps.current.items.some(
          item => !!item.options
        );
        const mappedSelectedItems =
          isMulti && localIsHierarchical
            ? onChangeDeps.current.items.reduce((list, item) => {
                if (find(selectedItems, item)) {
                  const selectedItem = { ...item };
                  if (item.options) {
                    selectedItem.options = updateCheckedState({
                      options: item.options,
                      itemToString: onChangeDeps.current.itemToString,
                      parentId: computeId({
                        item,
                        itemToString: onChangeDeps.current.itemToString,
                      }),
                      selectedItems,
                    });
                  }
                  list.push(selectedItem);
                }
                return list;
              }, [])
            : selectedItems;

        setFlattenedSelectedItems(selectedItems);
        if (!isMulti) {
          const selectedItemLabel =
            selectedItems[0] &&
            onChangeDeps.current.itemToString(selectedItems[0]);
          setIsOpen(false);
          setInputValue(selectedItemLabel || '');
          setTyping(false);
        }

        if (onChangeDeps.current.onChange) {
          onChangeDeps.current.onChange({ selectedItems: mappedSelectedItems });
        }
      },
      [onChangeDeps]
    );

    const onToggle = item => {
      const isExpanded = find(expandedItems, item);
      if (!isExpanded) {
        setExpandedItems(oldExpandedItems => [...oldExpandedItems, item]);
      } else {
        setExpandedItems(oldExpandedItems =>
          oldExpandedItems.filter(expandedItem => expandedItem.id !== item.id)
        );
      }
    };

    const handleOnOuterClick = () => {
      // Defer by one tick — if a mousedown on the menu fired just before this
      // blur/outerClick, the flag will be set and we skip the close.
      setTimeout(() => {
        if (mouseDownInMenu.current) {
          mouseDownInMenu.current = false;
          return;
        }
        setIsInputFocus(false);
        setIsOpen(false);
        if (mode === 'multi') {
          setInputValue('');
        } else {
          const selectedItemLabel =
            flattenedSelectedItems[0] && itemToString(flattenedSelectedItems[0]);
          setInputValue(selectedItemLabel || '');
          setTyping(false);
        }
      }, 0);
    };

    const handleOnStateChange = ({
      type,
      inputValue: newInputValue,
      highlightedIndex: newHighlightedIndex,
      isOpen: newIsOpen,
    }) => {
      switch (type) {
        case Downshift.stateChangeTypes.changeInput:
          setInputValue(newInputValue);
          setIsOpen(true);
          break;
        case Downshift.stateChangeTypes.keyDownArrowUp:
        case Downshift.stateChangeTypes.itemMouseEnter:
          setHighLightedIndex(newHighlightedIndex || 0);
          break;
        case Downshift.stateChangeTypes.keyDownArrowDown:
          setHighLightedIndex(newHighlightedIndex || 0);
          setIsOpen(true);
          break;
        case Downshift.stateChangeTypes.keyDownEscape:
          setIsOpen(false);
          break;
        case Downshift.stateChangeTypes.mouseUp:
          // mouseUp fires after every click — the flag is checked inside the
          // deferred handleOnOuterClick so we only need to reset it here.
          mouseDownInMenu.current = false;
          break;
        // Opt-in to some cases where we should be toggling the menu based on
        // a given key press or mouse handler
        // Reference: https://github.com/paypal/downshift/issues/206
        case Downshift.stateChangeTypes.clickButton:
        case Downshift.stateChangeTypes.keyDownSpaceButton:
          setIsOpen(() => {
            let nextIsOpen = newIsOpen || false;
            if (!newIsOpen) {
              // If Downshift is trying to close the menu, but we know the input
              // is the active element in thedocument, then keep the menu open
              if (inputNode === document.activeElement) {
                nextIsOpen = true;
              }
            }
            return nextIsOpen;
          });
          break;
        case Downshift.stateChangeTypes.controlledPropUpdatedSelectedItem:
          // Force to re-render to re-populate the highlighed item
          forceUpdate();
          break;
        default:
          break;
      }
    };

    const getClearInputValueHandler = clearSelection => event => {
      event.stopPropagation();
      setInputValue('');
      if (mode !== 'multi') {
        setFlattenedSelectedItems([]);
        clearSelection();
      }
      inputNode?.focus?.();
    };

    const getParentItem = item => findParent(item, flattenedItems);

    const onItemChange = (item, selectedItems, onChangeFunc) => {
      if (item) {
        const toRemove = !!find(selectedItems, item);

        const itemsChanged = [item];

        if (mode === 'multi' && autoSelectChildren) {
          if (item.parentId) {
            // Walk parents
            const parents = buildHierarchy(item, flattenedItems).reverse();
            parents.shift();
            parents.some(parent => {
              const isSelected = !!find(selectedItems, parent);
              const children = selectedItems.filter(
                selectedItem => selectedItem.parentId === parent.id
              );
              if (children.length === 1 && toRemove && isSelected) {
                // Uncheck parent too and keep walking up
                itemsChanged.push(parent);
                return false;
              }
              if (!toRemove && !isSelected) {
                // Check parent too
                itemsChanged.push(parent);
                return false;
              }
              // If selecting a new item, we need to keep going up to
              // make sure all parents are checked.
              // If unselecting an item, we will break out when the
              // current parent does not need to be removed
              return toRemove;
            });
          }

          // Walk children
          const children = autoSelectChildren
            ? getAllChildren(item, flattenedItems)
            : [];
          if (children.length > 0) {
            children.forEach(child => {
              const isSelected = !!find(selectedItems, child);
              if (toRemove && isSelected) {
                // Uncheck the child too
                itemsChanged.push(child);
              } else if (!toRemove && !isSelected) {
                // Check the child too
                itemsChanged.push(child);
              }
            });
          }
        }

        onChangeFunc(itemsChanged);
      }
    };

    const className = cx(
      'cds--multi-select',
      'cds--combo-box',
      'cpc--nested-filterable-dropdown',
      containerClassName,
      {
        'cds--list-box--expanded': isOpen,
        'cpc--nested-filterable-dropdown--focus': isInputFocus,
        'cds--list-box--sm': size === 'sm',
        'cds--list-box--md': size === 'md',
        'cds--list-box--lg': size === 'lg',
      }
    );

    const titleClasses = cx('cds--label', {
      'cds--label--disabled': disabled,
      'cds--visually-hidden': hideLabel,
    });

    const isMulti = mode === 'multi';
    const canClearSelection = (isMulti && isOpen) || (!isMulti && canClear);

    let currentIndex = -1;
    let highlighted;

    return (
      <Selection
        onChange={handleOnChange}
        initialSelectedItems={flattenedSelectedItems}
        mode={mode}
        render={({
          selectedItems,
          onItemChange: localOnItemChange,
          clearSelection,
        }) => (
          <Downshift
            highlightedIndex={highlightedIndex}
            isOpen={isOpen}
            inputValue={inputValue}
            onInputValueChange={handleOnInputValueChange}
            onChange={item => {
              onItemChange(item, selectedItems, localOnItemChange);
            }}
            itemToString={itemToString}
            onStateChange={handleOnStateChange}
            onOuterClick={handleOnOuterClick}
            selectedItem={selectedItems}>
            {({
              getToggleButtonProps,
              getInputProps,
              getMenuProps,
              getItemProps,
              getRootProps,
              getLabelProps,
              isOpen: localIsOpen,
              inputValue: localInputValue,
              selectedItem,
            }) => {
              const { 'aria-expanded': ariaExpanded, ...rootProps } =
                getRootProps(
                  {
                    refKey: 'innerRef',
                    'aria-haspopup': undefined,
                    'aria-labelledby': undefined,
                    'aria-owns': undefined,
                    role: undefined,
                  },
                  {
                    suppressRefError: true,
                  }
                );
              const menuProps = isOpen
                ? getMenuProps({
                    'aria-expanded': ariaExpanded,
                    'aria-label': 'Choose an item',
                    'aria-labelledby': undefined,
                  })
                : undefined;
              return (
                <>
                  {titleText && (
                    <label
                      className={titleClasses}
                      // eslint-disable-next-line react/jsx-props-no-spreading
                      {...getLabelProps({
                        id: id && `${id}_label`,
                        htmlFor: id,
                      })}>
                      {titleText}
                    </label>
                  )}
                  <ListBox
                    className={className}
                    disabled={disabled}
                    size={size}
                    // eslint-disable-next-line react/jsx-props-no-spreading
                    {...rootProps}>
                    <ListBoxField
                      tabIndex="-1"
                      // eslint-disable-next-line react/jsx-props-no-spreading
                      {...getToggleButtonProps({
                        disabled,
                        role: undefined,
                        'aria-label': undefined,
                        'aria-labelledby': undefined,
                      })}>
                      {isMulti && selectedItem.length > 0 && (
                        <ListBoxSelection
                          clearSelection={clearSelection}
                          disabled={disabled}
                          selectionCount={getSelectionCount(selectedItem)}
                          overrideTranslations={overrideTranslations}
                        />
                      )}
                      <input
                        className="cds--text-input"
                        aria-label={ariaLabel || placeholder}
                        ref={inputNode}
                        // eslint-disable-next-line react/jsx-props-no-spreading
                        {...getInputProps({
                          disabled,
                          id,
                          placeholder,
                          role: 'combobox',
                          onBlur: () => {
                            // handleOnOuterClick already checks mouseDownInMenu —
                            // delegate directly so the guard fires in one place.
                            handleOnOuterClick();
                          },
                          onFocus: () => {
                            setIsInputFocus(true);
                          },
                          onKeyDown: e => {
                            e.stopPropagation();
                            if (localIsOpen && e.which === 9) {
                              // Tab key
                              setIsOpen(false);
                            }
                            const highlightedItem =
                              highlighted && highlighted.item;
                            if (highlightedItem) {
                              if (e.which === 40) {
                                // Down arrow
                                if (
                                  highlightedItem.hasChildren &&
                                  !expandedItems.includes(highlightedItem)
                                ) {
                                  onToggle(highlightedItem);
                                }
                              } else if (e.which === 38) {
                                // Up arrow
                                const parentItem =
                                  getParentItem(highlightedItem);
                                if (
                                  parentItem &&
                                  highlighted.parentIndex > -1 &&
                                  highlighted.index ===
                                    highlighted.parentIndex + 1 &&
                                  expandedItems.includes(parentItem)
                                ) {
                                  onToggle(parentItem);
                                }
                              }
                            }
                          },
                          onKeyUp: e => {
                            const { which } = e;
                            if (which === 27) {
                              setIsOpen(false);
                            }
                          },
                          'aria-controls': menuProps?.id,
                          'aria-expanded': ariaExpanded,
                          'aria-labelledby': titleText && id && `${id}_label`,
                        })}
                      />
                      {localInputValue && canClearSelection && (
                        <ListBoxSelection
                          clearSelection={getClearInputValueHandler(
                            clearSelection
                          )}
                          overrideTranslations={overrideTranslations}
                        />
                      )}
                      <span>
                        <DropdownIcon
                          isOpen={localIsOpen}
                          overrideTranslations={overrideTranslations}
                        />
                      </span>
                    </ListBoxField>
                    {localIsOpen && (
                      <ListBoxMenu
                        style={{
                          maxHeight: '424px',
                          overflowX: 'hidden',
                          paddingTop: '8px',
                        }}
                        // eslint-disable-next-line react/jsx-props-no-spreading
                        {...menuProps}
                        ref={menuProps.ref}
                        onPointerDownCapture={() => { mouseDownInMenu.current = true; }}
                        onMouseDownCapture={() => { mouseDownInMenu.current = true; }}
                        onMouseDown={() => { mouseDownInMenu.current = true; }}>
                        {!filterItems(flattenedItems, {
                          itemToString,
                          inputValue: isMulti || typing ? localInputValue : '',
                          expandedItems,
                        }).length && (
                          <ListBoxMenuItem disabled>
                            <div className="cds--list-box__menu-item__option cds--list-box__menu-item--single">
                              {t('No matching options')}
                            </div>
                          </ListBoxMenuItem>
                        )}
                        {groupedByCategory(
                          flattenedItems,
                          customCategorySorting
                        ).map((group, index) => {
                          const hasGroups = !!(group[0] !== 'undefined');
                          const inputValueToFilter =
                            isMulti || typing ? localInputValue : '';
                          const filteredItems = filterItems(group[1], {
                            itemToString,
                            inputValue: inputValueToFilter,
                            expandedItems,
                          });
                          let categoryName = '';
                          if (hasGroups) {
                            categoryName = group[0].toUpperCase();
                          }
                          const listItems = sortItems(filteredItems, {
                            selectedItems,
                            itemToString,
                            compareItems,
                            locale,
                          });
                          return (
                            <Fragment key={group[0] || index}>
                              {hasGroups && filteredItems.length > 0 && (
                                <div className="cds--group-item">
                                  <GroupLabel key={categoryName}>
                                    {categoryName}
                                  </GroupLabel>
                                </div>
                              )}
                              {listItems.map((item, itemIndex, itemArr) => {
                                currentIndex += 1;

                                if (highlightedIndex === currentIndex) {
                                  const parentItem = getParentItem(item);
                                  highlighted = {
                                    item,
                                    index: itemIndex,
                                    parentIndex: parentItem
                                      ? itemArr.indexOf(parentItem)
                                      : -1,
                                  };
                                }

                                const isChecked =
                                  selectedItem.filter(
                                    selected => selected.id === item.id
                                  ).length > 0;
                                const itemProps = isMulti
                                  ? {
                                      id: `${id || 'nested-filterable-dropdown'}-item-${currentIndex}`,
                                      role: 'menuitemcheckbox',
                                      'aria-checked': isChecked,
                                    }
                                  : getItemProps({
                                      item,
                                      index: currentIndex,
                                    });
                                const itemText = itemToString(item);
                                const tooltipText = item.tag
                                  ? `${itemText} - ${item.tag}`
                                  : itemText;
                                const subOptions = getAllChildren(
                                  item,
                                  flattenedItems
                                );
                                const groupIsOpen = !!find(expandedItems, item);

                                const hasGroupsLocal = subOptions.length > 0;
                                const itemStyle = item.level
                                  ? {
                                      paddingLeft: `${item.level * 19}px`,
                                    }
                                  : undefined;
                                const itemClassName = cx(
                                  'cds--list-box__menu-item__option',
                                  {
                                    'cds--list-box__menu-item--single':
                                      !isMulti,
                                  },
                                  {
                                    'cpc--nested-filterable-dropdown--expandable':
                                      hasGroupsLocal && !isMulti,
                                  }
                                );

                                let labelNode;
                                if (isMulti) {
                                  const myCheckedOptions = subOptions.filter(
                                    subOption =>
                                      selectedItem.filter(
                                        selected => selected.id === subOption.id
                                      ).length > 0
                                  );
                                  const myUncheckedOptions = subOptions.filter(
                                    subOption =>
                                      selectedItem.filter(
                                        selected => selected.id === subOption.id
                                      ).length === 0
                                  );
                                  // When all children are selected the parent should appear
                                  // checked (✓) even if it is not in selectedItem itself.
                                  const allChildrenChecked =
                                    subOptions.length > 0 && myUncheckedOptions.length === 0;
                                  const displayChecked = isChecked || allChildrenChecked;
                                  labelNode = (
                                    <Checkbox
                                      id={`cb-${itemProps.id}`}
                                      aria-checked={displayChecked}
                                      name={itemText}
                                      checked={displayChecked}
                                      indeterminate={
                                        !allChildrenChecked &&
                                        myCheckedOptions &&
                                        myUncheckedOptions &&
                                        myCheckedOptions.length > 0 &&
                                        myUncheckedOptions.length > 0
                                      }
                                      readOnly
                                      tabIndex="-1"
                                      title={
                                        showTooltip ? tooltipText : undefined
                                      }
                                      labelText={itemText}
                                    />
                                  );
                                } else {
                                  labelNode = (
                                    <div
                                      className="cds--list-box__menu-item__label"
                                      title={
                                        showTooltip ? tooltipText : undefined
                                      }>
                                      {itemText}
                                    </div>
                                  );
                                }

                                return (
                                  <ListBoxMenuItem
                                    key={`menuItem-${itemIndex}`} // eslint-disable-line react/no-array-index-key
                                    style={itemStyle}
                                    isActive={isChecked}
                                    isHighlighted={
                                      highlightedIndex === currentIndex
                                    }
                                    tabIndex={isMulti ? '-1' : '0'}
                                    // eslint-disable-next-line react/jsx-props-no-spreading
                                    {...itemProps}
                                    onClick={e => {
                                      const clickedElement = e.target;
                                      const isExpandIconClick =
                                        clickedElement.closest('.cds--list-box__menu-icon') !== null;

                                      if (isExpandIconClick && subOptions.length > 0) {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        onToggle(item);
                                        return;
                                      }

                                      if (mode === 'single') {
                                        onItemChange(
                                          item,
                                          selectedItems,
                                          localOnItemChange
                                        );
                                        if (subOptions.length > 0 && !groupIsOpen) {
                                          onToggle(item);
                                        }
                                        return;
                                      }

                                      e.preventDefault();
                                      e.stopPropagation();
                                      onItemChange(
                                        item,
                                        selectedItems,
                                        localOnItemChange
                                      );
                                    }}>
                                    <div className={itemClassName}>
                                      {labelNode}
                                      {item.tag && showTag && (
                                        <Tag>{item.tag}</Tag>
                                      )}
                                      {hasGroupsLocal && (
                                        <ExpandIcon
                                          isExpanded={groupIsOpen}
                                          overrideTranslations={
                                            overrideTranslations
                                          }
                                        />
                                      )}
                                      {!isMulti &&
                                        !hasGroupsLocal &&
                                        isChecked && (
                                          <Checkmark className="cds--list-box__menu-item--checkmark" />
                                        )}
                                    </div>
                                  </ListBoxMenuItem>
                                );
                              })}
                            </Fragment>
                          );
                        })}
                      </ListBoxMenu>
                    )}
                  </ListBox>
                </>
              );
            }}
          </Downshift>
        )}
      />
    );
  }
);

NestedFilterableDropdown.propTypes = {
  /**
   * Provide a compare function that is used to determine the ordering of
   * options. `compareItems` has the following function signature:
   *
   * compareFunction :
   *  (itemA: string, itemB: string, { locale: string }) => number
   */
  compareItems: PropTypes.func,

  /**
   * Provide a method that sorts all options in the control. Overriding this
   * prop means that you also have to handle the sort logic for selected versus
   * un-selected items. If you just want to control ordering, consider the
   * `compareItems` prop instead.
   *
   * `sortItems` has the following signature:
   *
   * ```
   * sortItems :
   *   (items: Array<Item>, {
   *     selectedItems: Array<Item>,
   *     itemToString: Item => string,
   *     compareItems: (itemA: string, itemB: string, {
   *       locale: string
   *     }) => number,
   *     locale: string,
   *   }) => Array<Item>
   * ```
   */
  sortItems: PropTypes.func,

  /**
   * Provide a method that filters the options in the control based on the filter text.
   *
   * `filterItems` has the following signature:
   *
   * ```
   * filterItems :
   *   (items: Array<Item>, {
   *     itemToString: Item => string,
   *     inputValue: string,
   *     expandedItems: Array<Item>,
   *   }) => Array<Item>
   * ```
   */
  filterItems: PropTypes.func,

  /**
   * A string for custom class to add to this component.
   */
  className: PropTypes.string,

  /**
   * A boolean to indicate if the current selection can be clear. Only applicable to `single` select mode.
   */
  canClear: PropTypes.bool,

  /**
   * When a top level item is selected, all of its children will be selected with the selection as well
   */
  autoSelectChildren: PropTypes.bool,

  /**
   * Disable the control
   */
  disabled: PropTypes.bool,

  /**
   * Specify whether the title text should be hidden or not
   */
  hideLabel: PropTypes.bool,

  /**
   * An id to assign to this component.
   */
  id: PropTypes.string,

  /**
   * We try to stay as generic as possible here to allow individuals to pass
   * in a collection of whatever kind of data structure they prefer
   */
  items: PropTypes.arrayOf(PropTypes.shape({})).isRequired,

  /**
   * Allow users to pass in arbitrary items from their collection that are
   * pre-selected
   */
  initialSelectedItems: PropTypes.arrayOf(PropTypes.shape({})),

  /**
   * Helper function passed to downshift that allows the library to render a
   * given item to a string label. By default, it extracts the `label` field
   * from a given item to serve as the item label in the list.
   */
  itemToString: PropTypes.func,

  /**
   * Specify the locale of the control. Used for the default `compareItems`
   * used for sorting the list of items in the control.
   */
  locale: PropTypes.string,

  /**
   * `onChange` is a utility for this controlled component to communicate to a
   * consuming component what kind of internal state changes are occuring.
   */
  onChange: PropTypes.func,

  /**
   * Generic `placeholder` that will be used as the textual representation of
   * what this field is for
   */
  placeholder: PropTypes.string.isRequired,

  /**
   * 'aria-label' of the text input field.
   */
  ariaLabel: PropTypes.string,

  /**
   * `single` to allow single select an item in the dropdown.
   * `multi` to allow multiple select items in the dropdown.
   */
  mode: PropTypes.oneOf(['single', 'multi']),

  /**
   * `customCategorySorting` is use to sort the items by category, aphabetic order if not specify
   */
  customCategorySorting: PropTypes.func,

  /**
   * `true` to show tag found in the item.
   */
  showTag: PropTypes.bool,

  /**
   * `true` to show tooltip.
   */
  showTooltip: PropTypes.bool,

  /**
   * Provide the title text that will be read by a screen reader when
   * visiting this control
   */
  titleText: PropTypes.node,

  /**
   * Callback function for overriding translations
   */
  overrideTranslations: PropTypes.func,
};

NestedFilterableDropdown.skeleton = NestedFilterableDropdownSkeleton;

export default NestedFilterableDropdown;
