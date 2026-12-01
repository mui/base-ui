import { describe, expect, it } from 'vitest';
import { getControlKeyIntent } from './getControlKeyIntent';
import type { ControlKeyFacts } from './getControlKeyIntent';

interface Input extends Partial<ControlKeyFacts> {
  key?: string | undefined;
  altKey?: boolean | undefined;
  ctrlKey?: boolean | undefined;
  metaKey?: boolean | undefined;
  shiftKey?: boolean | undefined;
  defaultPrevented?: boolean | undefined;
  isComposing?: boolean | undefined;
  keyCode?: number | undefined;
}

// The second of three controls.
const BASE: ControlKeyFacts = {
  isRtl: false,
  disabledFocusable: false,
  keys: {},
  keepsCaret: false,
  index: 1,
  count: 3,
};

/** The intent of an ArrowRight, unless `input` says otherwise, on the control described by `BASE`. */
function intentOf(input: Input) {
  const {
    key = 'ArrowRight',
    altKey = false,
    ctrlKey = false,
    metaKey = false,
    shiftKey = false,
    defaultPrevented = false,
    isComposing = false,
    keyCode = 0,
    ...facts
  } = input;
  return getControlKeyIntent(
    {
      key,
      altKey,
      ctrlKey,
      metaKey,
      shiftKey,
      defaultPrevented,
      keyCode,
      nativeEvent: { isComposing },
    },
    { ...BASE, ...facts },
  );
}

describe('getControlKeyIntent', () => {
  it.each([
    {
      name: 'ArrowRight moves to the next control',
      input: {},
      intent: { type: 'focus-control', index: 2 },
    },
    {
      name: 'ArrowLeft moves to the previous control',
      input: { key: 'ArrowLeft' },
      intent: { type: 'focus-control', index: 0 },
    },
    {
      name: 'ArrowLeft on the first control returns to the row',
      input: { key: 'ArrowLeft', index: 0 },
      intent: { type: 'focus-row', stopPropagation: false },
    },
    {
      name: 'ArrowRight on the last control stays',
      input: { index: 2 },
      intent: { type: 'none' },
    },
    {
      name: 'ArrowLeft moves forward in a right-to-left row',
      input: { key: 'ArrowLeft', isRtl: true },
      intent: { type: 'focus-control', index: 2 },
    },
    {
      name: 'ArrowRight from an element that is no focusable control moves to the first control',
      input: { index: -1 },
      intent: { type: 'focus-control', index: 0 },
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
      name: 'ArrowDown goes to the row',
      input: { key: 'ArrowDown' },
      intent: { type: 'row' },
    },
    {
      name: 'ArrowUp goes to the row',
      input: { key: 'ArrowUp' },
      intent: { type: 'row' },
    },
    {
      name: 'a control that keeps the vertical arrows keeps them',
      input: { key: 'ArrowDown', keys: { vertical: 'control' } },
      intent: { type: 'control' },
    },
  ] as const)('$name', ({ input, intent }) => {
    expect(intentOf(input)).toEqual(intent);
  });

  it.each([
    {
      name: 'Home moves to the first control',
      input: { key: 'Home' },
      intent: { type: 'focus-control', index: 0 },
    },
    {
      name: 'End moves to the last control',
      input: { key: 'End' },
      intent: { type: 'focus-control', index: 2 },
    },
    {
      name: 'Home in a row without focusable controls returns to the row',
      input: { key: 'Home', count: 0, index: -1 },
      intent: { type: 'focus-row', stopPropagation: false },
    },
    {
      name: 'a control that keeps Home and End keeps them',
      input: { key: 'Home', keys: { homeEnd: 'control' } },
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
      intent: { type: 'focus-control', index: 2 },
    },
  ] as const)('$name', ({ input, intent }) => {
    expect(intentOf(input)).toEqual(intent);
  });
});
