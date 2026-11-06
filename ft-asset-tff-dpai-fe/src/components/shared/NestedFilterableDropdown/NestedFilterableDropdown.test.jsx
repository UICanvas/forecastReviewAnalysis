import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import debounce from 'src/Utilities/debounce/index.js';
import NestedFilterableDropdown from './NestedFilterableDropdown.jsx';
import {
  assertMenuClosed,
  assertMenuOpen,
  findMenuIconNode,
  openMenu,
  generateItems,
} from './tools/test-helpers.js';

jest.mock('src/Utilities/debounce/index.js');

const mockCancel = jest.fn();
debounce.mockImplementation(fn =>
  Object.assign(fn, {
    cancel: mockCancel,
  })
);

describe('NestedFilterableDropdown', () => {
  let mockProps;
  let consoleError;

  beforeAll(() => {
    consoleError = console.error;
    console.error = jest.fn();
  });

  afterAll(() => {
    console.error = consoleError;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('multiselect mode', () => {
    beforeEach(() => {
      mockProps = {
        disabled: false,
        items: generateItems(3, index => ({
          id: `id-${index}`,
          label: `Item ${index}`,
          value: index,
        })),
        initialSelectedItems: [],
        onChange: jest.fn(),
        placeholder: 'Placeholder...',
      };
    });

    it('should render', () => {
      const thisProps = {
        ...mockProps,
        overrideTranslations: jest.fn(() => 'Open menu'),
      };
      const { container } = render(<NestedFilterableDropdown {...thisProps} />);
      expect(
        container.querySelector('.cpc--nested-filterable-dropdown')
      ).toBeInTheDocument();
    });

    it('should render with tooltip', async () => {
      const user = userEvent.setup();
      const thisProps = {
        ...mockProps,
        overrideTranslations: jest.fn(() => 'Open menu'),
      };
      const { container } = render(<NestedFilterableDropdown {...thisProps} />);
      await openMenu(user, container);
      expect(screen.getByText('Open menu')).toBeInTheDocument();
      await waitFor(() =>
        expect(screen.getByText('Item 1')).toBeInTheDocument()
      );
    });

    it('should render without tooltip', async () => {
      const user = userEvent.setup();
      const thisProps = {
        ...mockProps,
        showTooltip: false,
      };
      const { container } = render(<NestedFilterableDropdown {...thisProps} />);

      await openMenu(user, container);
      await waitFor(() =>
        expect(screen.queryByTitle('Item 1')).not.toBeInTheDocument()
      );
    });

    it('should render with aria label', () => {
      const thisProps = {
        ...mockProps,
        ariaLabel: 'My label',
      };
      render(<NestedFilterableDropdown {...thisProps} />);
      expect(screen.getByLabelText('My label')).toBeInTheDocument();
    });

    it('should focus at the search field', async () => {
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      screen.getByRole('combobox').focus();
      await waitFor(() =>
        expect(
          container.querySelector('.cpc--nested-filterable-dropdown--focus')
        ).toBeInTheDocument()
      );
      screen.getByRole('combobox').blur();
      await waitFor(() =>
        expect(
          container.querySelector('.cpc--nested-filterable-dropdown--focus')
        ).not.toBeInTheDocument()
      );
    });

    it('should display all items when the menu is open initially', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);
      await waitFor(() =>
        expect(screen.getAllByLabelText(/Item /i).length).toBe(
          mockProps.items.length
        )
      );
    });

    // eslint-disable-next-line jest/expect-expect
    it('should let the user toggle the menu by the menu icon', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await user.click(findMenuIconNode(container));
      assertMenuOpen(container, mockProps);
      await user.click(findMenuIconNode(container));
      assertMenuClosed(container);
    });

    // eslint-disable-next-line jest/expect-expect
    it('should close the menu by hitting Esc in search field', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      (await screen.findByRole('combobox')).focus();
      await user.keyboard('{ArrowDown}');
      assertMenuOpen(container, mockProps);
      await user.keyboard('{Escape}');
      assertMenuClosed(container);
    });

    // eslint-disable-next-line jest/expect-expect
    it('should close the menu by hitting Tab in search field', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);
      assertMenuOpen(container, mockProps);
      (await screen.findByRole('combobox')).focus();
      await user.keyboard('{Tab}');
      assertMenuClosed(container);
    });

    // eslint-disable-next-line jest/expect-expect
    it('should not close the menu after a user makes a selection', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);
      user.click(screen.getByText('Item 1'));
      assertMenuOpen(container, mockProps);
    });

    it('should filter a list of items by the input value', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);
      expect(screen.getAllByRole('option').length).toBe(mockProps.items.length);
      await user.type(screen.getByRole('combobox'), '2');
      expect(screen.getAllByRole('option').length).toBe(1);
    });

    it('should call `onChange` with each update to selected items via mouse click', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);
      let called = 0;
      expect(mockProps.onChange).toHaveBeenCalledTimes(called);
      await user.click(
        screen.getByRole('checkbox', { name: mockProps.items[0].label })
      );
      called += 1;
      expect(mockProps.onChange).toHaveBeenCalledTimes(called);

      expect(mockProps.onChange).toHaveBeenCalledWith({
        selectedItems: [mockProps.items[0]],
      });
      expect(
        container.querySelectorAll('.cds--list-box__menu-item--active').length
      ).toBe(1);
      await user.click(
        screen.getByRole('checkbox', { name: mockProps.items[1].label })
      );
      called += 1;

      expect(mockProps.onChange).toHaveBeenCalledTimes(called);
      expect(mockProps.onChange).toHaveBeenCalledWith({
        selectedItems: [mockProps.items[0], mockProps.items[1]],
      });
      expect(
        container.querySelectorAll('.cds--list-box__menu-item--active').length
      ).toBe(2);

      // Un-select the next two items
      await user.click(
        screen.getByRole('checkbox', { name: mockProps.items[1].label })
      );
      called += 1;

      await user.click(
        screen.getByRole('checkbox', { name: mockProps.items[0].label })
      );
      called += 1;
      expect(mockProps.onChange).toHaveBeenCalledTimes(called);

      expect(mockProps.onChange).toHaveBeenCalledTimes(4);
      expect(mockProps.onChange).toHaveBeenCalledWith({
        selectedItems: [],
      });
    });

    it('should call `onChange` with each update to selected items via keyboard', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);
      await user.hover(
        screen.getByRole('checkbox', { name: mockProps.items[0].label })
      );
      await user.keyboard('{Enter}');
      await waitFor(() => expect(mockProps.onChange).toHaveBeenCalledTimes(1));
      expect(mockProps.onChange).toHaveBeenCalledWith({
        selectedItems: [mockProps.items[0]],
      });
      await user.keyboard('{ArrowDown}');
      await user.keyboard('{Enter}');
      await waitFor(() => expect(mockProps.onChange).toHaveBeenCalledTimes(2));
      expect(mockProps.onChange).toHaveBeenCalledWith({
        selectedItems: [mockProps.items[0], mockProps.items[1]],
      });
      await user.keyboard('{ArrowUp}');
      await user.keyboard('{Enter}');
      await waitFor(() => expect(mockProps.onChange).toHaveBeenCalledTimes(3));
      expect(mockProps.onChange).toHaveBeenCalledWith({
        selectedItems: [mockProps.items[1]],
      });
    });
  });

  describe('multiselect with categories', () => {
    const customCategorySorting = jest.fn((a, b) => a[0].localeCompare(b[0]));

    beforeEach(() => {
      mockProps = {
        disabled: false,
        items: generateItems(5, index => ({
          id: `id-${index}`,
          label: `Item ${index}`,
          value: index,
          category: `category-${index % 2 === 0 ? 1 : 2}`,
        })),
        initialSelectedItems: [],
        customCategorySorting,
        onChange: jest.fn(),
        placeholder: 'Placeholder...',
      };
    });

    it('should render', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);
      expect(screen.getAllByText(/CATEGORY-/i).length).toBe(2);
      expect(screen.getAllByRole('option').length).toBe(mockProps.items.length);
      expect(customCategorySorting).toHaveBeenCalled();
    });

    it('should clear all selections', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);

      // Select the first two items
      await user.click(screen.getAllByRole('checkbox')[0]);
      await user.click(screen.getAllByRole('checkbox')[1]);
      expect(mockProps.onChange).toHaveBeenCalledTimes(2);
      expect(mockProps.onChange).toHaveBeenCalledWith({
        selectedItems: [mockProps.items[0], mockProps.items[2]],
      });
      // Clear all selection
      await user.click(screen.getByRole('button'));
      expect(mockProps.onChange).toHaveBeenCalledTimes(3);
      expect(mockProps.onChange).toHaveBeenCalledWith({
        selectedItems: [],
      });
    });
  });

  describe('multiselect with suboptions', () => {
    beforeEach(() => {
      mockProps = {
        disabled: false,
        items: generateItems(3, index => ({
          id: `id-${index}`,
          label: `Nested item ${index}`,
          value: index,
          category: `category-${index % 2 === 0 ? 1 : 2}`,
          options: [
            {
              id: 'option-id-1',
              label: 'Sub item 1',
              options:
                index > 0
                  ? [
                      {
                        id: 'suboption-id-11',
                        label: 'Sub-child item 11',
                      },
                      {
                        id: 'suboption-id-12',
                        label: 'Sub-child item 12',
                      },
                    ]
                  : undefined,
            },
            {
              id: 'option-id-2',
              label: 'Sub item 2',
              options:
                index === 1
                  ? [
                      {
                        id: 'suboption-id-21',
                        label: 'Sub-child item 21',
                      },
                      {
                        id: 'suboption-id-22',
                        label: 'Sub-child item 22',
                      },
                    ]
                  : undefined,
            },
          ],
        })),
        onChange: jest.fn(),
        placeholder: 'Placeholder...',
      };
    });

    it('should render', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);
      expect(screen.getAllByText(/CATEGORY-/i).length).toBe(2);
      // Expand the child items via mouse click
      const entry1 = screen.getAllByRole('checkbox')[0];
      await user.click(entry1);
      await user.click(screen.getAllByText(/Expand group/)[0]);
      expect(
        container.querySelectorAll('.cds--list-box__menu-item--active').length
      ).toBe(3);
      const entry2 = screen.getAllByRole('checkbox')[3];
      await user.click(entry2);
      await user.click(screen.getAllByText(/Expand group/)[1]);
      expect(
        container.querySelectorAll('.cds--list-box__menu-item--active').length
      ).toBe(4);
      await user.click(entry2);
      await user.click(screen.getAllByText(/Expand group/)[1]);
      expect(
        container.querySelectorAll('.cds--list-box__menu-item--active').length
      ).toBe(3);

      await user.click(entry1);
      await user.click(screen.getAllByText(/Expand group/)[0]);
      expect(
        container.querySelectorAll('.cds--list-box__menu-item--active').length
      ).toBe(0);
    });

    it('should filter a list of items by the input value (level=0)', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);
      expect(screen.getAllByRole('option').length).toBe(mockProps.items.length);
      // Type 'Nested item 2'
      await user.type(screen.getByRole('combobox'), 'Nested item 2');
      expect(screen.getAllByRole('option').length).toBe(1);
      // Expand the child items
      await user.click(screen.getAllByText(/Expand group/)[0]);
      expect(screen.getAllByRole('option').length).toBe(3);

      // Expand the sub-child items
      await user.click(screen.getAllByText(/Expand group/)[0]);
      expect(screen.getAllByRole('option').length).toBe(5);
    });

    it('should filter a list of sub items by the input value (level=1)', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);
      expect(screen.getAllByRole('option').length).toBe(mockProps.items.length);
      // Type 'Sub item 2'
      await user.type(screen.getByRole('combobox'), 'Sub item 2');
      expect(screen.getAllByRole('option').length).toBe(3);
      // Expand the sub-child items
      await user.click(screen.getAllByText(/Expand group/)[0]);
      await user.click(screen.getAllByText(/Expand group/)[1]);
      expect(screen.getAllByRole('option').length).toBe(5);
    });

    it('should filter all items by the input value', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);
      expect(screen.getAllByRole('option').length).toBe(mockProps.items.length);
      await user.type(screen.getByRole('combobox'), 'xxx');
      expect(screen.queryByRole('option')).not.toBeInTheDocument();
      expect(screen.queryByText(/CATEGORY-/i)).not.toBeInTheDocument();
    });

    it('should clear the input value', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);
      expect(screen.getAllByRole('option').length).toBe(mockProps.items.length);
      await user.type(screen.getByRole('combobox'), 'xxx');
      expect(screen.queryAllByRole('option').length).toBe(0);

      await user.click(screen.getByRole('button'));
      await openMenu(user, container);
      await waitFor(() =>
        expect(screen.queryAllByRole('option').length).toBe(3)
      );
    });

    it('should unselect parent if all suboptions are unselect', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);

      // Expand the child items via mouse click
      await user.click(screen.getAllByRole('checkbox')[0]);
      await user.click(screen.getAllByText(/Expand group/)[0]);
      expect(
        container.querySelectorAll('.cds--list-box__menu-item--active').length
      ).toBe(3);

      await user.click(screen.getAllByRole('checkbox')[1]);
      await user.click(screen.getAllByRole('checkbox')[2]);

      expect(
        container.querySelectorAll('.cds--list-box__menu-item--active').length
      ).toBe(0);
    });

    it('should not select children if parent is selected but autoSelectChildren is false', async () => {
      const user = userEvent.setup();
      const { container } = render(
        <NestedFilterableDropdown {...mockProps} autoSelectChildren={false} />
      );
      await openMenu(user, container);

      // Expand the child items via mouse click
      const firstCheckbox = screen.getAllByRole('checkbox')[0];
      expect(firstCheckbox).toBeTruthy();
      await user.click(firstCheckbox);

      const expandButton = screen.getAllByText(/Expand group/)[0];
      expect(expandButton).toBeTruthy();
      await user.click(expandButton);
      expect(
        container.querySelectorAll('.cds--list-box__menu-item--active').length
      ).toBe(1);

      const firstChild = screen.getAllByRole('checkbox')[1];
      expect(firstChild).toBeTruthy();

      await user.click(firstChild);

      expect(
        container.querySelectorAll('.cds--list-box__menu-item--active').length
      ).toBe(2);
    });
  });

  describe('single-select mode', () => {
    beforeEach(() => {
      mockProps = {
        items: generateItems(3, index => ({
          id: `id-${index}`,
          label: `Item ${index}`,
          value: index,
        })),
        initialSelectedItems: [],
        mode: 'single',
        onChange: jest.fn(),
        placeholder: 'Placeholder...',
      };
    });

    it('should show selection in search field after a user makes a selection', async () => {
      const user = userEvent.setup();
      const { container } = render(<NestedFilterableDropdown {...mockProps} />);
      await openMenu(user, container);
      await user.click(
        screen.getByRole('option', { name: mockProps.items[0].label })
      );
      assertMenuClosed(container);
      expect(screen.getByRole('combobox').getAttribute('value')).toBe('Item 0');
      expect(
        container.querySelector('.cds--list-box--expanded')
      ).not.toBeInTheDocument();
    });

    it('should never allow to select a parent', async () => {
      const user = userEvent.setup();
      const thisProps = {
        ...mockProps,
        items: generateItems(4, index => ({
          id: `id-${index}`,
          label: `Item ${index}`,
          value: index,
          parentId: index > 1 ? 'id-1' : undefined,
        })),
        initialSelectedItems: [
          {
            id: 'id-1',
            label: 'Item 1',
            value: 1,
          },
        ],
      };
      const { container } = render(<NestedFilterableDropdown {...thisProps} />);
      await openMenu(user, container);
      await user.click(screen.getByRole('option', { name: /Item 1/i }));
      expect(screen.getByRole('combobox').getAttribute('value')).not.toBe(
        /Item 1/i
      );
    });

    it('should clear selection', async () => {
      const user = userEvent.setup();
      render(
        <NestedFilterableDropdown
          {...mockProps}
          initialSelectedItems={[
            {
              id: 'id-0',
              label: 'Item 0',
              value: 0,
            },
          ]}
        />
      );
      expect(screen.getByRole('combobox').getAttribute('value')).toBe('Item 0');
      await user.click(screen.getByRole('button'));
      expect(screen.getByRole('combobox').getAttribute('value')).toBe('');
    });
  });

  describe('Skeleton', () => {
    it('should render a skeleton', () => {
      // eslint-disable-next-line react/jsx-pascal-case
      const { container } = render(<NestedFilterableDropdown.skeleton />);
      expect(container.querySelector('.cds--skeleton')).toBeInTheDocument();
    });
  });
});
