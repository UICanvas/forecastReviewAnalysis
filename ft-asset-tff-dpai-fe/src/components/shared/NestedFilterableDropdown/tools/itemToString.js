const itemToString = item => item.label || '';

const defaultItemToString = item => {
  if (Array.isArray(item)) {
    return item.map(itemToString);
  }
  return itemToString(item);
};

export { defaultItemToString };
export default defaultItemToString;
