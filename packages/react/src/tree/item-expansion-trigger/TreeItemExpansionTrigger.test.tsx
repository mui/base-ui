import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { Tree } from '..';
import type { TreeDefaultItem } from '../store/types';

describe('<Tree.ItemExpansionTrigger />', () => {
  const { render } = createRenderer();

  it('marks the trigger of a disabled item as disabled', async () => {
    await render(
      <Tree.Root
        items={[
          { value: 'a', label: 'A', disabled: true, children: [{ value: 'a1', label: 'A1' }] },
          { value: 'b', label: 'B', children: [{ value: 'b1', label: 'B1' }] },
        ]}
      >
        <Tree.List>
          {(item) => (
            <Tree.Item value={item.value}>
              <Tree.ItemExpansionTrigger data-testid={`trigger-${item.value}`} />
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );

    expect(screen.getByTestId('trigger-a')).toHaveAttribute('data-disabled');
    expect(screen.getByTestId('trigger-b')).not.toHaveAttribute('data-disabled');
  });

  it('toggles the item when rendered as a non-native button', async () => {
    await render(
      <Tree.Root items={[{ value: 'a', label: 'A', children: [{ value: 'a1', label: 'A1' }] }]}>
        <Tree.List>
          {(item) => (
            <Tree.Item value={item.value}>
              <Tree.ItemExpansionTrigger
                nativeButton={false}
                render={<span />}
                data-testid={`trigger-${item.value}`}
              />
              {item.label}
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );

    const trigger = screen.getByTestId('trigger-a');
    expect(trigger).toHaveAttribute('role', 'button');
    expect(trigger).toHaveAccessibleName('Expand A');
    fireEvent.click(trigger);
    expect(screen.getByRole('treeitem', { name: 'A1' })).toBeVisible();
    expect(trigger).toHaveAccessibleName('Collapse A');
  });

  it('takes its accessible name from its text children', async () => {
    await render(
      <Tree.Root items={[{ value: 'a', label: 'A', children: [{ value: 'a1', label: 'A1' }] }]}>
        <Tree.List>
          {(item) => (
            <Tree.Item value={item.value}>
              <Tree.ItemExpansionTrigger data-testid={`trigger-${item.value}`}>
                Show contents
              </Tree.ItemExpansionTrigger>
              {item.label}
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );

    const trigger = screen.getByTestId('trigger-a');
    expect(trigger).not.toHaveAttribute('aria-label');
    expect(trigger).toHaveAccessibleName('Show contents');
  });

  it.each([
    {
      name: 'outside the summary with the action provider',
      grid: true,
      inSummary: false,
      warns: true,
    },
    {
      name: 'inside the summary with the action provider',
      grid: true,
      inSummary: true,
      warns: false,
    },
    { name: 'in a tree without the action provider', grid: false, inSummary: false, warns: false },
  ])('warns about its placement only when rendered $name', async ({ grid, inSummary, warns }) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const trigger = <Tree.ItemExpansionTrigger />;
    const tree = (
      <Tree.Root items={[{ value: 'a', label: 'A', children: [{ value: 'a1', label: 'A1' }] }]}>
        <Tree.List aria-label="Files">
          {(item) => (
            <Tree.Item value={item.value}>
              {inSummary ? (
                <Tree.Summary>
                  {trigger}
                  {item.label}
                </Tree.Summary>
              ) : (
                <React.Fragment>
                  {trigger}
                  {grid ? <Tree.Summary>{item.label}</Tree.Summary> : item.label}
                </React.Fragment>
              )}
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>
    );
    await render(grid ? <Tree.ActionProvider>{tree}</Tree.ActionProvider> : tree);

    const calls = warn.mock.calls.filter((call) =>
      String(call[0]).includes('<Tree.ItemExpansionTrigger> is placed outside'),
    );
    expect(calls.length > 0).toBe(warns);
  });

  describe('Alt-click', () => {
    const items: TreeDefaultItem[] = [
      {
        value: 'a',
        label: 'A',
        children: [
          { value: 'a1', label: 'A1', children: [{ value: 'a1x', label: 'A1X' }] },
          { value: 'a2', label: 'A2', disabled: true, children: [{ value: 'a2x', label: 'A2X' }] },
        ],
      },
      { value: 'b', label: 'B', children: [{ value: 'b1', label: 'B1' }] },
    ];

    function AltClickTree(props: {
      defaultExpandedValue?: string[];
      onExpandedValueChange: Tree.Root.Props['onExpandedValueChange'];
    }) {
      return (
        <Tree.Root items={items} {...props}>
          <Tree.List>
            {(item: TreeDefaultItem) => (
              <Tree.Item value={item.value}>
                <Tree.ItemExpansionTrigger data-testid={`trigger-${item.value}`} />
                {item.label}
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      );
    }

    it('expands the item and the descendants that can be toggled', async () => {
      const onExpandedValueChange = vi.fn();
      await render(<AltClickTree onExpandedValueChange={onExpandedValueChange} />);

      fireEvent.click(screen.getByTestId('trigger-a'), { altKey: true });

      expect(onExpandedValueChange).toHaveBeenCalledTimes(1);
      expect([...onExpandedValueChange.mock.calls[0][0]].sort()).toEqual(['a', 'a1']);
      expect(onExpandedValueChange.mock.calls[0][1]).toHaveProperty('reason', 'trigger-press');
      expect(screen.getByRole('treeitem', { name: 'A1X' })).toBeVisible();
      expect(screen.queryByRole('treeitem', { name: 'A2X' })).toBeNull();
      expect(screen.queryByRole('treeitem', { name: 'B1' })).toBeNull();
    });

    it('collapses only the descendants that can be toggled', async () => {
      const onExpandedValueChange = vi.fn();
      await render(
        <AltClickTree
          defaultExpandedValue={['a', 'a1', 'a2', 'b']}
          onExpandedValueChange={onExpandedValueChange}
        />,
      );

      expect(screen.getByRole('treeitem', { name: 'A2X' })).toBeVisible();
      fireEvent.click(screen.getByTestId('trigger-a'), { altKey: true });

      expect(onExpandedValueChange).toHaveBeenCalledTimes(1);
      expect(onExpandedValueChange.mock.calls[0][0]).toEqual(['a2', 'b']);
      expect(screen.queryByRole('treeitem', { name: 'A1' })).toBeNull();

      // The disabled child stays expanded when its parent reopens.
      fireEvent.click(screen.getByTestId('trigger-a'));
      expect(screen.getByRole('treeitem', { name: 'A1' })).toBeVisible();
      expect(screen.queryByRole('treeitem', { name: 'A1X' })).toBeNull();
      expect(screen.getByRole('treeitem', { name: 'A2X' })).toBeVisible();
    });
  });

  it('does not toggle the item when the trigger itself is disabled', async () => {
    const onExpandedValueChange = vi.fn();
    await render(
      <Tree.Root
        items={[{ value: 'a', label: 'A', children: [{ value: 'a1', label: 'A1' }] }]}
        onExpandedValueChange={onExpandedValueChange}
      >
        <Tree.List>
          {(item) => (
            <Tree.Item value={item.value}>
              <Tree.ItemExpansionTrigger
                disabled
                nativeButton={false}
                render={<span />}
                data-testid={`trigger-${item.value}`}
              />
              {item.label}
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );

    const trigger = screen.getByTestId('trigger-a');
    expect(trigger).toHaveAttribute('data-disabled');
    fireEvent.click(trigger);
    expect(onExpandedValueChange).not.toHaveBeenCalled();
  });

  it.each([{ allowPropagation: false }, { allowPropagation: true }])(
    'lets the click propagate past the tree only when allowed: $allowPropagation',
    async ({ allowPropagation }) => {
      const onOuterClick = vi.fn();
      await render(
        <div onClick={onOuterClick}>
          <Tree.Root
            items={[{ value: 'a', label: 'A', children: [{ value: 'a1', label: 'A1' }] }]}
            expandOnClick
            onExpandedValueChange={(_expandedItems, eventDetails) => {
              if (allowPropagation) {
                eventDetails.allowPropagation();
              }
            }}
          >
            <Tree.List>
              {(item) => (
                <Tree.Item value={item.value}>
                  <Tree.ItemExpansionTrigger data-testid={`trigger-${item.value}`} />
                  {item.label}
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </div>,
      );

      fireEvent.click(screen.getByTestId('trigger-a'));

      expect(onOuterClick).toHaveBeenCalledTimes(allowPropagation ? 1 : 0);
      // The row ignores the click of its trigger, so it doesn't toggle the item back.
      expect(screen.getByRole('treeitem', { name: 'A1' })).toBeVisible();
    },
  );
});
