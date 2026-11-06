import { buildHierarchy } from './sorting.js';

const relationshipCache = new WeakMap();

const isMatchingInputValue = (item, inputValue, itemToString) =>
  !inputValue ||
  itemToString(item).toLowerCase().includes(inputValue.toLowerCase()) ||
  (item.tag && item.tag.toLowerCase().includes(inputValue.toLowerCase()));

const getRelationshipMaps = items => {
  const cached = relationshipCache.get(items);
  if (cached) {
    return cached;
  }

  const childrenByParentId = new Map();
  const itemById = new Map();

  items.forEach(item => {
    itemById.set(item.id, item);

    if (item.parentId) {
      const siblings = childrenByParentId.get(item.parentId) || [];
      siblings.push(item);
      childrenByParentId.set(item.parentId, siblings);
    }
  });

  const descendantsById = new Map();
  const parentsById = new Map();

  const collectDescendants = itemId => {
    if (descendantsById.has(itemId)) {
      return descendantsById.get(itemId);
    }

    const directChildren = childrenByParentId.get(itemId) || [];
    const descendants = [...directChildren];

    directChildren.forEach(child => {
      descendants.push(...collectDescendants(child.id));
    });

    descendantsById.set(itemId, descendants);
    return descendants;
  };

  const collectParents = item => {
    if (!item || parentsById.has(item.id)) {
      return parentsById.get(item?.id) || [];
    }

    const hierarchy = buildHierarchy(item, items);
    hierarchy.pop();
    parentsById.set(item.id, hierarchy);
    return hierarchy;
  };

  items.forEach(item => {
    collectDescendants(item.id);
    collectParents(item);
  });

  const maps = {
    descendantsById,
    parentsById,
  };

  relationshipCache.set(items, maps);
  return maps;
};

export const getAllChildren = (item, items) => {
  const { descendantsById } = getRelationshipMaps(items);
  return descendantsById.get(item.id) || [];
};

export const defaultFilterItems = (
  items,
  { itemToString, inputValue, expandedItems, tags = [] }
) => {
  const { descendantsById, parentsById } = getRelationshipMaps(items);
  const expandedItemIds = expandedItems
    ? new Set(expandedItems.map(expandedItem => expandedItem.id))
    : null;

  return items.filter(item => {
    const parents = parentsById.get(item.id) || [];

    if (parents.length > 0 && expandedItemIds) {
      // If any parent item is not expanded, the child item should not be shown
      const isExpanded = !parents.some(parent => !expandedItemIds.has(parent.id));
      if (!isExpanded) {
        return false;
      }
    }

    if (!inputValue && tags.length === 0) {
      return true;
    }

    const children = descendantsById.get(item.id) || [];
    if (
      children.some(theItem =>
        isMatchingInputValue(theItem, inputValue, itemToString)
      )
    ) {
      // if any of the child item matches, the parent item should be shown
      return true;
    }

    if (parents.length > 0) {
      const isVisible = parents.some(parent =>
        isMatchingInputValue(parent, inputValue, itemToString)
      );
      if (isVisible) {
        // if it matches any of the parents, all sub items should be shown
        return true;
      }
    }

    return isMatchingInputValue(item, inputValue, itemToString);
  });
};
