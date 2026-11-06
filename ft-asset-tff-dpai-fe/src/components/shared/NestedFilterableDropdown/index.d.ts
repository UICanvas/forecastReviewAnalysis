import React from 'react';

export interface NestedFilterableDropdownItem {
  id: string;
  label: string;
  category: string;
  value?: string;
  parentId?: string;
  tag?: string;
  options?: NestedFilterableDropdownItem[];
}

export interface NestedFilterableDropdownChangeEvent {
  selectedItems: NestedFilterableDropdownItem[];
}

export interface NestedFilterableDropdownProps {
  id: string;
  items: NestedFilterableDropdownItem[];
  placeholder: string;
  titleText?: string;
  helperText?: string;
  initialSelectedItems?: NestedFilterableDropdownItem[];
  onChange?: (changes: NestedFilterableDropdownChangeEvent) => void;
  itemToString?: (item: NestedFilterableDropdownItem | null) => string;
  mode?: 'single' | 'multi';
  autoSelectChildren?: boolean;
  canClear?: boolean;
  disabled?: boolean;
  hideLabel?: boolean;
  invalid?: boolean;
  invalidText?: string;
  warn?: boolean;
  warnText?: string;
  light?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  ariaLabel?: string;
  locale?: string;
  showTag?: boolean;
  showTooltip?: boolean;
  compareItems?: (itemA: string, itemB: string, options: { locale: string }) => number;
  sortItems?: (items: NestedFilterableDropdownItem[], options: Record<string, unknown>) => NestedFilterableDropdownItem[];
  filterItems?: (items: NestedFilterableDropdownItem[], options: Record<string, unknown>) => NestedFilterableDropdownItem[];
  customCategorySorting?: (a: string, b: string) => number;
  overrideTranslations?: (key: string) => string;
}

declare const NestedFilterableDropdown: React.ForwardRefExoticComponent<
  NestedFilterableDropdownProps & React.RefAttributes<HTMLElement>
> & {
  skeleton: React.FC<Record<string, unknown>>;
};

export { NestedFilterableDropdown };
export default NestedFilterableDropdown;

// Made with Bob
