import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { act, fireEvent } from '@mui/internal-test-utils';
import { describeTree } from '#test-utils/describeTree';
import type { Tree } from '..';

vi.mock('@base-ui/utils/platform', async () => {
  const actual =
    await vi.importActual<typeof import('@base-ui/utils/platform')>('@base-ui/utils/platform');
  return { platform: { ...actual.platform, os: { ...actual.platform.os, mac: true } } };
});

describeTree('TreeRoot - Keyboard on macOS', ({ render, renderElement, parts }) => {
  describe('opt-in multiple selection', () => {
    it('moves focus without moving the selection on Option+arrow keys', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }],
        multiple: 'opt-in',
        activateOnFocus: true,
        defaultSelectedValue: ['1'],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown', altKey: true });
      expect(view.getFocusedValue()).toBe('2');
      expect(view.getSelectedTreeItems()).toEqual(['1']);

      fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown' });
      expect(view.getSelectedTreeItems()).toEqual(['3']);
    });

    it.each([
      { name: 'Cmd', modifiers: { metaKey: true } },
      { name: 'Ctrl', modifiers: { ctrlKey: true } },
    ])('leaves $name+ArrowDown to the browser', async ({ modifiers }) => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }],
        multiple: 'opt-in',
        defaultSelectedValue: ['1'],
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
    });

    it.each([
      { name: 'a space', key: ' ' },
      { name: 'a non-breaking space', key: ' ' },
    ])('toggles the focused item on Option+Space reported as $name', async ({ key }) => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }],
        multiple: 'opt-in',
        defaultSelectedValue: ['1'],
      });

      act(() => {
        view.getItemRoot('2').focus();
      });
      fireEvent.keyDown(view.getItemRoot('2'), { key, code: 'Space', altKey: true });
      expect(view.getSelectedTreeItems()).toEqual(['1', '2']);

      fireEvent.keyDown(view.getItemRoot('2'), { key, code: 'Space', altKey: true });
      expect(view.getSelectedTreeItems()).toEqual(['1']);
    });

    it('checks the descendants of a checkbox item on Option+Space, like on a click', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
        multiple: 'opt-in',
        checkboxSelection: true,
        defaultExpandedValue: ['1'],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: ' ', code: 'Space', altKey: true });

      expect(view.getSelectedTreeItems()).toEqual(['1', '1.1']);
    });

    it('toggles the focused item on Option+Space while a type-ahead query is in progress', async () => {
      const view = await render({
        items: [
          { value: '1', label: 'Alpha' },
          { value: '2', label: 'Beta' },
        ],
        multiple: 'opt-in',
        activateOnFocus: true,
        defaultSelectedValue: ['1'],
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'b' });
      expect(view.getFocusedValue()).toBe('2');
      expect(view.getSelectedTreeItems()).toEqual(['2']);

      fireEvent.keyDown(view.getItemRoot('2'), { key: '\u00a0', code: 'Space', altKey: true });
      expect(view.getSelectedTreeItems()).toEqual([]);
    });

    it('ignores auto-repeat of Option+Space', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }],
        multiple: 'opt-in',
        defaultSelectedValue: ['1'],
      });

      act(() => {
        view.getItemRoot('2').focus();
      });
      fireEvent.keyDown(view.getItemRoot('2'), { key: ' ', code: 'Space', altKey: true });
      expect(view.getSelectedTreeItems()).toEqual(['1', '2']);

      fireEvent.keyDown(view.getItemRoot('2'), {
        key: ' ',
        code: 'Space',
        altKey: true,
        repeat: true,
      });
      expect(view.getSelectedTreeItems()).toEqual(['1', '2']);
    });

    it('presses the item through its click on Option+Space, so onClick can call preventBaseUIHandler()', async () => {
      const handleClick = vi.fn();
      const view = await renderElement(
        <parts.Root items={[{ value: '1', label: 'One' }]} multiple="opt-in">
          <parts.List>
            {(item: Tree.DefaultItem) => (
              <parts.Item
                value={item.value}
                onClick={(event) => {
                  handleClick();
                  event.preventBaseUIHandler();
                }}
              >
                {item.label}
              </parts.Item>
            )}
          </parts.List>
        </parts.Root>,
      );
      const item = view.getItemRoot('1');
      act(() => item.focus());

      fireEvent.keyDown(item, { key: ' ', code: 'Space', altKey: true });

      expect(handleClick).toHaveBeenCalledTimes(1);
      expect(item).toHaveAttribute('aria-selected', 'false');
    });
  });
});
