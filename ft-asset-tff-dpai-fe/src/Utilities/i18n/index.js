// Simple i18n utility for NestedFilterableDropdown
// This is a stub implementation - replace with your actual i18n solution if needed

export const useTranslation = () => {
  const t = (key) => {
    // Default translations for the dropdown component
    const translations = {
      'Clear all': 'Clear all',
      'Clear selection': 'Clear selection',
      'Open menu': 'Open menu',
      'Close menu': 'Close menu',
      'Expand': 'Expand',
      'Collapse': 'Collapse',
      'clear.all': 'Clear all',
      'clear.selection': 'Clear selection',
      'open.menu': 'Open menu',
      'close.menu': 'Close menu',
      'expand': 'Expand',
      'collapse': 'Collapse',
    };
    
    return translations[key] || key;
  };
  
  return { t };
};

export default useTranslation;

// Made with Bob
