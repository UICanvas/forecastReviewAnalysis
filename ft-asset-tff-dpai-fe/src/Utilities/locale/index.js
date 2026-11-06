// Locale utility for NestedFilterableDropdown

export const documentLanguage = () => {
  // Try to get the document language, fallback to 'en'
  if (typeof document !== 'undefined') {
    return document.documentElement.lang || 'en';
  }
  return 'en';
};

export default documentLanguage;

// Made with Bob
