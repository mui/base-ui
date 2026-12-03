import { describe, expect, it } from 'vitest';
import {
  getFirstNavigableItem,
  getLastNavigableItem,
  getNextNavigableItem,
  getPreviousNavigableItem,
} from '../../store/treeNavigation';
import { getCellKeyIntent } from './getCellKeyIntent';
import type { CellKeyFacts } from './getCellKeyIntent';

interface Input extends Partial<Omit<CellKeyFacts, 'getStops'>> {
  key?: string | undefined;
  altKey?: boolean | undefined;
  ctrlKey?: boolean | undefined;
  metaKey?: boolean | undefined;
  shiftKey?: boolean | undefined;
  repeat?: boolean | undefined;
  defaultPrevented?: boolean | undefined;
  isComposing?: boolean | undefined;
  keyCode?: number | undefined;
  index?: number | undefined;
  count?: number | undefined;
}

const BASE: Omit<CellKeyFacts, 'getStops'> = {
  isRtl: false,
  focus: 'control',
  disabledFocusable: false,
  keys: {},
  keepsCaret: false,
};

/**
 * The intent of an ArrowRight, unless `input` says otherwise, on the control described by
 * `BASE`, which is the second of three stops.
 */
function intentOf(input: Input) {
  const {
    key = 'ArrowRight',
    altKey = false,
    ctrlKey = false,
    metaKey = false,
    shiftKey = false,
    repeat = false,
    defaultPrevented = false,
    isComposing = false,
    keyCode = 0,
    index = 1,
    count = 3,
    ...facts
  } = input;
  return getCellKeyIntent(
    {
      key,
      altKey,
      ctrlKey,
      metaKey,
      shiftKey,
      repeat,
      defaultPrevented,
      nativeEvent: { isComposing, keyCode },
    },
    { ...BASE, ...facts, getStops: () => ({ index, count }) },
  );
}

describe('getCellKeyIntent', () => {
  it.each([
    {
      name: 'ArrowRight moves to the next stop',
      input: {},
      intent: { type: 'stop', index: 2 },
    },
    {
      name: 'ArrowLeft moves to the previous stop',
      input: { key: 'ArrowLeft' },
      intent: { type: 'stop', index: 0 },
    },
    {
      name: 'ArrowLeft on the first stop returns to the row',
      input: { key: 'ArrowLeft', index: 0 },
      intent: { type: 'focus-row', stopPropagation: false },
    },
    {
      name: 'ArrowRight on the last stop stays',
      input: { index: 2 },
      intent: { type: 'none' },
    },
    {
      name: 'ArrowLeft moves forward in a right-to-left row',
      input: { key: 'ArrowLeft', isRtl: true },
      intent: { type: 'stop', index: 2 },
    },
    {
      name: 'ArrowRight on the first stop of a right-to-left row returns to the row',
      input: { isRtl: true, index: 0 },
      intent: { type: 'focus-row', stopPropagation: false },
    },
    {
      name: 'ArrowRight from an element that is no stop moves to the first stop',
      input: { index: -1 },
      intent: { type: 'stop', index: 0 },
    },
    {
      name: 'ArrowRight moves on from a cell that has focus',
      input: { focus: 'cell' },
      intent: { type: 'stop', index: 2 },
    },
    {
      name: 'ArrowRight moves on from a link',
      input: { focus: 'link', index: 0 },
      intent: { type: 'stop', index: 1 },
    },
    {
      name: 'a control that keeps the horizontal arrows keeps them',
      input: { keys: { horizontal: 'control' } },
      intent: { type: 'control' },
    },
    {
      name: 'a text field keeps an arrow that moves its caret',
      input: { keepsCaret: true },
      intent: { type: 'control' },
    },
  ] as const)('$name', ({ input, intent }) => {
    expect(intentOf(input)).toEqual(intent);
  });

  it.each([
    {
      name: 'ArrowDown moves to the same column of the next row',
      input: { key: 'ArrowDown' },
      intent: { type: 'column', row: getNextNavigableItem },
    },
    {
      name: 'ArrowUp moves to the same column of the previous row',
      input: { key: 'ArrowUp', focus: 'cell' },
      intent: { type: 'column', row: getPreviousNavigableItem },
    },
    {
      name: 'a control that keeps the vertical arrows keeps them',
      input: { key: 'ArrowDown', keys: { vertical: 'control' } },
      intent: { type: 'control' },
    },
    {
      name: 'Shift+ArrowDown stays with the control',
      input: { key: 'ArrowDown', shiftKey: true },
      intent: { type: 'control' },
    },
  ] as const)('$name', ({ input, intent }) => {
    expect(intentOf(input)).toEqual(intent);
  });

  it.each([
    {
      name: 'Home moves to the first stop',
      input: { key: 'Home' },
      intent: { type: 'stop', index: 0 },
    },
    {
      name: 'End moves to the last stop',
      input: { key: 'End' },
      intent: { type: 'stop', index: 2 },
    },
    {
      name: 'Home in a row without stops returns to the row',
      input: { key: 'Home', count: 0, index: -1 },
      intent: { type: 'focus-row', stopPropagation: false },
    },
    {
      name: 'Ctrl+Home moves to the same column of the first row',
      input: { key: 'Home', ctrlKey: true },
      intent: { type: 'column', row: getFirstNavigableItem },
    },
    {
      name: 'Cmd+End moves to the same column of the last row',
      input: { key: 'End', metaKey: true },
      intent: { type: 'column', row: getLastNavigableItem },
    },
    {
      name: 'Ctrl+Shift+End stays with the control',
      input: { key: 'End', ctrlKey: true, shiftKey: true },
      intent: { type: 'control' },
    },
    {
      name: 'a control that keeps Home and End keeps them, with Ctrl too',
      input: { key: 'Home', ctrlKey: true, keys: { homeEnd: 'control' } },
      intent: { type: 'control' },
    },
  ] as const)('$name', ({ input, intent }) => {
    expect(intentOf(input)).toEqual(intent);
  });

  it.each([
    {
      name: 'Space on a cell acts on the row',
      input: { key: ' ', focus: 'cell' },
      intent: { type: 'row' },
    },
    {
      name: 'Enter on a cell acts on the row',
      input: { key: 'Enter', focus: 'cell' },
      intent: { type: 'row' },
    },
    {
      name: 'Space on a link clicks it',
      input: { key: ' ', focus: 'link' },
      intent: { type: 'click' },
    },
    {
      name: 'a repeated Space on a link does nothing',
      input: { key: ' ', focus: 'link', repeat: true },
      intent: { type: 'none' },
    },
    {
      name: 'Enter on a link is left to the browser',
      input: { key: 'Enter', focus: 'link' },
      intent: { type: 'control' },
    },
    {
      name: 'Space on a control stays with it',
      input: { key: ' ' },
      intent: { type: 'control' },
    },
    {
      name: 'Shift+Space on a cell stays with the browser',
      input: { key: ' ', focus: 'cell', shiftKey: true },
      intent: { type: 'control' },
    },
    {
      name: 'a Space a handler prevented stays with the cell',
      input: { key: ' ', focus: 'cell', defaultPrevented: true },
      intent: { type: 'control' },
    },
  ] as const)('$name', ({ input, intent }) => {
    expect(intentOf(input)).toEqual(intent);
  });

  it.each([
    {
      name: 'Escape returns to the row and stops there',
      input: { key: 'Escape' },
      intent: { type: 'focus-row', stopPropagation: true },
    },
    {
      name: 'a control that keeps Escape keeps it',
      input: { key: 'Escape', keys: { escape: 'control' } },
      intent: { type: 'control' },
    },
    {
      name: 'a printable key stays with the control',
      input: { key: 'a' },
      intent: { type: 'control' },
    },
    {
      name: 'a modified arrow stays with the control',
      input: { altKey: true },
      intent: { type: 'control' },
    },
    {
      name: 'a key that composes text stays with the control',
      input: { isComposing: true },
      intent: { type: 'control' },
    },
    {
      // Safari reports the Escape that ends a composition without `isComposing`.
      name: 'an Escape that an IME handles stays with the control',
      input: { key: 'Escape', keyCode: 229 },
      intent: { type: 'control' },
    },
    {
      name: 'a key the control prevented stays with it',
      input: { defaultPrevented: true },
      intent: { type: 'control' },
    },
    {
      name: 'a disabled control that stays focusable still navigates',
      input: { defaultPrevented: true, disabledFocusable: true },
      intent: { type: 'stop', index: 2 },
    },
  ] as const)('$name', ({ input, intent }) => {
    expect(intentOf(input)).toEqual(intent);
  });
});
