import React, { useEffect, useRef } from 'react';
import { componentStatus as utils } from 'src/Utilities/componentStatus/index.js';
import NestedFilterableDropdown from './index.js';
import config from './config.json';

const items = [
  {
    category: 'The Category',
    id: 'item-1',
    label: 'item 1 centralized',
    value: '1',
  },
  {
    category: 'The Category',
    id: 'item-2',
    label: 'item 2',
    value: '2',
  },
  {
    category: 'The Category',
    id: 'sub-item-2a',
    label: 'sub item 2a',
    value: 'sub-2a',
    parentId: 'item-2',
  },
  {
    category: 'The Category',
    id: 'sub-item-2b',
    label: 'sub item 2b',
    value: 'sub-2b',
    parentId: 'item-2',
  },
  {
    category: 'The Category',
    id: 'sub-sub-item-2a',
    label: 'sub sub item 2a',
    value: 'sub-sub-2a',
    parentId: 'sub-item-2a',
  },
  {
    category: 'The Category',
    id: 'sub-sub-item-2b',
    label: 'sub sub item 2b',
    value: 'sub-sub-2b',
    parentId: 'sub-item-2a',
  },
  {
    category: 'The Category',
    id: 'item-3',
    label: 'this is item 3 with a very, very, and very long description',
    value: '3',
    tag: 'Parent',
  },
  {
    category: 'The Category',
    id: 'sub-item-3a',
    label: 'sub item 3a',
    value: 'sub-3a',
    parentId: 'item-3',
    tag: 'Child',
  },
  {
    category: 'The Category',
    id: 'sub-item-3b',
    label: 'sub item 3b',
    value: 'sub-3b',
    parentId: 'item-3',
    tag: 'Child',
  },
  {
    category: 'The Category',
    id: 'sub-item-3c',
    label: 'sub item 3c',
    value: 'sub-3c',
    parentId: 'item-3',
    tag: 'Child',
  },
];

export default {
  title: 'Basic Components/NestedFilterableDropdown',
  component: NestedFilterableDropdown,
  argTypes: { children: { control: false } },
  parameters: { status: { type: config.status } },
};

export const Demo = {
  ...utils.getFigmaParameter('basic', 'NestedFilterableDropdown'),
  args: {
    titleText: 'Test title',
    id: 'demo-id',
    onChange: changes => console.log(changes),
    placeholder: 'Filter',
    items: items,
    initialSelectedItems: [
      {
        category: 'The Category',
        id: 'item-3',
        label: 'this is item 3 with a very, very, and very long description',
        value: '3',
        tag: 'Parent',
      },
    ],
  },
};

export const InitialFocus = {
  render: () => {
    const myRef = useRef();
    useEffect(() => {
      myRef.current?.focus();
    }, []);

    return (
      <NestedFilterableDropdown
        placeholder="Filter"
        items={items}
        ref={myRef}
      />
    );
  },
};

export const Skeleton = {
  // eslint-disable-next-line react/jsx-pascal-case
  render: args => <NestedFilterableDropdown.skeleton {...args} />,
};
