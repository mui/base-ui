import { describe, it, expect, vi, onTestFinished } from 'vitest';
import * as React from 'react';
import { act, fireEvent, screen, within } from '@mui/internal-test-utils';
import { isJSDOM } from '#test-utils';
import { describeTree } from '#test-utils/describeTree';
import { DirectionProvider } from '../../direction-provider';
import { TYPEAHEAD_RESET_MS } from '../../internals/constants';
import { selectors } from '../store/selectors';
import { Tree } from '..';

// The focus-only gesture is Option+Arrow on macOS, which TreeRoot.mac.test.tsx covers.
vi.mock('@base-ui/utils/platform', async () => {
  const actual =
    await vi.importActual<typeof import('@base-ui/utils/platform')>('@base-ui/utils/platform');
  return { platform: { ...actual.platform, os: { ...actual.platform.os, mac: false } } };
});

// Call under fake timers, which the shared test setup restores after each test.
function waitForSearchReset() {
  act(() => {
    vi.advanceTimersByTime(TYPEAHEAD_RESET_MS);
  });
}

describeTree('TreeRoot - Keyboard', ({ render, renderElement, parts }) => {
  it('should not highlight a row or move focus with the arrow keys when the root is disabled', async () => {
    const view = await render({
      items: [{ value: '1' }, { value: '2' }],
      disabled: true,
      itemFocusableWhenDisabled: true,
    });
    act(() => view.getItemRoot('1').focus());
    fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown' });

    expect(view.getItemRoot('1')).toHaveFocus();
    expect(view.getItemRoot('1')).not.toHaveAttribute('data-highlighted');
  });

  describe('Navigation (focus and expansion)', () => {
    describe('key: ArrowDown', () => {
      it('should move the focus to a sibling item', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown' });
        expect(view.getFocusedValue()).toBe('2');
      });

      it('should move the focus to a child item', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
          defaultExpandedValue: ['1'],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown' });
        expect(view.getFocusedValue()).toBe('1.1');
      });

      it('should move the focus to a child item with a dynamic tree', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
          defaultExpandedValue: ['1'],
        });

        await view.setItems([{ value: '2' }]);
        await view.setItems([{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }]);
        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown' });
        expect(view.getFocusedValue()).toBe('1.1');
      });

      it("should move the focus to a parent's sibling", async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }, { value: '2' }] }],
          defaultExpandedValue: ['1'],
        });

        act(() => {
          view.getItemRoot('1.1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1.1'), { key: 'ArrowDown' });
        expect(view.getFocusedValue()).toBe('2');
      });

      it('should skip disabled items', async () => {
        const view = await render({
          itemFocusableWhenDisabled: false,
          items: [{ value: '1' }, { value: '2', disabled: true }, { value: '3' }],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown' });
        expect(view.getFocusedValue()).toBe('3');
      });

      it('should not skip disabled items if itemFocusableWhenDisabled={true}', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2', disabled: true }, { value: '3' }],
          itemFocusableWhenDisabled: true,
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown' });
        expect(view.getFocusedValue()).toBe('2');
      });

      it('should skip the rows of an expanded disabled item at once', async () => {
        const children = Array.from({ length: 200 }, (_, index) => ({ value: `2.${index}` }));
        const view = await render({
          itemFocusableWhenDisabled: false,
          items: [{ value: '1' }, { value: '2', disabled: true, children }, { value: '3' }],
          defaultExpandedValue: ['2'],
        });
        const canItemBeFocused = vi.spyOn(selectors, 'canItemBeFocused');

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown' });
        expect(view.getFocusedValue()).toBe('3');
        fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp' });
        expect(view.getFocusedValue()).toBe('1');

        expect(canItemBeFocused.mock.calls.length).toBeLessThan(children.length);
        canItemBeFocused.mockRestore();
      });

      it('should not move the focus when the last item is focused', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }],
        });

        act(() => {
          view.getItemRoot('2').focus();
        });
        expect(fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown' })).toBe(false);
        expect(view.getFocusedValue()).toBe('2');
      });
    });

    describe('key: ArrowUp', () => {
      it('should move the focus to a sibling item', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }],
        });

        act(() => {
          view.getItemRoot('2').focus();
        });
        fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowUp' });
        expect(view.getFocusedValue()).toBe('1');
      });

      it('should move the focus to a parent', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
          defaultExpandedValue: ['1'],
        });

        act(() => {
          view.getItemRoot('1.1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1.1'), { key: 'ArrowUp' });
        expect(view.getFocusedValue()).toBe('1');
      });

      it("should move the focus to a sibling's child", async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
          defaultExpandedValue: ['1'],
        });

        act(() => {
          view.getItemRoot('2').focus();
        });
        fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowUp' });
        expect(view.getFocusedValue()).toBe('1.1');
      });

      it('should move the focus to the last visible and enabled descendant of the previous sibling', async () => {
        const view = await render({
          items: [
            {
              value: '1',
              children: [
                { value: '1-1' },
                {
                  value: '1-2',
                  children: [{ value: '1-2-1' }, { value: '1-2-2' }, { value: '1-2-3' }],
                },
              ],
            },
            { value: '2' },
          ],
          defaultExpandedValue: ['1', '1-2'],
        });

        act(() => {
          view.getItemRoot('2').focus();
        });
        fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowUp' });
        expect(view.getFocusedValue()).toBe('1-2-3');
      });

      it('should move the focus to the last visible descendant of the previous sibling, skipping disabled items', async () => {
        const view = await render({
          itemFocusableWhenDisabled: false,
          items: [
            {
              value: '1',
              children: [
                { value: '1-1' },
                {
                  value: '1-2',
                  children: [
                    { value: '1-2-1' },
                    { value: '1-2-2' },
                    { value: '1-2-3', disabled: true },
                  ],
                },
              ],
            },
            { value: '2' },
          ],
          defaultExpandedValue: ['1', '1-2'],
        });

        act(() => {
          view.getItemRoot('2').focus();
        });
        fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowUp' });
        expect(view.getFocusedValue()).toBe('1-2-2');
      });

      it('should skip disabled items', async () => {
        const view = await render({
          itemFocusableWhenDisabled: false,
          items: [{ value: '1' }, { value: '2', disabled: true }, { value: '3' }],
        });

        act(() => {
          view.getItemRoot('3').focus();
        });
        fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp' });
        expect(view.getFocusedValue()).toBe('1');
      });

      it('should not skip disabled items if itemFocusableWhenDisabled={true}', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2', disabled: true }, { value: '3' }],
          itemFocusableWhenDisabled: true,
        });

        act(() => {
          view.getItemRoot('3').focus();
        });
        fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp' });
        expect(view.getFocusedValue()).toBe('2');
      });

      it('should not move the focus when the first item is focused', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        expect(fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowUp' })).toBe(false);
        expect(view.getFocusedValue()).toBe('1');
      });
    });

    describe('key: Ctrl/Cmd + ArrowDown', () => {
      it.each([
        { name: 'Ctrl', multiple: false, modifiers: { ctrlKey: true } },
        { name: 'Cmd', multiple: true, modifiers: { metaKey: true } },
        { name: 'Ctrl+Shift', multiple: true, modifiers: { ctrlKey: true, shiftKey: true } },
        { name: 'Ctrl+Shift', multiple: 'opt-in', modifiers: { ctrlKey: true, shiftKey: true } },
        { name: 'Ctrl+Alt', multiple: 'opt-in', modifiers: { ctrlKey: true, altKey: true } },
      ] as const)(
        'leaves $name+ArrowDown to the browser with multiple=$multiple',
        async ({ multiple, modifiers }) => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }],
            multiple,
            defaultSelectedValue: multiple ? ['1'] : '1',
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          const notPrevented = fireEvent.keyDown(view.getItemRoot('1'), {
            key: 'ArrowDown',
            ...modifiers,
          });

          expect(notPrevented).toBe(true);
          expect(view.getFocusedValue()).toBe('1');
          expect(view.getSelectedTreeItems()).toEqual(['1']);
        },
      );
    });

    describe('key: ArrowRight', () => {
      it('should open the item and not move the focus if the focus is on a closed item', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowRight' });
        expect(view.isItemExpanded('1')).toBe(true);
        expect(view.getFocusedValue()).toBe('1');
      });

      it('should not change focus if ctrl is pressed', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
          defaultExpandedValue: ['1'],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowRight', ctrlKey: true });
        expect(view.getFocusedValue()).toBe('1');
      });

      it('should move the focus to the first child if the focus is on an open item', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
          defaultExpandedValue: ['1'],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowRight' });
        expect(view.getFocusedValue()).toBe('1.1');
      });

      it('should not move to a sibling when an expanded item has no focusable child', async () => {
        const view = await render({
          itemFocusableWhenDisabled: false,
          items: [{ value: '1', children: [{ value: '1.1', disabled: true }] }, { value: '2' }],
          defaultExpandedValue: ['1'],
        });

        act(() => view.getItemRoot('1').focus());
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowRight' });

        expect(view.getItemRoot('1')).toHaveFocus();
      });

      it('should do nothing if the focus is on a leaf', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
          defaultExpandedValue: ['1'],
        });

        act(() => {
          view.getItemRoot('1.1').focus();
        });
        expect(fireEvent.keyDown(view.getItemRoot('1.1'), { key: 'ArrowRight' })).toBe(false);
        expect(view.getFocusedValue()).toBe('1.1');
      });

      it('should not expand an item with children if it is collapsed but disabled even if itemFocusableWhenDisabled={true}', async () => {
        const view = await render({
          items: [{ value: '1', disabled: true, children: [{ value: '1.1' }] }],
          itemFocusableWhenDisabled: true,
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowRight' });
        expect(view.isItemExpanded('1')).toBe(false);
      });
    });

    describe('key: ArrowLeft', () => {
      it('should close the item if the focus is on an open item', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
          defaultExpandedValue: ['1'],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        expect(fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowLeft' })).toBe(false);
        expect(view.isItemExpanded('1')).toBe(false);
      });

      it('should not change focus if ctrl is pressed', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
          defaultExpandedValue: ['1'],
        });

        act(() => {
          view.getItemRoot('1.1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1.1'), { key: 'ArrowLeft', ctrlKey: true });
        expect(view.getFocusedValue()).toBe('1.1');
      });

      it("should move focus to the item's parent if the focus is on a child item that is a leaf", async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
          defaultExpandedValue: ['1'],
        });

        act(() => {
          view.getItemRoot('1.1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1.1'), { key: 'ArrowLeft' });
        expect(view.getFocusedValue()).toBe('1');
        expect(view.isItemExpanded('1')).toBe(true);
      });

      it("should move the focus to the item's parent if the focus is on a child item that is closed", async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1', children: [{ value: '1.1.1' }] }] }],
          defaultExpandedValue: ['1'],
        });

        act(() => {
          view.getItemRoot('1.1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1.1'), { key: 'ArrowLeft' });
        expect(view.getFocusedValue()).toBe('1');
        expect(view.isItemExpanded('1')).toBe(true);
      });

      it('should do nothing if the focus is on a root item that is closed', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowLeft' });
        expect(view.getFocusedValue()).toBe('1');
        expect(view.isItemExpanded('1')).toBe(false);
      });

      it('should do nothing if the focus is on a root item that is a leaf', async () => {
        const view = await render({
          items: [{ value: '1' }],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        expect(fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowLeft' })).toBe(false);
        expect(view.getFocusedValue()).toBe('1');
      });

      it('should not collapse an expanded item with children when it is disabled, even if itemFocusableWhenDisabled={true}', async () => {
        const view = await render({
          items: [{ value: '1', disabled: true, children: [{ value: '1.1' }] }],
          defaultExpandedValue: ['1'],
          itemFocusableWhenDisabled: true,
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowLeft' });
        expect(view.isItemExpanded('1')).toBe(true);
      });
    });

    describe('key: Home', () => {
      it('should move the focus to the first item in the tree', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
        });

        act(() => {
          view.getItemRoot('4').focus();
        });
        fireEvent.keyDown(view.getItemRoot('4'), { key: 'Home' });
        expect(view.getFocusedValue()).toBe('1');
      });
    });

    describe('key: End', () => {
      it('should move the focus to the last item in the tree when the last item is not expanded', async () => {
        const view = await render({
          items: [
            { value: '1' },
            { value: '2' },
            { value: '3' },
            { value: '4', children: [{ value: '4.1' }, { value: '4.2' }] },
          ],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'End' });
        expect(view.getFocusedValue()).toBe('4');
      });

      it('should move the focus to the last item in the tree when the last item is expanded', async () => {
        const view = await render({
          items: [
            { value: '1' },
            { value: '2' },
            { value: '3' },
            { value: '4', children: [{ value: '4.1', children: [{ value: '4.1.1' }] }] },
          ],
          defaultExpandedValue: ['4', '4.1'],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'End' });
        expect(view.getFocusedValue()).toBe('4.1.1');
      });
    });

    describe('key: PageDown', () => {
      it.skipIf(isJSDOM)(
        'should move the focus by the rows the window shows when the page scrolls through the body',
        async () => {
          const ROW_HEIGHT = 20;
          const items: Tree.DefaultItem[] = Array.from({ length: 200 }, (_, index) => ({
            value: String(index),
            label: String(index),
          }));
          // The body's overflow applies to the window, so the page scrolls and the body doesn't.
          document.body.style.overflowY = 'scroll';
          onTestFinished(() => {
            document.body.style.overflowY = '';
          });
          const view = await renderElement(
            <parts.Root defaultItems={items}>
              <parts.List>
                {(item: Tree.DefaultItem) => (
                  <parts.Item
                    value={item.value}
                    style={{ height: ROW_HEIGHT, boxSizing: 'border-box', margin: 0 }}
                  >
                    {item.value}
                  </parts.Item>
                )}
              </parts.List>
            </parts.Root>,
          );

          act(() => {
            view.getItemRoot('0').focus();
          });
          fireEvent.keyDown(view.getItemRoot('0'), { key: 'PageDown' });

          const rowsPerPage = Math.floor(document.documentElement.clientHeight / ROW_HEIGHT);
          expect(view.getFocusedValue()).toBe(String(rowsPerPage));
        },
      );
    });

    describe('key: * (asterisk)', () => {
      it('should expand all items that are at the same level as the current item (level = 1)', async () => {
        const view = await render({
          items: [
            { value: '1', children: [{ value: '1.1' }] },
            { value: '2', children: [{ value: '2.1' }] },
            { value: '3', children: [{ value: '3.1', children: [{ value: '3.1.1' }] }] },
            { value: '4' },
          ],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });

        expect(view.isItemExpanded('1')).toBe(false);
        expect(view.isItemExpanded('2')).toBe(false);
        expect(view.isItemExpanded('3')).toBe(false);

        fireEvent.keyDown(view.getItemRoot('1'), { key: '*' });
        expect(view.isItemExpanded('1')).toBe(true);
        expect(view.isItemExpanded('2')).toBe(true);
        expect(view.isItemExpanded('3')).toBe(true);
        expect(view.isItemExpanded('3.1')).toBe(false);
      });

      it('should expand all items that are at the same level as the current item (level = 2)', async () => {
        const view = await render({
          items: [
            { value: '1', children: [{ value: '1.1' }] },
            { value: '2', children: [{ value: '2.1' }] },
            {
              value: '3',
              children: [
                {
                  value: '3.1',
                  children: [
                    { value: '3.1.1' },
                    { value: '3.1.2', children: [{ value: '3.1.2.1' }] },
                  ],
                },
              ],
            },
            { value: '4' },
          ],
          defaultExpandedValue: ['3'],
        });

        act(() => {
          view.getItemRoot('3.1').focus();
        });

        expect(view.isItemExpanded('1')).toBe(false);
        expect(view.isItemExpanded('2')).toBe(false);
        expect(view.isItemExpanded('3')).toBe(true);
        expect(view.isItemExpanded('3.1')).toBe(false);

        fireEvent.keyDown(view.getItemRoot('3.1'), { key: '*' });
        expect(view.isItemExpanded('1')).toBe(false);
        expect(view.isItemExpanded('2')).toBe(false);
        expect(view.isItemExpanded('3')).toBe(true);
        expect(view.isItemExpanded('3.1')).toBe(true);
        expect(view.isItemExpanded('3.1.2')).toBe(false);
      });
    });

    describe('key: Enter', () => {
      it('should expand an item with children if it is collapsed', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'Enter' });
        expect(view.isItemExpanded('1')).toBe(true);
      });

      it('should collapse an item with children if it is expanded', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
          defaultExpandedValue: ['1'],
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'Enter' });
        expect(view.isItemExpanded('1')).toBe(false);
      });

      it('should not expand an item with children if it is collapsed but disabled even if itemFocusableWhenDisabled={true}', async () => {
        const view = await render({
          items: [{ value: '1', disabled: true, children: [{ value: '1.1' }] }],
          itemFocusableWhenDisabled: true,
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'Enter' });
        expect(view.isItemExpanded('1')).toBe(false);
      });
    });

    it.each([
      { name: 'Arrow Right', key: 'ArrowRight', defaultExpandedValue: [] },
      { name: 'Arrow Left', key: 'ArrowLeft', defaultExpandedValue: ['1'] },
      { name: '*', key: '*', defaultExpandedValue: [] },
    ])(
      'should report the expansion with $name as list navigation',
      async ({ key, defaultExpandedValue }) => {
        const onExpandedValueChange = vi.fn();
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
          defaultExpandedValue,
          onExpandedValueChange,
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key });

        expect(onExpandedValueChange).toHaveBeenCalledTimes(1);
        expect(onExpandedValueChange.mock.calls[0][1].reason).toBe('list-navigation');
      },
    );
  });

  describe('Selection', () => {
    describe('single selection', () => {
      describe('key: Space', () => {
        it('should select the focused item when Space is pressed', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }],
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: ' ' });
          expect(view.isItemSelected('1')).toBe(true);
        });

        it('should keep the focused item selected when Space is pressed', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }],
            defaultSelectedValue: ['1'],
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: ' ' });
          expect(view.isItemSelected('1')).toBe(true);
        });

        it('should select the focused item without expanding it when Space is pressed (expandOnClick)', async () => {
          const view = await render({
            items: [{ value: '1', children: [{ value: '1.1' }] }],
            expandOnClick: true,
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: ' ' });

          expect(view.isItemSelected('1')).toBe(true);
          expect(view.isItemExpanded('1')).toBe(false);
        });

        it('should not select the focused item when Space is pressed and the item is disabled even if itemFocusableWhenDisabled={true}', async () => {
          const view = await render({
            items: [{ value: '1', disabled: true }, { value: '2' }],
            itemFocusableWhenDisabled: true,
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: ' ' });
          expect(view.isItemSelected('1')).toBe(false);
        });
      });

      describe('key: Enter', () => {
        it('should select the focused item when Enter is pressed', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }],
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: 'Enter' });
          expect(view.isItemSelected('1')).toBe(true);
        });

        it('should not un-select the focused item when Enter is pressed', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }],
            defaultSelectedValue: ['1'],
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: 'Enter' });
          expect(view.isItemSelected('1')).toBe(true);
        });

        it('should not select the focused item when Enter is pressed and the item is disabled even if itemFocusableWhenDisabled={true}', async () => {
          const view = await render({
            items: [{ value: '1', disabled: true }, { value: '2' }],
            itemFocusableWhenDisabled: true,
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: 'Enter' });
          expect(view.isItemSelected('1')).toBe(false);
        });
      });

      describe('key: Ctrl + A', () => {
        it('should not select all items when Ctrl + A is pressed in single selection mode', async () => {
          const onSelectedValueChange = vi.fn();
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
            multiple: false,
            onSelectedValueChange,
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), {
            key: 'a',
            keyCode: 65,
            ctrlKey: true,
          });

          expect(onSelectedValueChange).not.toHaveBeenCalled();
          expect(view.getSelectedTreeItems()).toEqual([]);
        });
      });

      describe('key: Shift + Arrow', () => {
        it('should not range-select on Shift+ArrowDown in single selection mode', async () => {
          const onSelectedValueChange = vi.fn();
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
            multiple: false,
            defaultSelectedValue: '1',
            onSelectedValueChange,
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown', shiftKey: true });

          expect(view.getFocusedValue()).toBe('2');
          expect(onSelectedValueChange).not.toHaveBeenCalled();
          expect(view.getSelectedTreeItems()).toEqual(['1']);
        });

        it('should not range-select on Shift+ArrowUp in single selection mode', async () => {
          const onSelectedValueChange = vi.fn();
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
            multiple: false,
            defaultSelectedValue: '3',
            onSelectedValueChange,
          });

          act(() => {
            view.getItemRoot('3').focus();
          });
          fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp', shiftKey: true });

          expect(view.getFocusedValue()).toBe('2');
          expect(onSelectedValueChange).not.toHaveBeenCalled();
          expect(view.getSelectedTreeItems()).toEqual(['3']);
        });
      });
    });

    it.each([' ', 'Enter'])(
      'should report the selection of a row with %j as an item press',
      async (key) => {
        const onSelectedValueChange = vi.fn();
        const view = await render({
          items: [{ value: '1' }, { value: '2' }],
          onSelectedValueChange,
        });

        act(() => {
          view.getItemRoot('2').focus();
        });
        fireEvent.keyDown(view.getItemRoot('2'), { key });
        expect(onSelectedValueChange.mock.calls.at(-1)![1].reason).toBe('item-press');
      },
    );

    it('should report the expansion of a row with Enter as an item press', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
        onExpandedValueChange,
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'Enter' });
      expect(onExpandedValueChange.mock.calls.at(-1)![1].reason).toBe('item-press');
    });

    it.each([
      { name: 'Arrow Down', multiple: false, key: 'ArrowDown' },
      { name: 'End', multiple: 'opt-in', key: 'End' },
      { name: 'Shift+Arrow Down', multiple: true, key: 'ArrowDown', shiftKey: true },
      { name: 'Ctrl+Shift+End', multiple: true, key: 'End', ctrlKey: true, shiftKey: true },
      { name: 'Ctrl+A', multiple: true, key: 'a', ctrlKey: true },
    ])(
      'reports $name as list navigation with activateOnFocus',
      async ({ multiple, key, shiftKey = false, ctrlKey = false }) => {
        const onSelectedValueChange = vi.fn();
        const view = await render({
          items: [{ value: '1' }, { value: '2' }, { value: '3' }],
          multiple,
          activateOnFocus: true,
          onSelectedValueChange,
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        fireEvent.keyDown(view.getItemRoot('1'), { key, shiftKey, ctrlKey });

        expect(onSelectedValueChange).toHaveBeenCalledTimes(1);
        expect(onSelectedValueChange.mock.calls[0][1].reason).toBe('list-navigation');
      },
    );

    describe('multi selection', () => {
      describe('key: Space', () => {
        it('should not re-toggle selection on auto-repeated Space (held key)', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }],
            multiple: true,
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: ' ' });
          expect(view.isItemSelected('1')).toBe(true);
          fireEvent.keyDown(view.getItemRoot('1'), { key: ' ', repeat: true });
          expect(view.isItemSelected('1')).toBe(true);
          fireEvent.keyDown(view.getItemRoot('1'), { key: ' ', repeat: true });
          expect(view.isItemSelected('1')).toBe(true);
        });

        it('should select the focused item without un-selecting the other selected items when Space is pressed', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }],
            multiple: true,
            defaultSelectedValue: ['1'],
          });

          act(() => {
            view.getItemRoot('2').focus();
          });
          fireEvent.keyDown(view.getItemRoot('2'), { key: ' ' });
          expect(view.getSelectedTreeItems()).toEqual(['1', '2']);
        });

        it('should un-select the focused item when Space is pressed', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }],
            multiple: true,
            defaultSelectedValue: ['1', '2'],
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: ' ' });
          expect(view.getSelectedTreeItems()).toEqual(['2']);
        });

        it('should select the focused item without un-selecting the other selected items when Space is pressed while holding Ctrl', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }],
            multiple: 'opt-in',
            defaultSelectedValue: ['1'],
          });

          act(() => {
            view.getItemRoot('2').focus();
          });
          fireEvent.keyDown(view.getItemRoot('2'), { key: ' ', ctrlKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '2']);
        });

        it('should un-select the focused item when Space is pressed while holding Ctrl', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }],
            multiple: 'opt-in',
            defaultSelectedValue: ['1', '2'],
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: ' ', ctrlKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['2']);
        });

        it('should not select the focused item when Space is pressed and the item is disabled even if itemFocusableWhenDisabled={true}', async () => {
          const view = await render({
            items: [{ value: '1', disabled: true }, { value: '2' }],
            multiple: 'opt-in',
            itemFocusableWhenDisabled: true,
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: ' ' });
          expect(view.getSelectedTreeItems()).toEqual([]);
        });

        it('should expand the selection range when Space is pressed while holding Shift', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3' }],
            multiple: 'opt-in',
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: ' ' });
          expect(view.getSelectedTreeItems()).toEqual(['1']);

          act(() => {
            view.getItemRoot('3').focus();
          });
          fireEvent.keyDown(view.getItemRoot('3'), { key: ' ', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '2', '3']);
        });

        it.each([
          {
            name: 'adds the range from the anchor to the selection with `multiple`',
            multiple: true as const,
            toggle: {},
            expected: ['1', '3', '4', '5'],
          },
          {
            name: 'replaces the selection with the range from the anchor with `multiple="opt-in"`',
            multiple: 'opt-in' as const,
            toggle: { ctrlKey: true },
            expected: ['3', '4', '5'],
          },
        ])(
          '$name when Space is pressed while holding Shift',
          async ({ multiple, toggle, expected }) => {
            const view = await render({
              items: [
                { value: '1' },
                { value: '2' },
                { value: '3' },
                { value: '4' },
                { value: '5' },
              ],
              multiple,
            });

            act(() => view.getItemRoot('1').focus());
            fireEvent.keyDown(view.getItemRoot('1'), { key: ' ', ...toggle });
            act(() => view.getItemRoot('3').focus());
            fireEvent.keyDown(view.getItemRoot('3'), { key: ' ', ...toggle });
            act(() => view.getItemRoot('5').focus());
            expect(view.getSelectedTreeItems()).toEqual(['1', '3']);

            fireEvent.keyDown(view.getItemRoot('5'), { key: ' ', shiftKey: true });
            expect(view.getSelectedTreeItems()).toEqual(expected);
          },
        );
      });

      describe('key: ArrowDown', () => {
        it.each([
          {
            name: 'adds the range to the items selected one by one with `multiple`',
            multiple: true as const,
            // Ctrl+Arrow is left to the browser with `multiple`.
            modifiers: {},
            expected: ['1', '3', '5', '6'],
          },
          {
            name: 'replaces the selection with the range with `multiple="opt-in"`',
            multiple: 'opt-in' as const,
            // Ctrl toggles an item, and moves focus without moving the selection.
            modifiers: { ctrlKey: true },
            expected: ['5', '6'],
          },
        ])(
          '$name when ArrowDown is pressed while holding Shift',
          async ({ multiple, modifiers, expected }) => {
            const view = await render({
              items: [
                { value: '1' },
                { value: '2' },
                { value: '3' },
                { value: '4' },
                { value: '5' },
                { value: '6' },
              ],
              multiple,
            });

            act(() => view.getItemRoot('1').focus());
            fireEvent.keyDown(view.getItemRoot('1'), { key: ' ', ...modifiers });
            fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown', ...modifiers });
            fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown', ...modifiers });
            fireEvent.keyDown(view.getItemRoot('3'), { key: ' ', ...modifiers });
            fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowDown', ...modifiers });
            fireEvent.keyDown(view.getItemRoot('4'), { key: 'ArrowDown', ...modifiers });
            expect(view.getFocusedValue()).toBe('5');
            expect(view.getSelectedTreeItems()).toEqual(['1', '3']);

            fireEvent.keyDown(view.getItemRoot('5'), { key: 'ArrowDown', shiftKey: true });
            expect(view.getSelectedTreeItems()).toEqual(expected);
          },
        );

        it('shrinks the range back without deselecting the items selected before it when Shift+Arrow reverses with `multiple`', async () => {
          const view = await render({
            items: [
              { value: '1' },
              { value: '2' },
              { value: '3' },
              { value: '4' },
              { value: '5' },
              { value: '6' },
            ],
            multiple: true,
            defaultSelectedValue: ['1', '3'],
          });

          act(() => view.getItemRoot('5').focus());
          fireEvent.keyDown(view.getItemRoot('5'), { key: 'ArrowDown', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '3', '5', '6']);

          fireEvent.keyDown(view.getItemRoot('6'), { key: 'ArrowUp', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '3', '5']);
          fireEvent.keyDown(view.getItemRoot('5'), { key: 'ArrowUp', shiftKey: true });
          fireEvent.keyDown(view.getItemRoot('4'), { key: 'ArrowUp', shiftKey: true });
          fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '2', '3', '4', '5']);

          fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown', shiftKey: true });
          fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowDown', shiftKey: true });
          fireEvent.keyDown(view.getItemRoot('4'), { key: 'ArrowDown', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '3', '5']);
        });

        it.each([false, true])(
          'should start the range at the focused item after focus moved away from the clicked anchor, controlled=%s',
          async (controlled) => {
            const onSelectedValueChange = vi.fn();
            const view = await render({
              items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
              multiple: 'opt-in',
              selectedValue: controlled ? [] : undefined,
              onSelectedValueChange,
            });
            const accept = async () => {
              if (controlled) {
                await view.setProps({
                  selectedValue: onSelectedValueChange.mock.calls.at(-1)![0],
                });
              }
            };

            fireEvent.click(view.getItemRoot('1'));
            await accept();
            act(() => view.getItemRoot('1').focus());
            fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown' });
            fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown', shiftKey: true });
            await accept();

            expect(view.getSelectedTreeItems()).toEqual(['2', '3']);
          },
        );

        it('should start the next range at the focused item after a rejected range', async () => {
          const onSelectedValueChange = vi.fn((_value, details) => details.cancel());
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3' }],
            multiple: 'opt-in',
            selectedValue: ['1'],
            onSelectedValueChange,
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown', shiftKey: true });
          fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown', shiftKey: true });

          expect(onSelectedValueChange.mock.calls[0][0]).toEqual(['1', '2']);
          expect(onSelectedValueChange.mock.calls[1][0]).toEqual(['2', '3']);
          expect(view.getSelectedTreeItems()).toEqual(['1']);
        });

        it('should not un-select the item below the focused item when ArrowDown is pressed while holding Shift from a selected item', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
            multiple: 'opt-in',
            defaultSelectedValue: ['2', '3'],
          });

          act(() => {
            view.getItemRoot('2').focus();
          });
          fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['2', '3']);
        });

        it('should un-select the focused item when ArrowDown is pressed while holding Shift and the item below have been selected in the same range', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
            multiple: 'opt-in',
            defaultSelectedValue: ['3'],
          });

          act(() => {
            view.getItemRoot('3').focus();
          });
          fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['2', '3']);

          fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['3']);
        });

        it('should select the next non-disabled item when ArrowDown is pressed while holding Shift', async () => {
          const view = await render({
            itemFocusableWhenDisabled: false,
            items: [{ value: '1' }, { value: '2', disabled: true }, { value: '3' }],
            multiple: 'opt-in',
            defaultSelectedValue: ['1'],
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '3']);
        });

        it('should not select the next item when ArrowDown is pressed while holding Shift if the next item is disabled and itemFocusableWhenDisabled={true}', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2', disabled: true }, { value: '3' }],
            multiple: 'opt-in',
            itemFocusableWhenDisabled: true,
            defaultSelectedValue: ['1'],
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1']);
          expect(view.getFocusedValue()).toBe('2');
        });

        it('should select the next item when ArrowDown is pressed while holding Shift if the focused item is disabled and itemFocusableWhenDisabled={true}', async () => {
          const view = await render({
            items: [{ value: '1', disabled: true }, { value: '2' }, { value: '3' }],
            multiple: 'opt-in',
            itemFocusableWhenDisabled: true,
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['2']);
        });
      });

      describe('key: ArrowUp', () => {
        it('should not un-select the item above the focused item when ArrowUp is pressed while holding Shift from a selected item', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
            multiple: 'opt-in',
            defaultSelectedValue: ['2', '3'],
          });

          act(() => {
            view.getItemRoot('3').focus();
          });
          fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['2', '3']);
        });

        it('should un-select the focused item when ArrowUp is pressed while holding Shift and the item above have been selected in the same range', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
            multiple: 'opt-in',
            defaultSelectedValue: ['2'],
          });

          act(() => {
            view.getItemRoot('2').focus();
          });
          fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['2', '3']);

          fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['2']);
        });

        it('should select the next non-disabled item when ArrowUp is pressed while holding Shift', async () => {
          const view = await render({
            itemFocusableWhenDisabled: false,
            items: [{ value: '1' }, { value: '2', disabled: true }, { value: '3' }],
            multiple: 'opt-in',
            defaultSelectedValue: ['3'],
          });

          act(() => {
            view.getItemRoot('3').focus();
          });
          fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '3']);
        });

        it('should not select the next item when ArrowUp is pressed while holding Shift if the next item is disabled and itemFocusableWhenDisabled={true}', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2', disabled: true }, { value: '3' }],
            multiple: 'opt-in',
            itemFocusableWhenDisabled: true,
            defaultSelectedValue: ['3'],
          });

          act(() => {
            view.getItemRoot('3').focus();
          });
          fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['3']);
          expect(view.getFocusedValue()).toBe('2');
        });

        it('should select the previous item when ArrowUp is pressed while holding Shift if the focused item is disabled and itemFocusableWhenDisabled={true}', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3', disabled: true }],
            multiple: 'opt-in',
            itemFocusableWhenDisabled: true,
          });

          act(() => {
            view.getItemRoot('3').focus();
          });
          fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['2']);
        });

        it('keeps the last range when ArrowUp is pressed while holding Shift after a plain arrow key moved focus back to its start with `multiple`', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }, { value: '5' }],
            multiple: true,
            defaultSelectedValue: ['1'],
          });

          act(() => view.getItemRoot('3').focus());
          fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowDown', shiftKey: true });
          fireEvent.keyDown(view.getItemRoot('4'), { key: 'ArrowUp' });
          expect(view.getFocusedValue()).toBe('3');
          expect(view.getSelectedTreeItems()).toEqual(['1', '3', '4']);

          fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '2', '3', '4']);
        });
      });

      describe('key: Home', () => {
        it('should select the focused item and all the items above when Home is pressed while holding Shift + Ctrl', async () => {
          const view = await render({
            items: [
              { value: '1' },
              { value: '2', children: [{ value: '2.1' }] },
              { value: '3' },
              { value: '4' },
            ],
            multiple: 'opt-in',
            defaultExpandedValue: ['2'],
          });

          act(() => {
            view.getItemRoot('3').focus();
          });
          fireEvent.keyDown(view.getItemRoot('3'), {
            key: 'Home',
            shiftKey: true,
            ctrlKey: true,
          });
          expect(view.getSelectedTreeItems()).toEqual(['1', '2', '2.1', '3']);
        });

        it('should not select disabled items when Home is pressed while holding Shift + Ctrl', async () => {
          const view = await render({
            items: [
              { value: '1' },
              { value: '2', disabled: true, children: [{ value: '2.1' }] },
              { value: '3' },
              { value: '4' },
            ],
            multiple: 'opt-in',
            defaultExpandedValue: ['2'],
          });

          act(() => {
            view.getItemRoot('3').focus();
          });
          fireEvent.keyDown(view.getItemRoot('3'), {
            key: 'Home',
            shiftKey: true,
            ctrlKey: true,
          });
          expect(view.getSelectedTreeItems()).toEqual(['1', '3']);
        });

        it('should select the enabled items above a focused disabled item when Home is pressed while holding Shift + Ctrl', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3', disabled: true }, { value: '4' }],
            multiple: 'opt-in',
          });

          act(() => {
            view.getItemRoot('3').focus();
          });
          fireEvent.keyDown(view.getItemRoot('3'), {
            key: 'Home',
            shiftKey: true,
            ctrlKey: true,
          });
          expect(view.getSelectedTreeItems()).toEqual(['1', '2']);
        });
      });

      describe('key: End', () => {
        it('should select the focused item and all the items below when End is pressed while holding Shift + Ctrl', async () => {
          const view = await render({
            items: [
              { value: '1' },
              { value: '2', children: [{ value: '2.1' }] },
              { value: '3' },
              { value: '4' },
            ],
            multiple: 'opt-in',
            defaultExpandedValue: ['2'],
          });

          act(() => {
            view.getItemRoot('2').focus();
          });
          fireEvent.keyDown(view.getItemRoot('2'), {
            key: 'End',
            shiftKey: true,
            ctrlKey: true,
          });
          expect(view.getSelectedTreeItems()).toEqual(['2', '2.1', '3', '4']);
        });

        it('should not select disabled items when End is pressed while holding Shift + Ctrl', async () => {
          const view = await render({
            items: [
              { value: '1' },
              { value: '2' },
              { value: '3', disabled: true, children: [{ value: '3.1' }] },
              { value: '4' },
            ],
            multiple: 'opt-in',
            defaultExpandedValue: ['2'],
          });

          act(() => {
            view.getItemRoot('2').focus();
          });
          fireEvent.keyDown(view.getItemRoot('2'), {
            key: 'End',
            shiftKey: true,
            ctrlKey: true,
          });
          expect(view.getSelectedTreeItems()).toEqual(['2', '4']);
        });

        it('starts a range at the focused item that Shift+ArrowUp shrinks back when End is pressed while holding Shift + Ctrl with `multiple`', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }, { value: '5' }],
            multiple: true,
            defaultSelectedValue: ['1'],
          });

          act(() => view.getItemRoot('3').focus());
          fireEvent.keyDown(view.getItemRoot('3'), { key: 'End', shiftKey: true, ctrlKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '3', '4', '5']);

          fireEvent.keyDown(view.getItemRoot('5'), { key: 'ArrowUp', shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '3', '4']);
        });
      });

      describe('key: Ctrl + A', () => {
        it('should select all items when Ctrl + A is pressed', async () => {
          const onSelectedValueChange = vi.fn();
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
            multiple: 'opt-in',
            onSelectedValueChange,
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), {
            key: 'a',
            keyCode: 65,
            ctrlKey: true,
          });
          expect(view.getSelectedTreeItems()).toEqual(['1', '2', '3', '4']);
          expect(onSelectedValueChange.mock.calls.at(-1)![0]).toEqual(['1', '2', '3', '4']);
        });

        it.each([
          { name: 'selects all items on a layout without Latin letters', key: 'ф', selected: true },
          // AZERTY puts Q in the position of A.
          {
            name: 'leaves the selection on a layout that types a Latin letter',
            key: 'q',
            selected: false,
          },
        ])(
          '$name when Ctrl and the key in the position of A are pressed',
          async ({ key, selected }) => {
            const view = await render({
              items: [{ value: '1' }, { value: '2' }],
              multiple: 'opt-in',
            });

            act(() => {
              view.getItemRoot('1').focus();
            });
            fireEvent.keyDown(view.getItemRoot('1'), { key, code: 'KeyA', ctrlKey: true });
            expect(view.getSelectedTreeItems()).toEqual(selected ? ['1', '2'] : []);
          },
        );

        it('should not report a change when Ctrl + A is pressed and every item is already selected', async () => {
          const onSelectedValueChange = vi.fn();
          const view = await render({
            items: [{ value: '1' }, { value: '2', disabled: true }, { value: '3' }],
            multiple: 'opt-in',
            defaultSelectedValue: ['1', '3'],
            onSelectedValueChange,
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: 'a', ctrlKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '3']);
          expect(onSelectedValueChange).not.toHaveBeenCalled();
        });

        it('should keep the Shift range when select-all is canceled', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
            multiple: 'opt-in',
            onSelectedValueChange: (
              _value: unknown,
              eventDetails: { reason: string; cancel: () => void },
            ) => {
              if (eventDetails.reason === 'list-navigation') {
                eventDetails.cancel();
              }
            },
          });

          fireEvent.click(view.getItemRoot('1'));
          // A modifier press focuses the row on mousedown.
          fireEvent.mouseDown(view.getItemRoot('3'), { shiftKey: true });
          fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '2', '3']);
          fireEvent.keyDown(view.getItemRoot('3'), { key: 'a', ctrlKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '2', '3']);
          fireEvent.click(view.getItemRoot('2'), { shiftKey: true });

          expect(view.getSelectedTreeItems()).toEqual(['1', '2']);
        });

        it('should keep the state of disabled items when Ctrl + A is pressed', async () => {
          const onSelectedValueChange = vi.fn();
          const view = await render({
            items: [
              { value: '1' },
              { value: '2', disabled: true, children: [{ value: '2.1' }] },
              { value: '3' },
              { value: '4', disabled: true },
            ],
            multiple: 'opt-in',
            defaultSelectedValue: ['4'],
            onSelectedValueChange,
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), {
            key: 'a',
            keyCode: 65,
            ctrlKey: true,
          });
          expect(view.getSelectedTreeItems()).toEqual(['1', '3', '4']);
          expect(onSelectedValueChange.mock.calls.at(-1)![0]).toEqual(['1', '3', '4']);
        });
      });

      describe('key: Escape', () => {
        it('should keep the selection on Escape and leave the key to the containing UI', async () => {
          const onSelectedValueChange = vi.fn();
          const onDocumentKeyDown = vi.fn();
          const view = await render({
            items: [{ value: '1' }, { value: '2' }, { value: '3' }],
            multiple: 'opt-in',
            defaultSelectedValue: ['1', '3'],
            onSelectedValueChange,
          });
          document.addEventListener('keydown', onDocumentKeyDown);

          act(() => {
            view.getItemRoot('1').focus();
          });
          const notPrevented = fireEvent.keyDown(view.getItemRoot('1'), { key: 'Escape' });
          document.removeEventListener('keydown', onDocumentKeyDown);
          expect(notPrevented).toBe(true);
          expect(onDocumentKeyDown).toHaveBeenCalledTimes(1);
          expect(onSelectedValueChange).not.toHaveBeenCalled();
          expect(view.getSelectedTreeItems()).toEqual(['1', '3']);
        });
      });

      describe('key: Enter', () => {
        it('should select the focused item without un-selecting the other selected items when Enter is pressed', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }],
            multiple: true,
            defaultSelectedValue: ['1'],
          });

          act(() => {
            view.getItemRoot('2').focus();
          });
          fireEvent.keyDown(view.getItemRoot('2'), { key: 'Enter' });
          expect(view.getSelectedTreeItems()).toEqual(['1', '2']);
        });

        it('should un-select the focused item when Enter is pressed', async () => {
          const view = await render({
            items: [{ value: '1' }, { value: '2' }],
            multiple: true,
            defaultSelectedValue: ['1', '2'],
          });

          act(() => {
            view.getItemRoot('1').focus();
          });
          fireEvent.keyDown(view.getItemRoot('1'), { key: 'Enter' });
          expect(view.getSelectedTreeItems()).toEqual(['2']);
        });
      });
    });

    describe.each([
      { name: 'single selection', multiple: false },
      { name: 'multiple selection', multiple: true },
      { name: 'opt-in multiple selection', multiple: 'opt-in' },
    ] as const)('$name', ({ multiple }) => {
      it('keeps the selection on keyboard navigation until activateOnFocus is enabled', async () => {
        const onSelectedValueChange = vi.fn();
        const view = await render({
          items: [
            { value: '1', label: 'Alpha' },
            { value: '2', label: 'Beta' },
            { value: '3', label: 'Gamma' },
          ],
          multiple,
          defaultSelectedValue: multiple ? ['1', '3'] : '1',
          onSelectedValueChange,
        });

        act(() => view.getItemRoot('1').focus());
        await view.user.keyboard('{ArrowDown}{End}{Home}b');
        expect(view.getFocusedValue()).toBe('2');
        expect(view.getSelectedTreeItems()).toEqual(multiple ? ['1', '3'] : ['1']);
        expect(onSelectedValueChange).not.toHaveBeenCalled();

        await view.setProps({ activateOnFocus: true });
        expect(onSelectedValueChange).not.toHaveBeenCalled();
        await view.user.keyboard('{ArrowDown}{Home}{End}B');
        expect(view.getFocusedValue()).toBe('2');
        expect(view.getSelectedTreeItems()).toEqual(['2']);
        expect(onSelectedValueChange.mock.calls.map(([value]) => value)).toEqual(
          multiple ? [['3'], ['1'], ['3'], ['2']] : ['3', '1', '3', '2'],
        );
      });

      it('clears the selection once when navigating across disabled items with activateOnFocus', async () => {
        const onSelectedValueChange = vi.fn();
        const view = await render({
          items: [
            { value: '1', label: 'Alpha' },
            { value: '2', label: 'Beta', disabled: true },
            { value: '3', label: 'Gamma', disabled: true },
            { value: '4', label: 'Delta' },
          ],
          multiple,
          activateOnFocus: true,
          defaultSelectedValue: multiple ? ['1', '4'] : '1',
          onSelectedValueChange,
        });

        act(() => view.getItemRoot('1').focus());
        expect(view.getSelectedTreeItems()).toEqual(multiple ? ['1', '4'] : ['1']);
        await view.user.keyboard('b');
        expect(view.getFocusedValue()).toBe('2');
        expect(view.getSelectedTreeItems()).toEqual([]);
        expect(onSelectedValueChange).toHaveBeenCalledWith(
          multiple ? [] : null,
          expect.objectContaining({ reason: 'list-navigation' }),
        );

        await view.user.keyboard('{ArrowDown}');
        expect(view.getFocusedValue()).toBe('3');
        expect(onSelectedValueChange).toHaveBeenCalledTimes(1);

        await view.user.keyboard('{ArrowDown}');
        expect(view.getSelectedTreeItems()).toEqual(['4']);
      });
    });

    it('keeps the selection when Home leaves focus on the same item with activateOnFocus', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }],
        activateOnFocus: true,
        defaultSelectedValue: '2',
      });
      act(() => view.actionsRef.current!.focusItem('1'));
      expect(view.getItemRoot('1')).toHaveFocus();
      expect(view.getSelectedTreeItems()).toEqual(['2']);

      await view.user.keyboard('{Home}');
      expect(view.getItemRoot('1')).toHaveFocus();
      expect(view.getSelectedTreeItems()).toEqual(['2']);
    });

    it.each([
      { name: 'Ctrl', modifier: { ctrlKey: true }, multiple: true },
      { name: 'Cmd', modifier: { metaKey: true }, multiple: 'opt-in' },
    ])(
      'moves only focus on $name+ArrowDown with multiple=$multiple and activateOnFocus',
      async ({ modifier, multiple }) => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }, { value: '3' }],
          multiple,
          activateOnFocus: true,
          defaultSelectedValue: ['1'],
        });

        act(() => view.getItemRoot('1').focus());
        fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown', ...modifier });
        expect(view.getFocusedValue()).toBe('2');
        expect(view.getSelectedTreeItems()).toEqual(['1']);

        fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown' });
        expect(view.getSelectedTreeItems()).toEqual(['3']);
      },
    );

    describe('opt-in multiple selection', () => {
      it('adds a checkbox range with Ctrl+Shift+Space', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }, { value: '3' }],
          multiple: 'opt-in',
          checkboxSelection: true,
        });
        await view.user.click(view.getItemRoot('1'));
        await view.user.click(view.getItemRoot('2'));
        fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown' });
        expect(view.getFocusedValue()).toBe('3');
        expect(view.getSelectedTreeItems()).toEqual(['1', '2']);
        fireEvent.keyDown(view.getItemRoot('3'), { key: ' ', ctrlKey: true, shiftKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['1', '2', '3']);
      });

      it.each([
        { name: 'Space', key: ' ' },
        { name: 'Enter', key: 'Enter' },
      ])('makes the focused item the only selected item on $name', async ({ key }) => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }],
          multiple: 'opt-in',
          defaultSelectedValue: ['1'],
        });

        act(() => {
          view.getItemRoot('2').focus();
        });
        fireEvent.keyDown(view.getItemRoot('2'), { key });

        expect(view.getSelectedTreeItems()).toEqual(['2']);
      });
    });
  });

  describe('Type-ahead', () => {
    it.each([
      { name: 'lowercase', labels: ['one', 'two', 'three', 'four'] },
      { name: 'capitalized', labels: ['One', 'Two', 'Three', 'Four'] },
    ])(
      'should move the focus to the next item with a $name label that starts with the typed character',
      async ({ labels }) => {
        const view = await render({
          items: labels.map((label, index) => ({ value: String(index + 1), label })),
        });

        act(() => {
          view.getItemRoot('1').focus();
        });
        expect(view.getFocusedValue()).toBe('1');

        vi.useFakeTimers();
        fireEvent.keyDown(view.getItemRoot('1'), { key: 't' });
        expect(view.getFocusedValue()).toBe('2');

        waitForSearchReset();
        fireEvent.keyDown(view.getItemRoot('2'), { key: 'f' });
        expect(view.getFocusedValue()).toBe('4');

        fireEvent.keyDown(view.getItemRoot('4'), { key: 'o' });
        expect(view.getFocusedValue()).toBe('4');

        waitForSearchReset();
        fireEvent.keyDown(view.getItemRoot('4'), { key: 'o' });
        expect(view.getFocusedValue()).toBe('1');
      },
    );

    it('should move to the next item in the displayed order when typing the same starting character', async () => {
      const view = await render({
        items: [
          { value: 'A1' },
          { value: 'B1' },
          { value: 'A2' },
          { value: 'B3' },
          { value: 'B2' },
        ],
      });

      act(() => {
        view.getItemRoot('A1').focus();
      });
      expect(view.getFocusedValue()).toBe('A1');

      fireEvent.keyDown(view.getItemRoot('A1'), { key: 'b' });
      expect(view.getFocusedValue()).toBe('B1');

      fireEvent.keyDown(view.getItemRoot('B1'), { key: 'b' });
      expect(view.getFocusedValue()).toBe('B3');

      fireEvent.keyDown(view.getItemRoot('B3'), { key: 'b' });
      expect(view.getFocusedValue()).toBe('B2');

      fireEvent.keyDown(view.getItemRoot('B2'), { key: 'b' });
      expect(view.getFocusedValue()).toBe('B1');
    });

    it('should type a space as part of a multi-word label', async () => {
      const view = await render({
        multiple: true,
        items: [
          { value: '1', label: 'Documents' },
          { value: '2', label: 'New' },
          { value: '3', label: 'New Folder' },
        ],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });

      fireEvent.keyDown(view.getItemRoot('1'), { key: 'n' });
      fireEvent.keyDown(view.getItemRoot('2'), { key: 'e' });
      fireEvent.keyDown(view.getItemRoot('2'), { key: 'w' });
      expect(view.getFocusedValue()).toBe('2');
      fireEvent.keyDown(view.getItemRoot('2'), { key: ' ' });
      expect(view.getFocusedValue()).toBe('3');
      fireEvent.keyDown(view.getItemRoot('3'), { key: 'f' });
      expect(view.getFocusedValue()).toBe('3');
      expect(view.getSelectedTreeItems()).toEqual([]);
    });

    it('should select with Space when no label continues the query with a space', async () => {
      const view = await render({
        multiple: true,
        items: [
          { value: '1', label: 'Documents' },
          { value: '2', label: 'New' },
          { value: '3', label: 'Folder' },
        ],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'n' });
      expect(view.getFocusedValue()).toBe('2');

      fireEvent.keyDown(view.getItemRoot('2'), { key: ' ' });
      expect(view.getSelectedTreeItems()).toEqual(['2']);
      expect(view.getFocusedValue()).toBe('2');

      // Without a new search, "nf" would match nothing.
      fireEvent.keyDown(view.getItemRoot('2'), { key: 'f' });
      expect(view.getFocusedValue()).toBe('3');
    });

    it('should select with Space once an arrow key moved focus during a query', async () => {
      const view = await render({
        items: [
          { value: '1', label: 'Alpha' },
          { value: '2', label: 'Beta' },
          { value: '3', label: 'Charlie' },
        ],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'b' });
      expect(view.getFocusedValue()).toBe('2');
      fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown' });
      expect(view.getFocusedValue()).toBe('3');

      fireEvent.keyDown(view.getItemRoot('3'), { key: ' ' });
      expect(view.getSelectedTreeItems()).toEqual(['3']);
    });

    it('should select with Space once a press on another row moved focus during a query', async () => {
      const view = await render({
        items: [
          { value: '1', label: 'Alpha', children: [{ value: '1.1', label: 'Alpha one' }] },
          { value: '2', label: 'Beta' },
        ],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'b' });
      expect(view.getFocusedValue()).toBe('2');
      await view.user.click(view.getItemExpansionTrigger('1')!);
      expect(view.getFocusedValue()).toBe('1');
      expect(view.getSelectedTreeItems()).toEqual([]);

      fireEvent.keyDown(view.getItemRoot('1'), { key: ' ' });
      expect(view.getSelectedTreeItems()).toEqual(['1']);
    });

    it('should toggle the selection with Ctrl+Space while a type-ahead query is in progress', async () => {
      const view = await render({
        multiple: 'opt-in',
        items: [
          { value: '1', label: 'Alpha' },
          { value: '2', label: 'Beta' },
        ],
        defaultSelectedValue: ['1'],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'b' });
      expect(view.getFocusedValue()).toBe('2');
      expect(view.getSelectedTreeItems()).toEqual(['1']);

      fireEvent.keyDown(view.getItemRoot('2'), { key: ' ', ctrlKey: true });
      expect(view.getSelectedTreeItems()).toEqual(['1', '2']);
    });

    it('should select a range with Shift+Space while a type-ahead query is in progress', async () => {
      const view = await render({
        multiple: true,
        items: [
          { value: '1', label: 'Alpha' },
          { value: '2', label: 'Beta' },
          { value: '3', label: 'Charlie' },
        ],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: ' ' });
      expect(view.getSelectedTreeItems()).toEqual(['1']);

      fireEvent.keyDown(view.getItemRoot('1'), { key: 'c' });
      expect(view.getFocusedValue()).toBe('3');

      fireEvent.keyDown(view.getItemRoot('3'), { key: ' ', shiftKey: true });
      expect(view.getSelectedTreeItems()).toEqual(['1', '2', '3']);
    });

    it('should still select with Space when no type-ahead query is in progress', async () => {
      const view = await render({
        multiple: 'opt-in',
        items: [{ value: '1', label: 'Documents' }],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: ' ' });
      expect(view.getSelectedTreeItems()).toEqual(['1']);
    });

    it('should work after adding / removing items', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      // Timers are real while the items change, as the tree recovers focus on the next frame.
      vi.useFakeTimers();
      fireEvent.keyDown(view.getItemRoot('1'), { key: '4' });
      expect(view.getFocusedValue()).toBe('4');
      waitForSearchReset();
      vi.useRealTimers();

      await view.setItems([{ value: '1' }, { value: '2' }, { value: '3' }]);
      expect(view.getFocusedValue()).toBe('3');

      vi.useFakeTimers();
      fireEvent.keyDown(view.getItemRoot('3'), { key: '2' });
      expect(view.getFocusedValue()).toBe('2');
      waitForSearchReset();
      vi.useRealTimers();

      await view.setItems([{ value: '1' }, { value: '2' }, { value: '3' }, { value: '4' }]);
      expect(view.getFocusedValue()).toBe('2');

      fireEvent.keyDown(view.getItemRoot('2'), { key: '4' });
      expect(view.getFocusedValue()).toBe('4');
    });

    it('should not move focus when a modifier key and a letter are pressed', async () => {
      const view = await render({
        items: [
          { value: '1', label: 'one' },
          { value: '2', label: 'two' },
          { value: '3', label: 'three' },
          { value: '4', label: 'four' },
        ],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      expect(view.getFocusedValue()).toBe('1');

      fireEvent.keyDown(view.getItemRoot('1'), { key: 't', ctrlKey: true });
      expect(view.getFocusedValue()).toBe('1');

      fireEvent.keyDown(view.getItemRoot('1'), { key: 't', metaKey: true });
      expect(view.getFocusedValue()).toBe('1');
    });

    it('should type-ahead when Shift is held to type an uppercase letter', async () => {
      const view = await render({
        items: [
          { value: '1', label: 'one' },
          { value: '2', label: 'two' },
          { value: '3', label: 'three' },
          { value: '4', label: 'four' },
        ],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      expect(view.getFocusedValue()).toBe('1');

      fireEvent.keyDown(view.getItemRoot('1'), { key: 't', shiftKey: true });
      expect(view.getFocusedValue()).toBe('2');
    });

    it.each([
      { name: 'keeps a key that matches an item from reaching', key: 'b', calls: 0 },
      { name: 'lets a key that matches no item reach', key: 'z', calls: 1 },
    ])('$name handlers outside the tree', async ({ key, calls }) => {
      const handleDocumentKeyDown = vi.fn();
      document.addEventListener('keydown', handleDocumentKeyDown);
      onTestFinished(() => document.removeEventListener('keydown', handleDocumentKeyDown));
      const view = await render({
        items: [
          { value: '1', label: 'Apple' },
          { value: '2', label: 'Banana' },
        ],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key });

      expect(handleDocumentKeyDown).toHaveBeenCalledTimes(calls);
    });

    it('should start a new search after focus leaves the tree', async () => {
      const view = await render({
        items: [
          { value: '1', label: 'Apple' },
          { value: '2', label: 'Abacus' },
          { value: '3', label: 'Bravo' },
        ],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'a' });
      expect(view.getFocusedValue()).toBe('2');

      act(() => {
        view.getItemRoot('2').blur();
      });
      act(() => {
        view.getItemRoot('2').focus();
      });
      // Typed right away, this would continue the search as "ab" and stay on Abacus.
      fireEvent.keyDown(view.getItemRoot('2'), { key: 'b' });

      expect(view.getFocusedValue()).toBe('3');
    });

    it('should work on disabled item when itemFocusableWhenDisabled={true}', async () => {
      const view = await render({
        items: [
          { value: '1', label: 'one', disabled: true },
          { value: '2', label: 'two', disabled: true },
          { value: '3', label: 'three', disabled: true },
          { value: '4', label: 'four', disabled: true },
        ],
        itemFocusableWhenDisabled: true,
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      expect(view.getFocusedValue()).toBe('1');

      fireEvent.keyDown(view.getItemRoot('1'), { key: 't' });
      expect(view.getFocusedValue()).toBe('2');
    });

    it('should not move focus on disabled item when itemFocusableWhenDisabled={false}', async () => {
      const view = await render({
        items: [
          { value: '1', label: 'one', disabled: true },
          { value: '2', label: 'two', disabled: true },
          { value: '3', label: 'three', disabled: true },
          { value: '4', label: 'four', disabled: true },
        ],
        itemFocusableWhenDisabled: false,
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      expect(view.getFocusedValue()).toBe('1');

      fireEvent.keyDown(view.getItemRoot('1'), { key: 't' });
      expect(view.getFocusedValue()).toBe('1');
    });

    it('should skip disabled items and focus the next enabled match', async () => {
      const view = await render({
        itemFocusableWhenDisabled: false,
        items: [
          { value: '1', label: 'one' },
          { value: '2', label: 'two', disabled: true },
          { value: '3', label: 'three' },
          { value: '4', label: 'four' },
        ],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      expect(view.getFocusedValue()).toBe('1');

      fireEvent.keyDown(view.getItemRoot('1'), { key: 't' });
      expect(view.getFocusedValue()).toBe('3');
    });
  });

  describe('Multi-character type-ahead', () => {
    it('should work after adding / removing items', async () => {
      const view = await render({
        items: [
          { value: '1', label: 'apple' },
          { value: '2', label: 'apricot' },
          { value: '3', label: 'banana' },
        ],
      });

      act(() => {
        view.getItemRoot('3').focus();
      });

      vi.useFakeTimers();
      fireEvent.keyDown(view.getItemRoot('3'), { key: 'a' });
      expect(view.getFocusedValue()).toBe('1');
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'p' });
      expect(view.getFocusedValue()).toBe('1');
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'r' });
      expect(view.getFocusedValue()).toBe('2');

      waitForSearchReset();
      fireEvent.keyDown(view.getItemRoot('2'), { key: 'a' });
      expect(view.getFocusedValue()).toBe('1');
      waitForSearchReset();
      // The tree recovers focus on the next frame once the items change.
      vi.useRealTimers();

      await view.setItems([
        { value: '1', label: 'apple' },
        { value: '3', label: 'banana' },
      ]);
      expect(view.getFocusedValue()).toBe('1');

      fireEvent.keyDown(view.getItemRoot('1'), { key: 'b' });
      expect(view.getFocusedValue()).toBe('3');
      fireEvent.keyDown(view.getItemRoot('3'), { key: 'a' });
      expect(view.getFocusedValue()).toBe('3');
    });

    it.each([
      [TYPEAHEAD_RESET_MS - 1, '3'],
      [TYPEAHEAD_RESET_MS, '1'],
    ])('should reset the query %sms after the last key press', async (delay, expectedItemId) => {
      const view = await render({
        items: [
          { value: '1', label: 'ab' },
          { value: '2', label: 'b' },
          { value: '3', label: 'ba' },
        ],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      vi.useFakeTimers();
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'b' });
      expect(view.getFocusedValue()).toBe('2');

      act(() => {
        vi.advanceTimersByTime(delay);
      });
      fireEvent.keyDown(view.getItemRoot('2'), { key: 'a' });
      expect(view.getFocusedValue()).toBe(expectedItemId);
    });
  });

  describe('isItemSelectionDisabled prop', () => {
    it('should not select item with Space when isItemSelectionDisabled returns true', async () => {
      const onSelectedValueChange = vi.fn();
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
        isItemSelectionDisabled: (item: any) => !!item.children && item.children.length > 0,
        onSelectedValueChange,
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: ' ' });
      expect(onSelectedValueChange).not.toHaveBeenCalled();

      act(() => {
        view.getItemRoot('2').focus();
      });
      fireEvent.keyDown(view.getItemRoot('2'), { key: ' ' });
      expect(onSelectedValueChange).toHaveBeenCalledTimes(1);
      expect(onSelectedValueChange.mock.calls[0][0]).toBe('2');
    });

    it('should not select item with Enter when isItemSelectionDisabled returns true (single selection, leaf item)', async () => {
      const onSelectedValueChange = vi.fn();
      const view = await render({
        items: [{ value: '1' }, { value: '2' }],
        isItemSelectionDisabled: (item: any) => item.value === '1',
        onSelectedValueChange,
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'Enter' });
      expect(onSelectedValueChange).not.toHaveBeenCalled();

      act(() => {
        view.getItemRoot('2').focus();
      });
      fireEvent.keyDown(view.getItemRoot('2'), { key: 'Enter' });
      expect(onSelectedValueChange).toHaveBeenCalledTimes(1);
      expect(onSelectedValueChange.mock.calls[0][0]).toBe('2');
    });

    it('should not select non-selectable items with Shift+ArrowDown in multi selection', async () => {
      const onSelectedValueChange = vi.fn();
      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }],
        multiple: 'opt-in',
        defaultSelectedValue: ['1'],
        isItemSelectionDisabled: (item: any) => item.value === '2',
        onSelectedValueChange,
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown', shiftKey: true });
      expect(onSelectedValueChange).not.toHaveBeenCalled();
      expect(view.getFocusedValue()).toBe('2');
    });

    it('should not select non-selectable items with Shift+ArrowUp in multi selection', async () => {
      const onSelectedValueChange = vi.fn();
      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }],
        multiple: 'opt-in',
        defaultSelectedValue: ['3'],
        isItemSelectionDisabled: (item: any) => item.value === '2',
        onSelectedValueChange,
      });

      act(() => {
        view.getItemRoot('3').focus();
      });
      fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp', shiftKey: true });
      expect(onSelectedValueChange).not.toHaveBeenCalled();
      expect(view.getFocusedValue()).toBe('2');
    });

    it('should reverse a Shift+Arrow range across a focusable non-selectable item', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }],
        multiple: 'opt-in',
        defaultSelectedValue: ['1'],
        isItemSelectionDisabled: (item: any) => item.value === '2',
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown', shiftKey: true });
      fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown', shiftKey: true });
      expect(view.getSelectedTreeItems()).toEqual(['1', '3']);

      fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp', shiftKey: true });
      expect(view.getFocusedValue()).toBe('2');
      expect(view.getSelectedTreeItems()).toEqual(['1']);

      fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowUp', shiftKey: true });
      expect(view.getFocusedValue()).toBe('1');
      expect(view.getSelectedTreeItems()).toEqual(['1']);
    });
  });

  describe('RTL', () => {
    function RTLTree(props: { items: any[]; defaultExpandedValue?: string[] }) {
      return (
        <DirectionProvider direction="rtl">
          <parts.Root items={props.items} defaultExpandedValue={props.defaultExpandedValue}>
            <parts.List>
              {(item: any) => (
                <parts.Item key={item.value} value={item.value}>
                  <Tree.ItemExpansionTrigger />
                  {item.label}
                </parts.Item>
              )}
            </parts.List>
          </parts.Root>
        </DirectionProvider>
      );
    }

    // The direction only drives the arrow keys: the page owns the text direction.
    it('should not set the dir attribute', async () => {
      const view = await renderElement(<RTLTree items={[{ value: '1', label: '1' }]} />);
      expect(view.getRoot()).not.toHaveAttribute('dir');
    });

    it('should expand a collapsed item on ArrowLeft in RTL', async () => {
      const view = await renderElement(
        <RTLTree
          items={[{ value: '1', label: '1', children: [{ value: '1.1', label: '1.1' }] }]}
        />,
      );

      act(() => {
        view.getItemRoot('1').focus();
      });
      expect(view.isItemExpanded('1')).toBe(false);
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowLeft' });
      expect(view.isItemExpanded('1')).toBe(true);
    });

    it('should focus first child on ArrowLeft when item is expanded in RTL', async () => {
      const view = await renderElement(
        <RTLTree
          items={[{ value: '1', label: '1', children: [{ value: '1.1', label: '1.1' }] }]}
          defaultExpandedValue={['1']}
        />,
      );

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowLeft' });
      expect(view.getItemRoot('1.1')).toHaveFocus();
    });

    it('should collapse an expanded item on ArrowRight in RTL', async () => {
      const view = await renderElement(
        <RTLTree
          items={[{ value: '1', label: '1', children: [{ value: '1.1', label: '1.1' }] }]}
          defaultExpandedValue={['1']}
        />,
      );

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowRight' });
      expect(view.isItemExpanded('1')).toBe(false);
    });

    it('should focus parent on ArrowRight when item is collapsed in RTL', async () => {
      const view = await renderElement(
        <RTLTree
          items={[{ value: '1', label: '1', children: [{ value: '1.1', label: '1.1' }] }]}
          defaultExpandedValue={['1']}
        />,
      );

      act(() => {
        view.getItemRoot('1.1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1.1'), { key: 'ArrowRight' });
      expect(view.getItemRoot('1')).toHaveFocus();
    });
  });

  // TalkBack's Expand and Collapse actions reach the tree as Arrow Right and Arrow Left
  // on the item, without focusing it first, whatever the text direction.
  describe('Expand and Collapse actions on an item without focus', () => {
    const ITEMS = [
      { value: '1', label: 'One', children: [{ value: '1.1', label: 'One one' }] },
      { value: '2', label: 'Two' },
    ];

    function ActionTree(props: {
      direction: 'ltr' | 'rtl';
      defaultExpandedValue?: string[];
      onExpandedValueChange?: Tree.Root.Props['onExpandedValueChange'];
    }) {
      return (
        <DirectionProvider direction={props.direction}>
          <input aria-label="Outside" data-testid="outside" />
          <parts.Root
            items={ITEMS}
            defaultExpandedValue={props.defaultExpandedValue}
            onExpandedValueChange={props.onExpandedValueChange}
          >
            <parts.List aria-label="Items">
              {(item: any) => <parts.Item value={item.value}>{item.label}</parts.Item>}
            </parts.List>
          </parts.Root>
        </DirectionProvider>
      );
    }

    // Chrome dispatches the key on the item itself, which `fireEvent` refuses for an
    // element without focus.
    function sendAction(element: HTMLElement, key: 'ArrowRight' | 'ArrowLeft') {
      act(() => {
        element.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
        );
      });
    }

    it('reports the expansion as list navigation', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await renderElement(
        <ActionTree direction="ltr" onExpandedValueChange={onExpandedValueChange} />,
      );
      act(() => view.getItemRoot('2').focus());

      sendAction(view.getItemRoot('1'), 'ArrowRight');

      expect(onExpandedValueChange).toHaveBeenCalledTimes(1);
      expect(onExpandedValueChange.mock.calls[0][1].reason).toBe('list-navigation');
    });

    it.each([{ direction: 'ltr' as const }, { direction: 'rtl' as const }])(
      'expands the item on Arrow Right and focuses it ($direction)',
      async ({ direction }) => {
        const view = await renderElement(<ActionTree direction={direction} />);
        act(() => view.getItemRoot('2').focus());
        expect(view.getItemRoot('1')).toHaveAttribute('aria-expanded', 'false');

        sendAction(view.getItemRoot('1'), 'ArrowRight');

        expect(view.getItemRoot('1')).toHaveAttribute('aria-expanded', 'true');
        expect(view.getItemRoot('1')).toHaveFocus();
      },
    );

    it.each([{ direction: 'ltr' as const }, { direction: 'rtl' as const }])(
      'collapses the item on Arrow Left and focuses it ($direction)',
      async ({ direction }) => {
        const view = await renderElement(
          <ActionTree direction={direction} defaultExpandedValue={['1']} />,
        );
        act(() => view.getItemRoot('2').focus());
        expect(view.getItemRoot('1')).toHaveAttribute('aria-expanded', 'true');

        sendAction(view.getItemRoot('1'), 'ArrowLeft');

        expect(view.getItemRoot('1')).toHaveAttribute('aria-expanded', 'false');
        expect(view.getItemRoot('1')).toHaveFocus();
      },
    );

    it('expands the item but leaves focus outside the tree where it is', async () => {
      const view = await renderElement(<ActionTree direction="ltr" />);
      const outside = document.querySelector<HTMLInputElement>('[data-testid="outside"]')!;
      act(() => outside.focus());

      sendAction(view.getItemRoot('1'), 'ArrowRight');

      expect(view.getItemRoot('1')).toHaveAttribute('aria-expanded', 'true');
      expect(outside).toHaveFocus();
    });

    it('leaves the item of a nested tree to its own root', async () => {
      // The nested tree has an item with the same id as one of the enclosing tree.
      const view = await renderElement(
        <parts.Root items={ITEMS}>
          <parts.List aria-label="Items">
            {(item: any) => (
              <parts.Item value={item.value}>
                {item.label}
                {item.value === '2' && (
                  <Tree.Root items={ITEMS}>
                    <Tree.List aria-label="Nested">
                      {(nestedItem) => (
                        <Tree.Item value={nestedItem.value}>{nestedItem.label}</Tree.Item>
                      )}
                    </Tree.List>
                  </Tree.Root>
                )}
              </parts.Item>
            )}
          </parts.List>
        </parts.Root>,
      );
      const nestedItem = within(screen.getByRole('tree', { name: 'Nested' })).getByRole(
        'treeitem',
        { name: 'One' },
      );
      act(() => view.getItemRoot('2').focus());

      sendAction(nestedItem, 'ArrowRight');

      expect(nestedItem).toHaveAttribute('aria-expanded', 'true');
      expect(view.getItemRoot('1')).toHaveAttribute('aria-expanded', 'false');
      expect(view.getItemRoot('2')).toHaveFocus();
    });
  });
});
