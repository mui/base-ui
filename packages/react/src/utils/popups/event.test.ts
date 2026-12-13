import { describe, expect, it, vi } from 'vitest';
import { platform } from '@base-ui/utils/platform';
import { getNavigationKey, isVirtualPointerEvent } from './event';

// The predicate short-circuits under jsdom, so pin the shape checks with the flag off.
vi.mock('@base-ui/utils/platform', async () => {
  const actual =
    await vi.importActual<typeof import('@base-ui/utils/platform')>('@base-ui/utils/platform');
  return {
    platform: {
      ...actual.platform,
      env: { ...actual.platform.env, jsdom: false },
      os: { ...actual.platform.os, android: false, apple: false },
    },
  };
});

function pointerEvent(overrides: Partial<PointerEvent>): PointerEvent {
  return {
    type: 'pointerdown',
    width: 1,
    height: 1,
    pressure: 0,
    detail: 0,
    buttons: 0,
    pointerType: 'mouse',
    ...overrides,
  } as PointerEvent;
}

describe('isVirtualPointerEvent', () => {
  it('recognizes a pressureless 1x1 mouse pointerdown as a screen reader press', () => {
    expect(isVirtualPointerEvent(pointerEvent({}))).toBe(true);
  });

  it('ignores a pressed mouse', () => {
    expect(isVirtualPointerEvent(pointerEvent({ pressure: 0.5 }))).toBe(false);
    expect(isVirtualPointerEvent(pointerEvent({ pressure: 0, buttons: 1 }))).toBe(false);
  });

  it('recognizes a TalkBack press with a pressed button on Android', () => {
    Object.defineProperty(platform.os, 'android', { value: true, configurable: true });
    try {
      expect(isVirtualPointerEvent(pointerEvent({ buttons: 1 }))).toBe(true);
      expect(isVirtualPointerEvent(pointerEvent({ buttons: 1, pressure: 0.5 }))).toBe(false);
    } finally {
      Object.defineProperty(platform.os, 'android', { value: false, configurable: true });
    }
  });

  it('ignores the same shape on other pointer types', () => {
    expect(isVirtualPointerEvent(pointerEvent({ pointerType: 'touch' }))).toBe(false);
    expect(isVirtualPointerEvent(pointerEvent({ pointerType: 'pen' }))).toBe(false);
  });

  it('ignores the same shape on events other than pointerdown', () => {
    expect(isVirtualPointerEvent(pointerEvent({ type: 'pointerup' }))).toBe(false);
    expect(isVirtualPointerEvent(pointerEvent({ type: 'pointermove' }))).toBe(false);
  });

  it('recognizes an iOS VoiceOver touch', () => {
    expect(
      isVirtualPointerEvent(pointerEvent({ pointerType: 'touch', width: 0.333, height: 0.333 })),
    ).toBe(true);
  });
});

describe('getNavigationKey', () => {
  function keyEvent(init: Partial<KeyboardEvent>) {
    return {
      key: '',
      code: '',
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ...init,
    } as KeyboardEvent;
  }

  function onApple(run: () => void) {
    Object.defineProperty(platform.os, 'apple', { value: true, configurable: true });
    try {
      run();
    } finally {
      Object.defineProperty(platform.os, 'apple', { value: false, configurable: true });
    }
  }

  it.each([
    { name: 'Ctrl+N', init: { key: 'n', code: 'KeyN' }, expected: 'ArrowDown' },
    { name: 'Ctrl+P', init: { key: 'p', code: 'KeyP' }, expected: 'ArrowUp' },
    { name: 'Ctrl+N with Caps Lock', init: { key: 'N', code: 'KeyN' }, expected: 'ArrowDown' },
    { name: 'Dvorak Ctrl+N', init: { key: 'n', code: 'KeyL' }, expected: 'ArrowDown' },
    { name: 'Russian Ctrl+N', init: { key: 'т', code: 'KeyN' }, expected: 'ArrowDown' },
    { name: 'Dvorak Ctrl+B on the N key', init: { key: 'b', code: 'KeyN' }, expected: 'b' },
    { name: 'Colemak Ctrl+; on the P key', init: { key: ';', code: 'KeyP' }, expected: ';' },
    { name: 'a dead key on the N key', init: { key: 'Dead', code: 'KeyN' }, expected: 'Dead' },
    { name: 'Ctrl+K', init: { key: 'k', code: 'KeyK' }, expected: 'k' },
    {
      name: 'Ctrl+Shift+N',
      init: { key: 'N', code: 'KeyN', shiftKey: true },
      expected: 'N',
    },
    { name: 'Ctrl+Alt+N', init: { key: 'n', code: 'KeyN', altKey: true }, expected: 'n' },
    { name: 'Ctrl+Cmd+N', init: { key: 'n', code: 'KeyN', metaKey: true }, expected: 'n' },
  ])('maps $name to $expected on Apple platforms', ({ init, expected }) => {
    onApple(() => {
      expect(getNavigationKey(keyEvent({ ctrlKey: true, ...init }))).toBe(expected);
    });
  });

  it('leaves N without Ctrl alone on Apple platforms', () => {
    onApple(() => {
      expect(getNavigationKey(keyEvent({ key: 'n', code: 'KeyN' }))).toBe('n');
    });
  });

  it('leaves Ctrl+N alone on other platforms', () => {
    expect(getNavigationKey(keyEvent({ key: 'n', code: 'KeyN', ctrlKey: true }))).toBe('n');
  });
});
