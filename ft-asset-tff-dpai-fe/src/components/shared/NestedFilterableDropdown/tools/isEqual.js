const isEqual = (itemA, itemB) => {
  if (itemA && itemB) {
    if (Array.isArray(itemA) && Array.isArray(itemB)) {
      // array size not equal
      if (itemA.length !== itemB.length) {
        return false;
      }

      return !itemA.some((item, index) => {
        if (!isEqual(item, itemB[index])) {
          return true;
        }
        return false;
      });
    }
    if (typeof itemA === 'object' && typeof itemB === 'object') {
      return !Object.keys(itemA).some(key => {
        if (!isEqual(itemA[key], itemB[key])) {
          return true;
        }
        return false;
      });
    }
  }

  return itemA === itemB;
};

export default isEqual;
