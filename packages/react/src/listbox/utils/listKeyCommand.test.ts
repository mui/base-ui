import { expect, describe, it } from 'vitest';
import { resolveItemKeyPress, resolveListKeyCommand } from './listKeyCommand';
import type { ListKey, ListKeyContext } from './listKeyCommand';

function resolve(key: string | Partial<ListKey>, context: Partial<ListKeyContext> = {}) {
  return resolveListKeyCommand(
    {
      key: '',
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      ...(typeof key === 'string' ? { key } : key),
    },
    {
      orientation: 'vertical',
      rtl: false,
      currentIndex: 2,
      count: 5,
      multiple: false,
      mac: false,
      ...context,
    },
  );
}

describe('resolveListKeyCommand', () => {
  describe('navigation', () => {
    it.each([
      { name: 'ArrowRight moves forward', key: 'ArrowRight', rtl: false, index: 3 },
      { name: 'ArrowLeft moves backward', key: 'ArrowLeft', rtl: false, index: 1 },
      { name: 'ArrowLeft moves forward in RTL', key: 'ArrowLeft', rtl: true, index: 3 },
      { name: 'ArrowRight moves backward in RTL', key: 'ArrowRight', rtl: true, index: 1 },
    ])('$name in a horizontal list', ({ key, rtl, index }) => {
      expect(resolve(key, { orientation: 'horizontal', rtl })).toEqual({
        type: 'move',
        index,
        focusOnly: false,
      });
    });

    it.each([
      { name: 'a vertical list ignores ArrowRight', key: 'ArrowRight', orientation: 'vertical' },
      { name: 'a horizontal list ignores ArrowDown', key: 'ArrowDown', orientation: 'horizontal' },
    ] as const)('$name', ({ key, orientation }) => {
      expect(resolve(key, { orientation })).toBe(null);
    });

    it.each([
      { name: 'ArrowDown on the last item', key: 'ArrowDown', currentIndex: 4 },
      { name: 'ArrowUp on the first item', key: 'ArrowUp', currentIndex: 0 },
      { name: 'End on the last item', key: 'End', currentIndex: 4 },
      { name: 'Home on the first item', key: 'Home', currentIndex: 0 },
    ])('$name does nothing, without wrapping', ({ key, currentIndex }) => {
      expect(resolve(key, { currentIndex })).toEqual({ type: 'none' });
    });

    it('starts from the first item when no item holds the tab stop', () => {
      expect(resolve('ArrowDown', { currentIndex: null })).toEqual({
        type: 'move',
        index: 1,
        focusOnly: false,
      });
    });

    it('ignores navigation keys in an empty list', () => {
      expect(resolve('ArrowDown', { count: 0, currentIndex: null })).toBe(null);
    });

    it('ignores keys that the list does not handle', () => {
      expect(resolve('Enter')).toBe(null);
    });
  });

  describe('hidden items', () => {
    // Items 1 and 3 are rendered but hidden, around the item at 2 that holds the tab stop.
    const isHidden = (index: number) => index === 1 || index === 3;

    it.each([
      { name: 'ArrowDown', key: 'ArrowDown', index: 4 },
      { name: 'ArrowUp', key: 'ArrowUp', index: 0 },
    ])('$name skips a hidden item', ({ key, index }) => {
      expect(resolve(key, { isHidden })).toEqual({ type: 'move', index, focusOnly: false });
    });

    it.each([
      { name: 'Home moves to the first item that is not hidden', key: 'Home', index: 1 },
      { name: 'End moves to the last item that is not hidden', key: 'End', index: 3 },
    ])('$name', ({ key, index }) => {
      const endsHidden = (position: number) => position === 0 || position === 4;
      expect(resolve(key, { isHidden: endsHidden })).toEqual({
        type: 'move',
        index,
        focusOnly: false,
      });
    });

    it('does nothing on ArrowDown when every following item is hidden', () => {
      expect(resolve('ArrowDown', { isHidden: (index) => index > 2 })).toEqual({ type: 'none' });
    });

    it('moves focus past a hidden item on Ctrl+ArrowDown in opt-in mode', () => {
      expect(
        resolve({ key: 'ArrowDown', ctrlKey: true }, { multiple: 'opt-in', isHidden }),
      ).toEqual({ type: 'move', index: 4, focusOnly: true });
    });

    it('moves focus to the last item that is not hidden on Ctrl+Shift+End', () => {
      expect(
        resolve(
          { key: 'End', ctrlKey: true, shiftKey: true },
          { multiple: true, isHidden: (index) => index === 4 },
        ),
      ).toEqual({ type: 'selectRange', from: 2, to: 4, focusIndex: 3 });
    });
  });

  describe('opt-in mode', () => {
    it('does not move focus on Ctrl+Arrow on macOS', () => {
      const ctrlArrow = { key: 'ArrowDown', ctrlKey: true };
      expect(resolve(ctrlArrow, { multiple: 'opt-in', mac: false })).not.toBe(null);
      expect(resolve(ctrlArrow, { multiple: 'opt-in', mac: true })).toBe(null);
    });

    it('does not move focus on Ctrl+Arrow when the list selects multiple items directly', () => {
      const ctrlArrow = { key: 'ArrowDown', ctrlKey: true };
      expect(resolve(ctrlArrow, { multiple: 'opt-in' })).not.toBe(null);
      expect(resolve(ctrlArrow, { multiple: true })).toBe(null);
    });

    it.each([
      { name: 'Ctrl+ArrowDown on the last item', key: 'ArrowDown', currentIndex: 4 },
      { name: 'Ctrl+ArrowUp on the first item', key: 'ArrowUp', currentIndex: 0 },
    ])('does nothing on $name', ({ key, currentIndex }) => {
      expect(resolve({ key, ctrlKey: true }, { multiple: 'opt-in', currentIndex })).toEqual({
        type: 'none',
      });
    });
  });

  describe('multiple selection', () => {
    it.each([
      { name: 'Ctrl+Shift+End', modifiers: { ctrlKey: true } },
      { name: 'Cmd+Shift+End', modifiers: { metaKey: true } },
    ])('selects from the focused item to the last one on $name', ({ modifiers }) => {
      expect(resolve({ key: 'End', shiftKey: true, ...modifiers }, { multiple: true })).toEqual({
        type: 'selectRange',
        from: 2,
        to: 4,
        focusIndex: 4,
      });
    });

    it.each([
      { name: 'Ctrl+A', modifiers: { ctrlKey: true } },
      { name: 'Cmd+A', modifiers: { metaKey: true } },
    ])('selects every item on $name', ({ modifiers }) => {
      expect(resolve({ key: 'a', ...modifiers }, { multiple: true })).toEqual({
        type: 'selectAll',
      });
    });

    it('selects every item on Ctrl+A typed as an uppercase letter', () => {
      expect(resolve({ key: 'A', ctrlKey: true }, { multiple: true })).toEqual({
        type: 'selectAll',
      });
    });

    it('does nothing on Shift+ArrowDown when no item holds the tab stop', () => {
      expect(
        resolve({ key: 'ArrowDown', shiftKey: true }, { multiple: true, currentIndex: null }),
      ).toEqual({ type: 'none' });
    });

    it('selects every item by the physical A key on a layout without Latin letters', () => {
      expect(resolve({ key: 'ф', code: 'KeyA', ctrlKey: true }, { multiple: true })).toEqual({
        type: 'selectAll',
      });
    });

    it('does not select every item by the physical A key when it types another Latin letter', () => {
      expect(resolve({ key: 'q', code: 'KeyA', ctrlKey: true }, { multiple: true })).toBe(null);
    });

    it.each([
      {
        name: 'Alt+Shift+ArrowDown',
        key: { key: 'ArrowDown', shiftKey: true },
        multiple: true as const,
      },
      {
        name: 'Ctrl+Alt+ArrowDown in opt-in mode',
        key: { key: 'ArrowDown', ctrlKey: true },
        multiple: 'opt-in' as const,
      },
      {
        name: 'Ctrl+Alt+Shift+End',
        key: { key: 'End', ctrlKey: true, shiftKey: true },
        multiple: true as const,
      },
      {
        name: 'Ctrl+Alt+A',
        key: { key: 'a', code: 'KeyA', ctrlKey: true },
        multiple: true as const,
      },
    ])('ignores $name, which acts without Alt', ({ key, multiple }) => {
      expect(resolve(key, { multiple })).not.toBe(null);
      expect(resolve({ ...key, altKey: true }, { multiple })).toBe(null);
    });

    it.each([
      { name: 'Ctrl+Shift+End', key: { key: 'End', ctrlKey: true, shiftKey: true } },
      { name: 'Ctrl+A', key: { key: 'a', ctrlKey: true } },
    ])('ignores $name when the list selects a single item', ({ key }) => {
      expect(resolve(key, { multiple: false })).toBe(null);
    });

    it('does nothing on Shift+ArrowDown when the list selects a single item', () => {
      expect(resolve({ key: 'ArrowDown', shiftKey: true }, { multiple: false })).toEqual({
        type: 'none',
      });
    });
  });
});

describe('resolveItemKeyPress', () => {
  const key = { key: '', shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };

  it.each([
    { name: 'Space', press: { key: ' ' }, expected: { shiftKey: false, ctrlKey: false } },
    { name: 'Enter', press: { key: 'Enter' }, expected: { shiftKey: false, ctrlKey: false } },
    {
      name: 'Shift+Space',
      press: { key: ' ', shiftKey: true },
      expected: { shiftKey: true, ctrlKey: false },
    },
    {
      name: 'Ctrl+Space',
      press: { key: ' ', ctrlKey: true },
      expected: { shiftKey: false, ctrlKey: true },
    },
    {
      name: 'Cmd+Enter',
      press: { key: 'Enter', metaKey: true },
      expected: { shiftKey: false, ctrlKey: true },
    },
    {
      name: 'Alt+Enter',
      press: { key: 'Enter', altKey: true },
      expected: { shiftKey: false, ctrlKey: false },
    },
    {
      name: 'Alt+Space',
      press: { key: ' ', code: 'Space', altKey: true },
      expected: { shiftKey: false, ctrlKey: false },
    },
  ])('presses the item on $name', ({ press, expected }) => {
    expect(resolveItemKeyPress({ ...key, ...press }, { multiple: true, mac: false })).toEqual(
      expected,
    );
  });

  it('does not press the item on another key', () => {
    expect(resolveItemKeyPress({ ...key, key: 'a' }, { multiple: true, mac: false })).toBe(null);
  });

  describe('Option+Space', () => {
    const optionSpace = { ...key, key: '\u00a0', code: 'Space', altKey: true };

    it('toggles the item on macOS with multiple selection', () => {
      expect(resolveItemKeyPress(optionSpace, { multiple: 'opt-in', mac: true })).toEqual({
        shiftKey: false,
        ctrlKey: true,
      });
    });

    it.each([
      { name: 'on macOS with single selection', multiple: false as const, mac: true },
      { name: 'on other platforms', multiple: true as const, mac: false },
    ])('does not press the item $name', ({ multiple, mac }) => {
      expect(resolveItemKeyPress(optionSpace, { multiple, mac })).toBe(null);
    });
  });
});
