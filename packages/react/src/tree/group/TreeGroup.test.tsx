import * as React from 'react';
import { expect, it, vi } from 'vitest';
import { act, screen } from '@mui/internal-test-utils';
import { describeTree } from '#test-utils/describeTree';
import { Tree } from '..';

const FRESH: Tree.DefaultItem[] = [
  {
    id: 'fruit',
    label: 'Fruit',
    children: [
      { id: 'apple', label: 'Apple' },
      { id: 'banana', label: 'Banana' },
    ],
  },
  { id: 'vegetables', label: 'Vegetables' },
];
const BAKERY: Tree.DefaultItem[] = [
  { id: 'bread', label: 'Bread' },
  { id: 'bagels', label: 'Bagels' },
];

// `TreeGrid.Group` and `TreeGrid.GroupLabel` are the same parts.
describeTree('<Tree.Group />', ({ renderElement, parts }) => {
  function TreeItems(props: { items: readonly Tree.DefaultItem[] }) {
    return props.items.map((item) => (
      <React.Fragment key={item.id}>
        <parts.Item itemId={item.id}>{item.label}</parts.Item>
        {item.children && <TreeItems items={item.children} />}
      </React.Fragment>
    ));
  }

  function GroupedTree(props: {
    bakery?: Tree.DefaultItem[];
    ungrouped?: Tree.DefaultItem[];
    showLabel?: boolean;
  }) {
    const { bakery = BAKERY, ungrouped = [], showLabel = true } = props;
    return (
      <parts.Root items={[...ungrouped, ...FRESH, ...bakery]} defaultExpandedItems={['fruit']}>
        <parts.List aria-label="Groceries">
          <TreeItems items={ungrouped} />
          <Tree.Group data-testid="fresh">
            <Tree.GroupLabel>Fresh</Tree.GroupLabel>
            <TreeItems items={FRESH} />
          </Tree.Group>
          <Tree.Group data-testid="bakery">
            {showLabel && <Tree.GroupLabel>Bakery</Tree.GroupLabel>}
            <TreeItems items={bakery} />
          </Tree.Group>
        </parts.List>
      </parts.Root>
    );
  }

  it('is named by its label and holds its items', async () => {
    const { getGroupByLabel, getItemByLabel } = await renderElement(<GroupedTree />);

    const bakery = getGroupByLabel('Bakery');
    expect(bakery).toContainElement(getItemByLabel('Bread'));
    expect(bakery).not.toContainElement(getItemByLabel('Fruit'));
  });

  it('removes the association when the label unmounts', async () => {
    const { setProps } = await renderElement(<GroupedTree />);
    expect(screen.getByTestId('bakery')).toHaveAttribute('aria-labelledby');

    await setProps({ showLabel: false });
    expect(screen.getByTestId('bakery')).not.toHaveAttribute('aria-labelledby');
  });

  it('counts the positions of its top-level items among its own', async () => {
    const { getItemByLabel } = await renderElement(<GroupedTree />);

    expect(getItemByLabel('Bread')).toHaveAttribute('aria-posinset', '1');
    expect(getItemByLabel('Bread')).toHaveAttribute('aria-setsize', '2');
    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-posinset', '2');
    expect(getItemByLabel('Vegetables')).toHaveAttribute('aria-posinset', '2');
    expect(getItemByLabel('Vegetables')).toHaveAttribute('aria-setsize', '2');
    // Nested items count among their siblings.
    expect(getItemByLabel('Banana')).toHaveAttribute('aria-posinset', '2');
    expect(getItemByLabel('Banana')).toHaveAttribute('aria-setsize', '2');
    expect(getItemByLabel('Banana')).toHaveAttribute('aria-level', '2');
  });

  it('counts the top-level items outside any group as a set of their own', async () => {
    const { getItemByLabel } = await renderElement(
      <GroupedTree ungrouped={[{ id: 'notes', label: 'Notes' }]} />,
    );

    expect(getItemByLabel('Notes')).toHaveAttribute('aria-posinset', '1');
    expect(getItemByLabel('Notes')).toHaveAttribute('aria-setsize', '1');
    expect(getItemByLabel('Fruit')).toHaveAttribute('aria-posinset', '1');
    expect(getItemByLabel('Fruit')).toHaveAttribute('aria-setsize', '2');
  });

  it('counts the positions again when its items change', async () => {
    const { getItemByLabel, setProps } = await renderElement(<GroupedTree />);
    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-setsize', '2');

    await setProps({ bakery: [...BAKERY, { id: 'croissant', label: 'Croissant' }] });
    expect(getItemByLabel('Croissant')).toHaveAttribute('aria-posinset', '3');
    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-setsize', '3');

    await setProps({ bakery: [BAKERY[1]] });
    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-posinset', '1');
    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-setsize', '1');
  });

  it('lets the arrow keys move between groups', async () => {
    const { getItemByLabel, user } = await renderElement(<GroupedTree />);

    await act(async () => getItemByLabel('Vegetables').focus());
    await user.keyboard('{ArrowDown}');
    expect(getItemByLabel('Bread')).toHaveFocus();

    await user.keyboard('{ArrowUp}');
    expect(getItemByLabel('Vegetables')).toHaveFocus();
  });

  function FilteredTree(props: { value: string }) {
    return (
      <Tree.FilterProvider value={props.value}>
        <GroupedTree />
      </Tree.FilterProvider>
    );
  }

  it('hides while the filter hides all its items', async () => {
    const { setProps } = await renderElement(<FilteredTree value="" />);
    expect(screen.getByTestId('fresh')).not.toHaveAttribute('hidden');

    await setProps({ value: 'bagel' });
    expect(screen.getByTestId('fresh')).toHaveAttribute('hidden');
    expect(screen.getByTestId('bakery')).not.toHaveAttribute('hidden');

    await setProps({ value: '' });
    expect(screen.getByTestId('fresh')).not.toHaveAttribute('hidden');
  });

  it('counts the positions among the items the filter shows', async () => {
    const { getItemByLabel } = await renderElement(<FilteredTree value="bagel" />);

    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-posinset', '1');
    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-setsize', '1');
  });

  it('throws in the function child of the list', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      renderElement(
        <parts.Root items={BAKERY}>
          <parts.List>
            {(item: Tree.DefaultItem) => (
              <Tree.Group>
                <parts.Item itemId={item.id}>{item.label}</parts.Item>
              </Tree.Group>
            )}
          </parts.List>
        </parts.Root>,
      ),
    ).rejects.toThrow(/\.Group> cannot be placed in the function child of </);
  });
});
