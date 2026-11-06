/*
  This is a a11y testing file for the NestedFilterableDropdown connected component
 */
import React from 'react';
import { render } from '@testing-library/react';
import NestedFilterableDropdown from './NestedFilterableDropdown.jsx';

describe('NestedFilterableDropdown a11y', () => {
  test('the NestedFilterableDropdown component passes the IBMA ruleset', async () => {
    const main = document.createElement('main');
    const { container } = render(
      <NestedFilterableDropdown placeholder="test" items={[]} />,
      {
        container: document.body.appendChild(main),
      }
    );

    await expect(container).toBeAccessible('Basic: NestedFilterableDropdown');
  });
});
