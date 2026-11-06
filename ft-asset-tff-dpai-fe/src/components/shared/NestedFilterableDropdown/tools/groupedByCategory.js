function AlphabeticSort(a, b) {
  return a[0].localeCompare(b[0]);
}

const groupedByCategory = (items, customCategorySorting) => {
  const result = items.reduce((groupedArray, currentItem) => {
    const newResults = { ...groupedArray };
    newResults[currentItem.category] = newResults[currentItem.category] || [];
    newResults[currentItem.category].push(currentItem);
    return newResults;
  }, Object.create(null));

  const finalResult = Object.keys(result).reduce((array, key) => {
    const elementArr = [key, result[key]];
    array.push(elementArr);
    return array;
  }, []);
  const comparator = customCategorySorting || AlphabeticSort;
  finalResult.sort(comparator);

  return finalResult;
};

export { groupedByCategory };
export default groupedByCategory;
