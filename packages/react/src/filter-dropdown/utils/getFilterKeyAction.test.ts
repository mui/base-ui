import { expect, describe, it, vi, afterEach } from 'vitest';
import type * as React from 'react';
import { getFilterKeyAction } from './getFilterKeyAction';
import type { FilterKeyAction } from './getFilterKeyAction';

const platformOverride = vi.hoisted(() => ({ apple: undefined as boolean | undefined }));

vi.mock('@base-ui/utils/platform', async () => {
  const actual =
    await vi.importActual<typeof import('@base-ui/utils/platform')>('@base-ui/utils/platform');

  return {
    ...actual,
    platform: {
      ...actual.platform,
      os: Object.defineProperty({ ...actual.platform.os }, 'apple', {
        get: () => platformOverride.apple ?? actual.platform.os.apple,
      }),
    },
  };
});

function key(value: string, init: Partial<React.KeyboardEvent> = {}) {
  return {
    key: value,
    which: 0,
    shiftKey: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    ...init,
  } as React.KeyboardEvent;
}

describe('getFilterKeyAction', () => {
  it.each<[string, React.KeyboardEvent, boolean, boolean, FilterKeyAction, boolean?]>([
    ['IME composition', key('Enter', { which: 229 }), true, true, 'ignore'],
    ['Tab', key('Tab'), true, false, 'ignore'],
    ['Shift+Tab', key('Tab', { shiftKey: true }), false, false, 'close'],
    ['Enter on a highlight', key('Enter'), true, false, 'activate'],
    ['Enter without a highlight', key('Enter'), false, true, 'block'],
    ['a character', key('a'), true, false, 'edit'],
    ['Space on a highlight in an empty input', key(' '), true, false, 'activate'],
    ['Space without a highlight in an empty input', key(' '), false, false, 'block'],
    ['Space on a highlight in a non-empty input', key(' '), true, true, 'edit'],
    ['Shift+Space in an empty input', key(' ', { shiftKey: true }), true, false, 'edit'],
    ['Shift+ArrowDown', key('ArrowDown', { shiftKey: true }), true, true, 'edit'],
    ['Ctrl+ArrowLeft', key('ArrowLeft', { ctrlKey: true }), true, true, 'edit'],
    ['Shift+Escape', key('Escape', { shiftKey: true }), true, true, 'navigate'],
    ['ArrowDown', key('ArrowDown'), false, true, 'navigate'],
    ['Home without a highlight', key('Home'), false, false, 'edit'],
    ['Home on a highlight in an empty input', key('Home'), true, false, 'navigate'],
    ['Home on a highlight in a non-empty input', key('Home'), true, true, 'edit'],
    ['ArrowRight on a submenu trigger', key('ArrowRight'), true, false, 'submenu', true],
    ['ArrowLeft on a submenu trigger', key('ArrowLeft'), true, false, 'submenu', true],
    ['ArrowRight on an item in a non-empty input', key('ArrowRight'), true, true, 'edit'],
    ['ArrowLeft on an item in an empty input', key('ArrowLeft'), true, false, 'navigate'],
    ['ArrowLeft in a non-empty input', key('ArrowLeft'), false, true, 'edit'],
    ['ArrowLeft in an empty input', key('ArrowLeft'), false, false, 'navigate'],
    ['Escape', key('Escape'), true, true, 'navigate'],
  ])(
    'vertical: %s',
    (_, event, hasActiveItem, hasValue, expected, activeItemOpensSubmenu = false) => {
      expect(
        getFilterKeyAction(event, {
          orientation: 'vertical',
          rtl: false,
          hasActiveItem,
          activeItemOpensSubmenu,
          hasValue,
          caretAtStart: !hasValue,
          caretAtEnd: !hasValue,
        }),
      ).toBe(expected);
    },
  );

  it.each<{
    key: string;
    rtl: boolean;
    caret: 'start' | 'middle' | 'end';
    submenu: boolean;
    expected: FilterKeyAction;
  }>([
    { rtl: false, key: 'ArrowRight', caret: 'end', submenu: true, expected: 'submenu' },
    { rtl: false, key: 'ArrowRight', caret: 'middle', submenu: true, expected: 'edit' },
    { rtl: false, key: 'ArrowRight', caret: 'start', submenu: true, expected: 'edit' },
    { rtl: false, key: 'ArrowRight', caret: 'end', submenu: false, expected: 'navigate' },
    { rtl: false, key: 'ArrowLeft', caret: 'start', submenu: false, expected: 'navigate' },
    { rtl: false, key: 'ArrowLeft', caret: 'start', submenu: true, expected: 'submenu' },
    { rtl: false, key: 'ArrowLeft', caret: 'middle', submenu: false, expected: 'edit' },
    { rtl: false, key: 'ArrowLeft', caret: 'end', submenu: false, expected: 'edit' },
    { rtl: true, key: 'ArrowLeft', caret: 'end', submenu: true, expected: 'submenu' },
    { rtl: true, key: 'ArrowLeft', caret: 'middle', submenu: true, expected: 'edit' },
    { rtl: true, key: 'ArrowLeft', caret: 'start', submenu: true, expected: 'edit' },
    { rtl: true, key: 'ArrowLeft', caret: 'end', submenu: false, expected: 'navigate' },
    { rtl: true, key: 'ArrowRight', caret: 'start', submenu: false, expected: 'navigate' },
    { rtl: true, key: 'ArrowRight', caret: 'start', submenu: true, expected: 'submenu' },
    { rtl: true, key: 'ArrowRight', caret: 'middle', submenu: false, expected: 'edit' },
    { rtl: true, key: 'ArrowRight', caret: 'end', submenu: false, expected: 'edit' },
  ])(
    'vertical with a query (RTL: $rtl): $key with the caret at the $caret (submenu trigger: $submenu)',
    ({ key: value, rtl, caret, submenu, expected }) => {
      expect(
        getFilterKeyAction(key(value), {
          orientation: 'vertical',
          rtl,
          hasActiveItem: true,
          activeItemOpensSubmenu: submenu,
          hasValue: true,
          caretAtStart: caret === 'start',
          caretAtEnd: caret === 'end',
        }),
      ).toBe(expected);
    },
  );

  it.each<[string, React.KeyboardEvent, boolean, boolean, FilterKeyAction, boolean?]>([
    ['ArrowDown without a highlight', key('ArrowDown'), false, true, 'enter-list'],
    ['ArrowUp without a highlight', key('ArrowUp'), false, false, 'enter-list'],
    ['ArrowDown on a submenu trigger', key('ArrowDown'), true, true, 'submenu', true],
    ['ArrowDown on an item in a non-empty input', key('ArrowDown'), true, true, 'edit'],
    ['ArrowRight in a non-empty input', key('ArrowRight'), false, true, 'edit'],
    ['ArrowRight in an empty input', key('ArrowRight'), false, false, 'navigate'],
    ['ArrowRight on a highlight', key('ArrowRight'), true, true, 'navigate'],
  ])(
    'horizontal: %s',
    (_, event, hasActiveItem, hasValue, expected, activeItemOpensSubmenu = false) => {
      expect(
        getFilterKeyAction(event, {
          orientation: 'horizontal',
          rtl: false,
          hasActiveItem,
          activeItemOpensSubmenu,
          hasValue,
          caretAtStart: !hasValue,
          caretAtEnd: !hasValue,
        }),
      ).toBe(expected);
    },
  );

  it.each<[string, React.KeyboardEvent, boolean, boolean, FilterKeyAction]>([
    ['ArrowLeft in a non-empty input', key('ArrowLeft'), true, true, 'edit'],
    ['ArrowRight in a non-empty input', key('ArrowRight'), false, true, 'edit'],
    ['ArrowLeft in an empty input', key('ArrowLeft'), true, false, 'navigate'],
    ['ArrowRight in an empty input', key('ArrowRight'), false, false, 'navigate'],
    ['ArrowDown without a highlight', key('ArrowDown'), false, true, 'navigate'],
    ['Home in a non-empty input', key('Home'), true, true, 'edit'],
    ['End on a highlight in an empty input', key('End'), true, false, 'navigate'],
  ])('vertical without caret info (select): %s', (_, event, hasActiveItem, hasValue, expected) => {
    expect(
      getFilterKeyAction(event, {
        orientation: 'vertical',
        rtl: false,
        hasActiveItem,
        activeItemOpensSubmenu: false,
        hasValue,
      }),
    ).toBe(expected);
  });

  describe('Ctrl+N and Ctrl+P', () => {
    afterEach(() => {
      platformOverride.apple = undefined;
    });

    const context = {
      rtl: false,
      activeItemOpensSubmenu: false,
      caretAtStart: false,
      caretAtEnd: false,
    };

    it.each<[string, React.KeyboardEvent, FilterKeyAction]>([
      ['Ctrl+N', key('n', { ctrlKey: true }), 'navigate'],
      ['Ctrl+P', key('p', { ctrlKey: true }), 'navigate'],
      ['Ctrl+Shift+N', key('N', { ctrlKey: true, shiftKey: true }), 'edit'],
    ])('vertical on Apple platforms: %s in a non-empty input', (_, event, expected) => {
      platformOverride.apple = true;
      expect(
        getFilterKeyAction(event, {
          ...context,
          orientation: 'vertical',
          hasActiveItem: true,
          hasValue: true,
        }),
      ).toBe(expected);
    });

    it('horizontal on Apple platforms: Ctrl+N without a highlight enters the list', () => {
      platformOverride.apple = true;
      expect(
        getFilterKeyAction(key('n', { ctrlKey: true }), {
          ...context,
          orientation: 'horizontal',
          hasActiveItem: false,
          hasValue: true,
        }),
      ).toBe('enter-list');
    });

    it('edits on other platforms', () => {
      platformOverride.apple = false;
      expect(
        getFilterKeyAction(key('n', { ctrlKey: true }), {
          ...context,
          orientation: 'vertical',
          hasActiveItem: true,
          hasValue: true,
        }),
      ).toBe('edit');
    });
  });
});
