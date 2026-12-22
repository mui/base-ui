import { vi, describe, it, expect, onTestFinished } from 'vitest';
import * as React from 'react';
import { ownerDocument } from '@base-ui/utils/owner';
import { AnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { firePointer, waitSingleFrame } from '#test-utils';
import { describeTree } from '#test-utils/describeTree';
import type { DescribeTreeRendererUtils } from '#test-utils/describeTree';
import type { Tree } from '..';

/**
 * All tests related to keyboard navigation (e.g.: type-ahead when using `props.itemFocusableWhenDisabled`)
 * are located in the `TreeRoot.keyboard.test.tsx` file.
 */
describeTree('TreeRoot - Focus', ({ render, renderElement, parts, controls }) => {
  describe('basic behavior', () => {
    it('should allow to focus an item', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }],
      });

      act(() => view.getItemRoot('2').focus());
      expect(view.actionsRef.current!.getFocusedValue()).toBe('2');

      act(() => view.getItemRoot('1').focus());
      expect(view.actionsRef.current!.getFocusedValue()).toBe('1');
    });

    it('should highlight the row holding the tab stop only while it has focus', async () => {
      const view = await render({ items: [{ value: '1' }, { value: '2' }] });
      const row = view.getItemRoot('1');
      expect(row).toHaveAttribute('tabindex', '0');
      expect(row).not.toHaveAttribute('data-highlighted');

      act(() => row.focus());
      expect(row).toHaveAttribute('data-highlighted');

      act(() => row.blur());
      expect(row).toHaveAttribute('tabindex', '0');
      expect(row).not.toHaveAttribute('data-highlighted');
    });

    it('should move DOM focus to a modifier-clicked item', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }],
        multiple: 'opt-in',
      });

      act(() => view.getItemRoot('1').focus());
      fireEvent.mouseDown(view.getItemRoot('2'), { ctrlKey: true });
      fireEvent.click(view.getItemRoot('2'), { ctrlKey: true });

      expect(view.getItemRoot('2')).toHaveFocus();
      fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown' });
      expect(view.getItemRoot('3')).toHaveFocus();
    });

    it('should focus the next sibling when a focused middle item is removed', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }],
      });

      act(() => view.getItemRoot('2').focus());
      expect(view.getFocusedValue()).toBe('2');

      await view.setItems([{ value: '1' }, { value: '3' }]);
      expect(view.getFocusedValue()).toBe('3');
    });

    it('should focus the removed item neighbor when another update lands before focus recovers', async () => {
      const view = await render({
        uncontrolled: true,
        items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
      });
      act(() => view.getItemRoot('2').focus());
      act(() => {
        view.actionsRef.current!.applyTransaction((transaction) => transaction.remove('2'));
        view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.update('4', { label: 'Renamed' }),
        );
      });
      await act(async () => {
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        });
      });
      expect(view.getItemRoot('3')).toHaveFocus();
    });

    it('should skip a newly disabled neighbor when recovering removed focus', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
        itemFocusableWhenDisabled: false,
      });
      act(() => view.getItemRoot('2').focus());
      await view.setItems([{ value: '1' }, { value: '3', disabled: true }, { value: '4' }]);
      expect(view.getItemRoot('4')).toHaveFocus();
    });

    it('should focus the previous sibling when the focused last item is removed', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }],
      });

      act(() => view.getItemRoot('3').focus());
      expect(view.getFocusedValue()).toBe('3');

      await view.setItems([{ value: '1' }, { value: '2' }]);
      expect(view.getFocusedValue()).toBe('2');
    });

    it('should focus the parent when the focused item is removed and has no siblings left', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2', children: [{ value: '2.1' }] }],
        defaultExpandedValue: ['2'],
      });

      act(() => view.getItemRoot('2.1').focus());
      expect(view.getFocusedValue()).toBe('2.1');

      await view.setItems([{ value: '1' }, { value: '2' }]);
      expect(view.getFocusedValue()).toBe('2');
    });

    it('should focus the next nested sibling when a focused nested item is removed', async () => {
      const view = await render({
        items: [
          { value: '1' },
          { value: '2', children: [{ value: '2.1' }, { value: '2.2' }, { value: '2.3' }] },
        ],
        defaultExpandedValue: ['2'],
      });

      act(() => view.getItemRoot('2.2').focus());
      expect(view.getFocusedValue()).toBe('2.2');

      await view.setItems([
        { value: '1' },
        { value: '2', children: [{ value: '2.1' }, { value: '2.3' }] },
      ]);
      expect(view.getFocusedValue()).toBe('2.3');
    });
  });

  describe('tabIndex HTML attribute', () => {
    describe.each([
      { name: 'stay focusable', itemFocusableWhenDisabled: true },
      { name: "can't take focus", itemFocusableWhenDisabled: false },
    ])('when disabled items $name', ({ itemFocusableWhenDisabled }) => {
      it('should remove the remembered tab stop when the root becomes disabled', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }],
          itemFocusableWhenDisabled,
        });
        act(() => {
          view.getItemRoot('2').focus();
          view.getItemRoot('2').blur();
        });
        await view.setProps({ disabled: true });
        expect(view.getItemRoot('1')).toHaveAttribute('tabindex', '-1');
        expect(view.getItemRoot('2')).toHaveAttribute('tabindex', '-1');
      });

      it('should move focus to the tree root when the tree becomes disabled', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }],
          itemFocusableWhenDisabled,
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        await view.setProps({ disabled: true });
        await act(async () => {
          await waitSingleFrame();
        });

        expect(view.getItemRoot('1').tabIndex).toBe(-1);
        expect(view.getItemRoot('2').tabIndex).toBe(-1);
        // Focusable, but out of the tab order.
        expect(view.getRoot()).toHaveAttribute('tabindex', '-1');
        expect(document.activeElement).toBe(view.getRoot());
      });

      it('should leave a disabled tree out of the tab order and expose it as disabled', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }],
          disabled: true,
          itemFocusableWhenDisabled,
        });
        expect(view.getRoot()).not.toHaveAttribute('tabindex', '0');
        expect(view.getRoot()).toHaveAttribute('aria-disabled', 'true');
        expect(view.getItemRoot('1')).toHaveAttribute('tabindex', '-1');
        await view.setProps({ disabled: false });
        expect(view.getRoot()).not.toHaveAttribute('aria-disabled');
        expect(view.getItemRoot('1')).toHaveAttribute('tabindex', '0');
      });
    });

    it('should keep disabled items focusable by default', async () => {
      const view = await render({ items: [{ value: '1' }, { value: '2', disabled: true }] });
      act(() => view.getItemRoot('1').focus());
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown' });
      expect(view.getItemRoot('2')).toHaveFocus();
      expect(view.getItemRoot('2')).toHaveAttribute('aria-disabled', 'true');
    });

    it('should keep roving tabIndex consistent with the real active element', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });

      // The focused row is the active element and is the only tabbable row.
      expect(view.getItemRoot('1')).toHaveFocus();
      expect(view.getItemRoot('1').tabIndex).toBe(0);
      expect(view.getItemRoot('2').tabIndex).toBe(-1);
      expect(view.getItemRoot('3').tabIndex).toBe(-1);

      fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown' });

      // After moving, tabbability follows the real focus onto the new row.
      expect(view.getItemRoot('2')).toHaveFocus();
      expect(view.getItemRoot('2').tabIndex).toBe(0);
      expect(view.getItemRoot('1').tabIndex).toBe(-1);
      expect(view.getItemRoot('3').tabIndex).toBe(-1);
    });

    it('should set tabIndex={0} on the first item if none are selected', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }],
      });

      expect(view.getItemRoot('1').tabIndex).toBe(0);
      expect(view.getItemRoot('2').tabIndex).toBe(-1);
    });

    it('should set tabIndex={0} on the selected item (single selection)', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }],
        selectedValue: '2',
      });

      expect(view.getItemRoot('1').tabIndex).toBe(-1);
      expect(view.getItemRoot('2').tabIndex).toBe(0);
    });

    it('should set tabIndex={0} on the first selected item in tree order (multi selection)', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }],
        selectedValue: ['3', '2'],
        multiple: 'opt-in',
      });

      expect(view.getItemRoot('1').tabIndex).toBe(-1);
      expect(view.getItemRoot('2').tabIndex).toBe(0);
      expect(view.getItemRoot('3').tabIndex).toBe(-1);
    });

    it('should set tabIndex={0} on the first visible selected item (multi selection)', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }, { value: '3' }],
        selectedValue: ['1.1', '3'],
        multiple: 'opt-in',
      });

      expect(view.getItemRoot('1').tabIndex).toBe(-1);
      expect(view.getItemRoot('2').tabIndex).toBe(-1);
      expect(view.getItemRoot('3').tabIndex).toBe(0);
    });

    it('should set tabIndex={0} on the first item if selected item is not visible', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2', children: [{ value: '2.1' }] }],
        selectedValue: '2.1',
      });

      expect(view.getItemRoot('1').tabIndex).toBe(0);
      expect(view.getItemRoot('2').tabIndex).toBe(-1);
    });

    it('should set tabIndex={0} on the first item if no selected item is visible', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2', children: [{ value: '2.1' }, { value: '2.2' }] }],
        selectedValue: ['2.1', '2.2'],
        multiple: 'opt-in',
      });

      expect(view.getItemRoot('1').tabIndex).toBe(0);
      expect(view.getItemRoot('2').tabIndex).toBe(-1);
    });
  });

  describe('focusItem api method', () => {
    it('should focus the item', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }],
      });

      act(() => {
        view.actionsRef.current!.focusItem('2');
      });

      expect(view.getFocusedValue()).toBe('2');
    });

    it.each([
      { name: 'controlled', uncontrolled: false },
      { name: 'uncontrolled', uncontrolled: true },
    ])(
      'should not focus item if parent is collapsed, even once it expands ($name items)',
      async ({ uncontrolled }) => {
        const view = await render({
          uncontrolled,
          items: [{ value: '1' }, { value: '2', children: [{ value: '2.1' }] }],
        });
        act(() => view.getItemRoot('1').focus());

        act(() => {
          view.actionsRef.current!.focusItem('2.1');
        });
        act(() => {
          view.actionsRef.current!.setItemExpansion('2', true);
        });

        expect(view.getAllTreeItemIds()).toContain('2.1');
        expect(view.getFocusedValue()).toBe('1');
      },
    );

    it('should not focus item if grandparent is collapsed, even once it expands', async () => {
      const view = await render({
        items: [
          { value: '1' },
          {
            value: '2',
            children: [{ value: '2.1', children: [{ value: '2.1.1' }] }],
          },
        ],
        defaultExpandedValue: ['2.1'],
      });
      act(() => view.getItemRoot('1').focus());

      act(() => {
        view.actionsRef.current!.focusItem('2.1.1');
      });
      act(() => {
        view.actionsRef.current!.setItemExpansion('2', true);
      });

      expect(view.getAllTreeItemIds()).toContain('2.1.1');
      expect(view.getFocusedValue()).toBe('1');
    });

    it('should focus a deeply nested item if all ancestors are expanded', async () => {
      const view = await render({
        items: [
          { value: '1' },
          {
            value: '2',
            children: [{ value: '2.1', children: [{ value: '2.1.1' }] }],
          },
        ],
        defaultExpandedValue: ['2', '2.1'],
      });

      act(() => {
        view.actionsRef.current!.focusItem('2.1.1');
      });

      expect(view.getFocusedValue()).toBe('2.1.1');
    });

    it('should not focus a disabled item when disabled items are not focusable', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2', disabled: true }],
        itemFocusableWhenDisabled: false,
      });

      act(() => {
        view.getItemRoot('1').focus();
        view.actionsRef.current!.focusItem('2');
      });

      expect(view.getItemRoot('1')).toHaveFocus();
      expect(view.getFocusedValue()).toBe('1');
    });

    it('should focus an item whose parent was expanded in the same handler', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2', children: [{ value: '2.1' }] }],
      });
      act(() => view.getItemRoot('1').focus());

      act(() => {
        view.actionsRef.current!.setItemExpansion('2', true);
        view.actionsRef.current!.focusItem('2.1');
      });

      expect(view.getFocusedValue()).toBe('2.1');
    });

    it('should focus an item added in the same handler', async () => {
      const view = await render({ uncontrolled: true, items: [{ value: '1' }] });
      act(() => view.getItemRoot('1').focus());

      act(() => {
        void view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.add({ value: '2', label: '2' }),
        );
        view.actionsRef.current!.focusItem('2');
      });

      expect(view.getFocusedValue()).toBe('2');
    });

    describe('with a controlled `items` and `expandedValue`', () => {
      type RenderedView = Awaited<ReturnType<typeof renderElement>>;

      interface ControlledTreeParent {
        setItems: (items: Tree.DefaultItem[]) => void;
        setExpandedItems: (expandedValue: Tree.ItemValue[]) => void;
      }

      const ITEMS: Tree.DefaultItem[] = [
        { value: '1', label: 'One', children: [{ value: '1.1', label: 'One one' }] },
        {
          value: '2',
          label: 'Two',
          children: [
            {
              value: '2.1',
              label: 'Two one',
              children: [{ value: '2.1.1', label: 'Two one one' }],
            },
          ],
        },
      ];

      // The tree has a change once the parent passes it back. A parent given
      // `expandedValue` ignores the expansion changes.
      function ControlledTree(props: {
        actionsRef: React.RefObject<Tree.Root.Actions | null>;
        onPress: (actions: Tree.Root.Actions, parent: ControlledTreeParent) => void;
        /** Called after the parent took the new value. */
        onItemsChange?: ((actions: Tree.Root.Actions) => void) | undefined;
        onExpandedValueChange?: ((actions: Tree.Root.Actions) => void) | undefined;
        expandedValue?: Tree.ItemValue[] | undefined;
        /** Takes the expansion changes, which the parent then passes back in a transition. */
        deferredExpansionRef?: React.RefObject<(() => void) | null> | undefined;
      }) {
        const { actionsRef, onPress } = props;
        const [items, setItems] = React.useState(ITEMS);
        const [expandedValue, setExpandedItems] = React.useState<Tree.ItemValue[]>([]);
        return (
          <React.Fragment>
            <button
              type="button"
              onClick={() => onPress(actionsRef.current!, { setItems, setExpandedItems })}
            >
              Press
            </button>
            <button type="button">Other</button>
            <parts.Root
              items={items}
              onItemsChange={(newItems: Tree.DefaultItem[]) => {
                setItems(newItems);
                props.onItemsChange?.(actionsRef.current!);
              }}
              expandedValue={props.expandedValue ?? expandedValue}
              onExpandedValueChange={(newExpandedItems) => {
                if (props.deferredExpansionRef) {
                  props.deferredExpansionRef.current = () =>
                    React.startTransition(() => setExpandedItems(newExpandedItems));
                  return;
                }
                setExpandedItems(newExpandedItems);
                props.onExpandedValueChange?.(actionsRef.current!);
              }}
              actionsRef={actionsRef}
            >
              <parts.List>
                {(item: Tree.DefaultItem) => (
                  <parts.Item value={item.value}>{item.label}</parts.Item>
                )}
              </parts.List>
            </parts.Root>
          </React.Fragment>
        );
      }

      const addThree = (actions: Tree.Root.Actions) =>
        void actions.applyTransaction((transaction) =>
          transaction.add({ value: '3', label: 'Three' }),
        );

      it.each([
        {
          name: 'an item whose ancestors the same handler expanded',
          itemValue: '2.1.1',
          onPress: (actions: Tree.Root.Actions) => {
            actions.setItemExpansion('2', true);
            actions.setItemExpansion('2.1', true);
            actions.focusItem('2.1.1');
          },
        },
        {
          name: 'an item whose parent the same handler expanded',
          itemValue: '2.1',
          onPress: (actions: Tree.Root.Actions) => {
            actions.setItemExpansion('2', true);
            actions.focusItem('2.1');
          },
        },
        {
          name: 'an item the same handler added',
          itemValue: '3',
          onPress: (actions: Tree.Root.Actions) => {
            addThree(actions);
            actions.focusItem('3');
          },
        },
        {
          name: 'an item whose parent the same handler expanded in its own state',
          itemValue: '2.1',
          onPress: (actions: Tree.Root.Actions, parent: ControlledTreeParent) => {
            parent.setExpandedItems(['2']);
            actions.focusItem('2.1');
          },
        },
        {
          name: 'an item the same handler added to its own state',
          itemValue: '3',
          onPress: (actions: Tree.Root.Actions, parent: ControlledTreeParent) => {
            parent.setItems([...ITEMS, { value: '3', label: 'Three' }]);
            actions.focusItem('3');
          },
        },
        {
          name: 'an item expanded into view from onExpandedValueChange',
          itemValue: '2.1',
          onPress: (actions: Tree.Root.Actions) => actions.setItemExpansion('2', true),
          onExpandedValueChange: (actions: Tree.Root.Actions) => actions.focusItem('2.1'),
        },
        {
          name: 'an item added from onItemsChange',
          itemValue: '3',
          onPress: addThree,
          onItemsChange: (actions: Tree.Root.Actions) => actions.focusItem('3'),
        },
      ])('should focus $name once the parent passes it back', async (testCase) => {
        const actionsRef = React.createRef<Tree.Root.Actions>();
        const view = await renderElement(
          <ControlledTree
            actionsRef={actionsRef}
            onPress={testCase.onPress}
            onItemsChange={testCase.onItemsChange}
            onExpandedValueChange={testCase.onExpandedValueChange}
          />,
        );
        const itemValue = testCase.itemValue;

        await view.user.click(screen.getByRole('button', { name: 'Press' }));

        expect(view.getItemRoot(itemValue)).toHaveFocus();
      });

      it('should not focus the item once the parent passed back a change that leaves it hidden', async () => {
        const actionsRef = React.createRef<Tree.Root.Actions>();
        const view = await renderElement(
          <ControlledTree
            actionsRef={actionsRef}
            expandedValue={[]}
            onPress={(actions) => {
              actions.setItemExpansion('2', true);
              actions.focusItem('2.1');
            }}
          />,
        );
        const button = screen.getByRole('button', { name: 'Press' });
        await view.user.click(button);

        // The parent expands another item instead, then the item later.
        await view.setProps({ expandedValue: ['1'] });
        await view.setProps({ expandedValue: ['1', '2'] });

        expect(view.getAllTreeItemIds()).toContain('2.1');
        expect(button).toHaveFocus();
      });

      it('should not focus a hidden item once a later expansion shows it', async () => {
        const actionsRef = React.createRef<Tree.Root.Actions>();
        const view = await renderElement(
          <ControlledTree actionsRef={actionsRef} onPress={() => {}} />,
        );
        act(() => view.getItemRoot('2').focus());

        act(() => actionsRef.current!.focusItem('2.1'));
        await view.user.keyboard('{ArrowRight}');

        expect(view.getAllTreeItemIds()).toContain('2.1');
        expect(view.getItemRoot('2')).toHaveFocus();
      });

      it('should focus the item once the parent passes it back in a transition after more than a frame', async () => {
        const actionsRef = React.createRef<Tree.Root.Actions>();
        const deferredExpansionRef = React.createRef<(() => void) | null>();
        const view = await renderElement(
          <ControlledTree
            actionsRef={actionsRef}
            deferredExpansionRef={deferredExpansionRef}
            onPress={() => {}}
          />,
        );
        act(() => view.getItemRoot('2').focus());

        act(() => {
          actionsRef.current!.setItemExpansion('2', true);
          actionsRef.current!.focusItem('2.1');
        });
        await waitSingleFrame();
        await waitSingleFrame();
        expect(view.getAllTreeItemIds()).not.toContain('2.1');
        await act(async () => deferredExpansionRef.current!());

        expect(view.getItemRoot('2.1')).toHaveFocus();
      });

      it('should not focus the item once the parent passes it back after focus moved away and back', async () => {
        const actionsRef = React.createRef<Tree.Root.Actions>();
        const deferredExpansionRef = React.createRef<(() => void) | null>();
        const view = await renderElement(
          <ControlledTree
            actionsRef={actionsRef}
            deferredExpansionRef={deferredExpansionRef}
            onPress={(actions) => {
              actions.setItemExpansion('2', true);
              actions.focusItem('2.1');
            }}
          />,
        );
        const button = screen.getByRole('button', { name: 'Press' });
        await view.user.click(button);

        await view.user.keyboard('{Tab}');
        expect(screen.getByRole('button', { name: 'Other' })).toHaveFocus();
        await view.user.keyboard('{Shift>}{Tab}{/Shift}');
        expect(button).toHaveFocus();
        await act(async () => deferredExpansionRef.current!());

        expect(view.getAllTreeItemIds()).toContain('2.1');
        expect(button).toHaveFocus();
      });

      it.each([
        {
          name: 'a key pressed in the tree',
          act: (view: RenderedView) => view.user.keyboard('{ArrowRight}'),
        },
        {
          name: 'a pointerdown in the tree',
          act: async (view: RenderedView) => {
            firePointer.down(view.getItemRoot('1'), { pointerType: 'mouse', timeStamp: 1 });
          },
        },
      ])(
        'should not focus the item once a later change shows it after $name',
        async ({ act: interact }) => {
          const actionsRef = React.createRef<Tree.Root.Actions>();
          const view = await renderElement(
            <ControlledTree actionsRef={actionsRef} expandedValue={[]} onPress={() => {}} />,
          );
          act(() => view.getItemRoot('2').focus());

          // The parent ignores the change, then expands the item after the user acted again.
          act(() => {
            actionsRef.current!.setItemExpansion('2', true);
            actionsRef.current!.focusItem('2.1');
          });
          await interact(view);
          expect(view.getItemRoot('2')).toHaveFocus();
          await view.setProps({ expandedValue: ['2'] });

          expect(view.getAllTreeItemIds()).toContain('2.1');
          expect(view.getItemRoot('2')).toHaveFocus();
        },
      );

      it('should not focus a row that can no longer take focus once a call waiting for another item ends', async () => {
        const actionsRef = React.createRef<Tree.Root.Actions>();
        const items: Tree.DefaultItem[] = [
          { value: '1', label: 'One' },
          { value: '2', label: 'Two', disabled: true },
        ];
        // Renders item 2 only once `showLast` is set, so its focus waits for it.
        function LateControlledTree(props: {
          items: Tree.DefaultItem[];
          showLast: boolean;
          itemFocusableWhenDisabled: boolean;
        }) {
          return (
            <parts.Root
              items={props.items}
              onItemsChange={() => {}}
              itemFocusableWhenDisabled={props.itemFocusableWhenDisabled}
              actionsRef={actionsRef}
            >
              <parts.List>
                {(item: Tree.DefaultItem) =>
                  item.value === '2' && !props.showLast ? null : (
                    <parts.Item value={item.value}>{item.label}</parts.Item>
                  )
                }
              </parts.List>
            </parts.Root>
          );
        }
        const view = await renderElement(
          <LateControlledTree items={items} showLast={false} itemFocusableWhenDisabled />,
        );
        act(() => view.getItemRoot('1').focus());

        act(() => actionsRef.current!.focusItem('2'));
        // Waits for the parent to add the item, which it doesn't.
        act(() => actionsRef.current!.focusItem('3'));
        await view.setProps({ itemFocusableWhenDisabled: false });
        await view.setProps({ items: [...items] });
        await view.setProps({ showLast: true });

        expect(view.getAllTreeItemIds()).toContain('2');
        expect(view.getItemRoot('1')).toHaveFocus();
      });
    });

    describe('with an item that has not rendered yet', () => {
      const ITEMS: Tree.DefaultItem[] = [
        { value: '1', label: 'One' },
        { value: '2', label: 'Two' },
      ];

      // Renders item 2 only once `showLast` is set, so its focus waits for it.
      function LateTree(props: {
        showLast: boolean;
        showButton?: boolean | undefined;
        actionsRef: React.RefObject<Tree.Root.Actions | null>;
        onItemHighlighted?: Tree.Root.Props['onItemHighlighted'];
      }) {
        const { showLast, showButton = true, actionsRef, onItemHighlighted } = props;
        return (
          <React.Fragment>
            <parts.Root
              defaultItems={ITEMS}
              actionsRef={actionsRef}
              onItemHighlighted={onItemHighlighted}
            >
              <parts.List>
                {(item: Tree.DefaultItem) =>
                  item.value === '2' && !showLast ? null : (
                    <parts.Item value={item.value}>{item.label}</parts.Item>
                  )
                }
              </parts.List>
            </parts.Root>
            {showButton && <button type="button">Outside</button>}
          </React.Fragment>
        );
      }

      const getOutside = () => screen.getByRole('button', { name: 'Outside' });

      // Asks to focus item 2 while item 1 or the button outside has focus.
      async function renderLateTree(from: 'row' | 'outside' = 'row') {
        const actionsRef = React.createRef<Tree.Root.Actions>();
        const onItemHighlighted = vi.fn();
        const view = await renderElement(
          <LateTree
            showLast={false}
            actionsRef={actionsRef}
            onItemHighlighted={onItemHighlighted}
          />,
        );
        act(() => (from === 'row' ? view.getItemRoot('1') : getOutside()).focus());
        act(() => actionsRef.current!.focusItem('2'));
        expect(view.getAllTreeItemIds()).toEqual(['1']);
        return { ...view, actions: actionsRef.current!, onItemHighlighted };
      }

      it.each([
        { name: 'focuses it once it renders', focusOutside: false },
        { name: 'leaves the focus that moved meanwhile', focusOutside: true },
      ])('$name', async ({ focusOutside }) => {
        const view = await renderLateTree();
        if (focusOutside) {
          act(() => getOutside().focus());
        }

        await view.setProps({ showLast: true });

        expect(focusOutside ? getOutside() : view.getItemRoot('2')).toHaveFocus();
      });

      it('focuses it once it renders when the element that had focus was removed', async () => {
        const view = await renderLateTree('outside');

        await view.setProps({ showLast: true, showButton: false });

        expect(view.getItemRoot('2')).toHaveFocus();
      });

      it.each([
        { name: 'it left the tree', from: 'row' as const },
        { name: 'it was outside the tree', from: 'outside' as const },
      ])('leaves focus lost once it renders when $name and was then lost', async ({ from }) => {
        const view = await renderLateTree(from);
        const button = getOutside();
        act(() => button.focus());
        act(() => button.blur());
        expect(document.body).toHaveFocus();

        await view.setProps({ showLast: true });

        expect(view.getItemRoot('2')).not.toHaveFocus();
      });

      it('reports the focus event as the cause, not a key pressed before it rendered', async () => {
        const view = await renderLateTree();
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown' });
        expect(view.getItemRoot('1')).toHaveFocus();

        await view.setProps({ showLast: true });

        expect(view.getItemRoot('2')).toHaveFocus();
        expect(view.onItemHighlighted.mock.calls.at(-1)![1]).toHaveProperty('reason', 'none');
        expect(view.onItemHighlighted.mock.calls.at(-1)![1].event).toBeInstanceOf(FocusEvent);
      });

      it('does not focus it once it renders after it was removed and added back', async () => {
        const view = await renderLateTree();

        await act(async () => {
          await view.actions.applyTransaction((transaction) => transaction.remove('2'));
        });
        await act(async () => {
          await view.actions.applyTransaction((transaction) =>
            transaction.add({ value: '2', label: 'Two' }),
          );
        });
        await view.setProps({ showLast: true });

        expect(view.getItemRoot('1')).toHaveFocus();
      });
    });
  });

  describe('getFocusedValue api method', () => {
    it('should return null when no item is focused', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }],
      });

      expect(view.actionsRef.current!.getFocusedValue()).toBe(null);
    });

    it('should return the focused item value', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }],
      });

      act(() => {
        view.actionsRef.current!.focusItem('2');
      });

      expect(view.actionsRef.current!.getFocusedValue()).toBe('2');
    });
  });

  it('keeps focus, highlight and selection on the keyboard item during hover', async () => {
    const view = await render({
      items: [{ value: '1' }, { value: '2' }, { value: '3' }],
      activateOnFocus: true,
    });
    act(() => view.getItemRoot('1').focus());
    await view.user.keyboard('{ArrowDown}');
    expect(view.getItemRoot('2')).toHaveFocus();
    expect(view.getSelectedTreeItems()).toEqual(['2']);

    await view.user.hover(view.getItemRoot('1'));
    expect(view.getItemRoot('2')).toHaveFocus();
    expect(view.getItemRoot('2')).toHaveAttribute('data-highlighted');
    expect(view.getItemRoot('1')).not.toHaveAttribute('data-highlighted');
    expect(view.getSelectedTreeItems()).toEqual(['2']);

    await view.user.keyboard('{ArrowDown}');
    expect(view.getItemRoot('3')).toHaveFocus();
  });

  describe('onItemHighlighted prop', () => {
    it('should be called when an item is focused', async () => {
      const onItemHighlighted = vi.fn();

      const view = await render({
        items: [{ value: '1' }],
        onItemHighlighted,
      });

      act(() => {
        view.getItemRoot('1').focus();
      });

      expect(onItemHighlighted.mock.calls.length).toBe(1);
      expect(onItemHighlighted.mock.calls.at(-1)![0]).toBe('1');
      expect(onItemHighlighted.mock.calls.at(-1)![1]).toHaveProperty('reason', 'none');
      // The focus event itself, as nothing in the tree moved focus.
      expect(onItemHighlighted.mock.calls.at(-1)![1].event).toBeInstanceOf(FocusEvent);
    });

    it.each([
      { input: 'an arrow key', reason: 'keyboard', eventType: 'keydown' },
      { input: 'a press', reason: 'pointer', eventType: 'mousedown' },
      { input: 'actionsRef.focusItem()', reason: 'none', eventType: 'focusin' },
      { input: 'the removal of the focused item', reason: 'none', eventType: 'focusin' },
    ])('passes the event that moved focus with $input', async ({ input, reason, eventType }) => {
      const onItemHighlighted = vi.fn();
      const view = await render({ items: [{ value: '1' }, { value: '2' }], onItemHighlighted });

      if (input === 'an arrow key') {
        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown' });
      } else if (input === 'a press') {
        fireEvent.mouseDown(view.getItemRoot('2'));
        act(() => {
          view.getItemRoot('2').focus();
        });
      } else if (input === 'actionsRef.focusItem()') {
        act(() => {
          view.actionsRef.current!.focusItem('2');
        });
      } else {
        act(() => {
          view.getItemRoot('1').focus();
        });
        await act(async () => {
          await view.actionsRef.current!.applyTransaction((transaction) => transaction.remove('1'));
        });
      }

      // Focus recovery after a removal can land a frame later.
      await waitFor(() => expect(onItemHighlighted.mock.calls.at(-1)?.[0]).toBe('2'));
      const details = onItemHighlighted.mock.calls.at(-1)![1];
      expect(details.reason).toBe(reason);
      expect(details.event.type).toBe(eventType);
    });

    it('should report none for the next focus when an onFocus handler moved focus out of the tree', async () => {
      const onItemHighlighted = vi.fn();
      const items: Tree.DefaultItem[] = ['1', '2', '3'].map((value) => ({ value, label: value }));
      const view = await renderElement(
        <React.Fragment>
          <parts.Root items={items} onItemHighlighted={onItemHighlighted}>
            <parts.List>
              {(item: Tree.DefaultItem) => (
                <parts.Item
                  value={item.value}
                  onFocus={() => {
                    if (item.value === '2') {
                      screen.getByRole('button', { name: 'Outside' }).focus();
                    }
                  }}
                >
                  {item.value}
                </parts.Item>
              )}
            </parts.List>
          </parts.Root>
          <button type="button">Outside</button>
        </React.Fragment>,
      );
      act(() => view.getItemRoot('1').focus());
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown' });
      expect(screen.getByRole('button', { name: 'Outside' })).toHaveFocus();

      act(() => view.getItemRoot('3').focus());

      expect(onItemHighlighted.mock.calls.at(-1)![0]).toBe('3');
      expect(onItemHighlighted.mock.calls.at(-1)![1]).toHaveProperty('reason', 'none');
    });

    it('should not report pointer after a prevented press on a disabled item', async () => {
      // The press is latched on mousedown, before the disabled handling
      // prevents focus from moving at all. Nothing reset it, so the *next* focus
      // — a Tab to a different row — reported `pointer`.
      const onItemHighlighted = vi.fn();

      const view = await render({
        items: [{ value: '1', disabled: true }, { value: '2' }],
        onItemHighlighted,
      });

      fireEvent.mouseDown(view.getItemRoot('1'));
      expect(onItemHighlighted).not.toHaveBeenCalled();

      act(() => {
        view.getItemRoot('2').focus();
      });

      expect(onItemHighlighted.mock.calls.at(-1)![0]).toBe('2');
      expect(onItemHighlighted.mock.calls.at(-1)![1]).toHaveProperty('reason', 'none');
    });

    it('should report none when focus returns to a clicked item from outside the tree', async () => {
      const onItemHighlighted = vi.fn();
      const view = await render({
        items: [{ value: '1' }, { value: '2' }],
        onItemHighlighted,
      });

      fireEvent.mouseDown(view.getItemRoot('1'));
      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.click(view.getItemRoot('1'));
      expect(onItemHighlighted.mock.calls.at(-1)![1]).toHaveProperty('reason', 'pointer');

      act(() => {
        view.getItemRoot('1').blur();
      });
      await act(async () => {
        await new Promise((resolve) => {
          setTimeout(resolve, 0);
        });
      });
      act(() => {
        view.getItemRoot('1').focus();
      });

      expect(onItemHighlighted).toHaveBeenCalledTimes(3);
      expect(onItemHighlighted.mock.calls.at(-1)![1]).toHaveProperty('reason', 'none');
    });

    it('reports the focus that follows a click that moved none', async () => {
      const onItemHighlighted = vi.fn();
      const view = await render({ items: [{ value: '1' }, { value: '2' }], onItemHighlighted });

      // Assistive technology or code can click a row without focusing it.
      act(() => view.getItemRoot('2').click());
      expect(view.isItemSelected('2')).toBe(true);
      expect(view.getItemRoot('2')).not.toHaveAttribute('data-highlighted');

      act(() => view.getItemRoot('2').focus());

      expect(onItemHighlighted).toHaveBeenCalledTimes(1);
      expect(onItemHighlighted).toHaveBeenCalledWith(
        '2',
        expect.objectContaining({ reason: 'none' }),
      );
    });

    it('reports undefined when focus leaves the tree', async () => {
      const onItemHighlighted = vi.fn();
      const view = await render({ items: [{ value: '1' }], onItemHighlighted });

      act(() => {
        view.getItemRoot('1').focus();
      });
      act(() => {
        view.getItemRoot('1').blur();
      });

      expect(onItemHighlighted).toHaveBeenCalledTimes(2);
      expect(onItemHighlighted.mock.calls.at(-1)![0]).toBe(undefined);
      expect(onItemHighlighted.mock.calls.at(-1)![1]).toHaveProperty('reason', 'none');
      expect(view.getItemRoot('1')).not.toHaveAttribute('data-highlighted');
    });

    it('reports undefined when the highlighted item is removed and no item is left', async () => {
      const onItemHighlighted = vi.fn();
      const view = await render({ items: [{ value: '1' }], onItemHighlighted });

      act(() => {
        view.getItemRoot('1').focus();
      });
      await act(async () => {
        await view.actionsRef.current!.applyTransaction((transaction) => transaction.remove('1'));
      });

      expect(onItemHighlighted).toHaveBeenCalledTimes(2);
      expect(onItemHighlighted.mock.calls.at(-1)![0]).toBe(undefined);
      expect(onItemHighlighted.mock.calls.at(-1)![1]).toHaveProperty('reason', 'none');
    });
  });

  describe('expansion trigger', () => {
    it('should keep focus on the treeitem when the chevron is pressed', async () => {
      // The chevron has `tabIndex={-1}`: a native button takes focus on
      // pointerdown, which parked DOM focus outside the roving tab order.
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
      });

      const trigger = view.getItemRoot('1').querySelector('button')!;
      fireEvent.pointerDown(trigger);
      fireEvent.click(trigger);

      expect(document.activeElement).toBe(view.getItemRoot('1'));
      expect(view.getFocusedValue()).toBe('1');
    });

    it('should report pointer when the chevron focuses the treeitem', async () => {
      const onItemHighlighted = vi.fn();
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
        onItemHighlighted,
      });

      fireEvent.pointerDown(view.getItemExpansionTrigger('1')!);

      expect(onItemHighlighted).toHaveBeenCalledWith(
        '1',
        expect.objectContaining({ reason: 'pointer' }),
      );
    });
  });

  describe('removal reconciliation', () => {
    it.each([false, true])(
      'should focus the empty tree after removing its final item (uncontrolled: %s)',
      async (uncontrolled) => {
        const view = await render({ uncontrolled, items: [{ value: '1' }] });
        act(() => view.getItemRoot('1').focus());

        if (uncontrolled) {
          await act(async () =>
            view.actionsRef.current!.applyTransaction((transaction) => transaction.remove('1')),
          );
        } else {
          await view.setItems([]);
        }
        await act(async () => {
          await new Promise<void>((resolve) => {
            AnimationFrame.request(() => resolve());
          });
        });

        expect(view.getRoot()).toHaveAttribute('tabindex', '0');
        expect(view.getRoot()).toHaveFocus();
        expect(view.getFocusedValue()).toBe(null);
      },
    );

    it('should not reclaim focus moved outside after removing the final item', async () => {
      const view = await render({ uncontrolled: true, items: [{ value: '1' }] });
      const doc = ownerDocument(view.getRoot());
      const outside = doc.createElement('button');
      doc.body.appendChild(outside);
      try {
        act(() => view.getItemRoot('1').focus());
        await act(async () => {
          view.actionsRef.current!.applyTransaction((transaction) => transaction.remove('1'));
          outside.focus();
        });
        await act(async () => {
          await new Promise<void>((resolve) => {
            AnimationFrame.request(() => resolve());
          });
        });
        expect(outside).toHaveFocus();
      } finally {
        outside.remove();
      }
    });

    it('should move focus to a neighbour when the focused item is removed', async () => {
      // Recovery works out the neighbour from the id that was focused, so
      // clearing `focusedItemValue` as part of the removal left it nothing to work
      // from and focus fell to `<body>`.
      const view = await render({
        uncontrolled: true,
        items: [{ value: '1' }, { value: '2' }, { value: '3' }],
      });

      act(() => {
        view.getItemRoot('2').focus();
      });
      expect(view.getFocusedValue()).toBe('2');

      await act(async () => {
        view.actionsRef.current!.applyTransaction((transaction) => transaction.remove('2'));
      });
      await act(async () => {
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        });
      });

      expect(document.body).not.toBe(document.activeElement);
      expect(view.getFocusedValue()).toBe('3');
    });
  });

  describe('itemFocusableWhenDisabled prop', () => {
    // A press never focuses a disabled row, with or without a modifier.
    it.each([
      {
        name: 'not focus a disabled row',
        value: '1',
        itemFocusableWhenDisabled: false,
        focused: false,
      },
      {
        name: 'not focus a disabled row',
        value: '1',
        itemFocusableWhenDisabled: true,
        focused: false,
      },
      {
        name: 'focus an enabled row',
        value: '2',
        itemFocusableWhenDisabled: false,
        focused: true,
      },
      {
        name: 'focus an enabled row',
        value: '2',
        itemFocusableWhenDisabled: true,
        focused: true,
      },
    ])(
      'should $name on a click and a Ctrl+click (itemFocusableWhenDisabled: $itemFocusableWhenDisabled)',
      async ({ value, itemFocusableWhenDisabled, focused }) => {
        const { user, getItemRoot } = await render({
          items: [{ value: '1', disabled: true }, { value: '2' }],
          multiple: true,
          itemFocusableWhenDisabled,
        });
        const row = getItemRoot(value);
        expect(row).not.toHaveFocus();

        await user.click(row);
        expect(row.ownerDocument.activeElement === row).toBe(focused);

        act(() => row.blur());
        await user.keyboard('{Control>}');
        await user.click(row);
        await user.keyboard('{/Control}');
        expect(row.ownerDocument.activeElement === row).toBe(focused);
      },
    );

    describe('disabledItemFocusable={false}', () => {
      it('should not forward modifier focus to a disabled item', async () => {
        const outside = document.createElement('button');
        document.body.appendChild(outside);
        const view = await render({
          items: [{ value: '1', disabled: true }, { value: '2' }],
          itemFocusableWhenDisabled: false,
        });
        outside.focus();

        fireEvent.mouseDown(view.getItemRoot('1'), { ctrlKey: true });

        expect(outside).toHaveFocus();
        expect(view.getFocusedValue()).toBe(null);
        outside.remove();
      });

      it('should set tabIndex={-1} on the disabled item and tabIndex={0} on the first non-disabled item', async () => {
        const view = await render({
          items: [{ value: '1', disabled: true }, { value: '2' }, { value: '3' }],
          itemFocusableWhenDisabled: false,
        });

        expect(view.getItemRoot('1').tabIndex).toBe(-1);
        expect(view.getItemRoot('2').tabIndex).toBe(0);
        expect(view.getItemRoot('3').tabIndex).toBe(-1);
      });

      it('should move focus when the focused item becomes disabled', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }, { value: '3' }],
          uncontrolled: true,
          itemFocusableWhenDisabled: false,
          isItemDisabled: (item: { disabled?: boolean }) => item.disabled ?? false,
          setItemDisabled: (item: { disabled?: boolean }, disabled: boolean) => ({
            ...item,
            disabled,
          }),
        });

        act(() => {
          view.getItemRoot('2').focus();
          view.actionsRef.current!.applyTransaction((transaction) =>
            transaction.update('2', { disabled: true }),
          );
        });

        expect(view.getItemRoot('2').tabIndex).toBe(-1);
        expect(view.getItemRoot('3').tabIndex).toBe(0);
        expect(view.getFocusedValue()).toBe('3');
      });

      it.each([
        {
          change: 'disables the focused item and adds a sibling',
          items: [{ value: '1', disabled: true }, { value: '2' }],
          expected: '2',
        },
        {
          change: 'moves the focused item into a new collapsed parent',
          items: [{ value: 'parent', children: [{ value: '1' }] }],
          expected: 'parent',
        },
        {
          change: 'moves the focused item into a collapsed parent that cannot take focus',
          items: [{ value: 'parent', disabled: true, children: [{ value: '1' }] }, { value: '2' }],
          expected: '2',
        },
      ])('should focus the new row when an update $change', async ({ items, expected }) => {
        const view = await render({ items: [{ value: '1' }], itemFocusableWhenDisabled: false });
        act(() => {
          view.getItemRoot('1').focus();
        });

        await view.setProps({ items });
        await act(async () => {
          await new Promise<void>((resolve) => {
            requestAnimationFrame(() => resolve());
          });
        });

        expect(view.getItemRoot(expected)).toHaveFocus();
        expect(view.getFocusedValue()).toBe(expected);
      });
    });

    describe('disabledItemFocusable={true}', () => {
      it('should set tabIndex={0} on the disabled item and tabIndex={-1} on the other items', async () => {
        const view = await render({
          items: [{ value: '1', disabled: true }, { value: '2' }, { value: '3' }],
          itemFocusableWhenDisabled: true,
        });

        expect(view.getItemRoot('1').tabIndex).toBe(0);
        expect(view.getItemRoot('2').tabIndex).toBe(-1);
        expect(view.getItemRoot('3').tabIndex).toBe(-1);
      });
    });
  });

  describe('tab stop edge cases', () => {
    async function flushFrame() {
      await act(async () => {
        await new Promise<void>((resolve) => {
          AnimationFrame.request(() => resolve());
        });
      });
    }

    // Moves focus to a button outside the tree, removed when the test ends.
    function focusOutside(root: HTMLElement) {
      const doc = ownerDocument(root);
      const outside = doc.createElement('button');
      doc.body.appendChild(outside);
      onTestFinished(() => outside.remove());
      act(() => outside.focus());
      return outside;
    }

    function getTabStops(view: DescribeTreeRendererUtils) {
      return view.getAllTreeItemIds().filter((id) => view.getItemRoot(id).tabIndex === 0);
    }

    const NESTED = [{ value: 'a' }, { value: 'b', children: [{ value: 'b1' }] }];

    it('should move focus to the ancestor when a controlled collapse hides the focused row', async () => {
      const view = await render({ items: NESTED, expandedValue: ['b'] });
      act(() => view.getItemRoot('b1').focus());

      await view.setProps({ expandedValue: [] });
      await flushFrame();

      expect(view.getFocusedValue()).toBe('b');
    });

    it('should move focus to the ancestor when a collapse hides the focused row while filtering', async () => {
      const view = await render({
        items: [
          { value: 'x', label: 'match x' },
          { value: 'p', label: 'parent', children: [{ value: 'c', label: 'match c' }] },
        ],
        filterValue: 'match',
      });
      act(() => view.getItemRoot('c').focus());

      fireEvent.click(view.getItemExpansionTrigger('p')!);
      expect(view.isItemExpanded('p')).toBe(false);
      await flushFrame();

      expect(view.getFocusedValue()).toBe('p');
    });

    // The focused row keeps DOM focus while the window is in the background,
    // but its blur leaves the tree without a focused row.
    describe('while the window is in the background', () => {
      it('should move focus to a neighbour when the focused row is removed', async () => {
        const view = await render({ items: [{ value: '1' }, { value: '2' }, { value: '3' }] });
        act(() => view.getItemRoot('2').focus());
        fireEvent.blur(view.getItemRoot('2'));
        expect(view.getItemRoot('2')).toHaveFocus();

        await view.setItems([{ value: '1' }, { value: '3' }]);

        expect(view.getItemRoot('3')).toHaveFocus();
      });

      it('should move focus to the ancestor when a collapse hides the focused row', async () => {
        const view = await render({ items: NESTED, expandedValue: ['b'] });
        act(() => view.getItemRoot('b1').focus());
        fireEvent.blur(view.getItemRoot('b1'));
        expect(view.getItemRoot('b1')).toHaveFocus();

        await view.setProps({ expandedValue: [] });
        await flushFrame();

        expect(view.getItemRoot('b')).toHaveFocus();
      });
    });

    it('should keep a visible tab stop when a controlled collapse hides the row focused last', async () => {
      const view = await render({ items: NESTED, expandedValue: ['b'] });
      act(() => view.getItemRoot('b1').focus());
      const outside = focusOutside(view.getRoot());

      await view.setProps({ expandedValue: [] });
      await flushFrame();

      expect(outside).toHaveFocus();
      expect(getTabStops(view)).toEqual(['a']);
    });

    it('should keep a visible tab stop when the filter hides the row focused last', async () => {
      const view = await render({
        items: [
          { value: 'apple', label: 'Apple' },
          { value: 'banana', label: 'Banana' },
        ],
        filterValue: '',
      });
      act(() => view.getItemRoot('banana').focus());
      const outside = focusOutside(view.getRoot());

      await view.setProps({ filterValue: 'apple' });
      await flushFrame();

      expect(outside).toHaveFocus();
      expect(getTabStops(view)).toEqual(['apple']);
    });

    // The APG tree view pattern: focus that comes back into the tree goes to the first
    // selected row, or to the first row, not to the row it left.
    it.skipIf(controls).each([
      { name: 'the first row, with no selection', selection: {}, tabStop: '1' },
      { name: 'the selected row', selection: { selectedValue: '2' }, tabStop: '2' },
      {
        name: 'the first selected row',
        selection: { multiple: true, selectedValue: ['4', '2'] },
        tabStop: '2',
      },
    ])(
      'should move the tab stop back to $name when focus leaves the tree',
      async ({ selection, tabStop }) => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
          ...selection,
        });
        act(() => view.getItemRoot('3').focus());
        expect(getTabStops(view)).toEqual(['3']);

        focusOutside(view.getRoot());

        expect(getTabStops(view)).toEqual([tabStop]);
      },
    );

    // The APG grid pattern: focus that comes back into the grid goes to where it left.
    it.skipIf(!controls).each([
      { name: 'with no selection', selection: {} },
      { name: 'with another row selected', selection: { selectedValue: '2' } },
    ])('should keep the tab stop on the row focus left, $name', async ({ selection }) => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
        ...selection,
      });
      act(() => view.getItemRoot('3').focus());
      expect(getTabStops(view)).toEqual(['3']);

      focusOutside(view.getRoot());

      expect(getTabStops(view)).toEqual(['3']);
    });

    it('should move focus to the first row when rows arrive in an empty focused tree', async () => {
      const view = await render({ items: [] });
      act(() => view.getRoot().focus());
      expect(view.getRoot()).toHaveFocus();

      await view.setItems([{ value: '1' }, { value: '2' }]);
      await flushFrame();

      expect(view.getFocusedValue()).toBe('1');
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown' });
      expect(view.getFocusedValue()).toBe('2');
    });
  });

  describe('tree root focus behavior', () => {
    it('should focus the first selected item when the tree root receives focus', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }],
        selectedValue: '2',
      });

      fireEvent.focus(view.getRoot());
      expect(view.getFocusedValue()).toBe('2');
    });

    it('should focus the first item when the tree root receives focus and no item is selected', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }],
      });

      fireEvent.focus(view.getRoot());
      expect(view.getFocusedValue()).toBe('1');
    });
  });
});
