import { describe, expect, it, vi } from 'vitest';
import { createRenderer } from '@mui/internal-test-utils';
import { platform as mockedPlatform } from './platform';
import { isJSDOM } from './testUtils';
import { useScrollLock } from './useScrollLock';

vi.mock('./platform', async (importOriginal) => {
  const { platform } = await importOriginal<typeof import('./platform')>();
  return {
    platform: {
      ...platform,
      engine: { ...platform.engine, webkit: true },
      os: { ...platform.os, ios: false },
    },
  };
});

function Lock() {
  useScrollLock();
  return null;
}

describe.skipIf(isJSDOM)('useScrollLock in WebKit', () => {
  const { render, clock } = createRenderer();
  clock.withFakeTimers();

  it.each([
    { name: 'locks at normal scale', scale: 1, expected: 'hidden' },
    { name: 'leaves a pinch-zoomed viewport alone', scale: 2, expected: 'scroll' },
  ])('$name with inset scrollbars', ({ scale, expected }) => {
    const html = document.documentElement;
    vi.spyOn(html, 'clientWidth', 'get').mockReturnValue(window.innerWidth - 12);
    vi.spyOn(window.visualViewport!, 'scale', 'get').mockReturnValue(scale);
    const previous = html.style.overflowY;
    html.style.overflowY = 'scroll';
    try {
      const { unmount } = render(<Lock />);
      clock.tick(1);
      expect(html.style.overflowY).toBe(expected);
      unmount();
      clock.tick(1);
      expect(html.style.overflowY).toBe('scroll');
    } finally {
      html.style.overflowY = previous;
    }
  });

  it('locks a pinch-zoomed viewport in other engines', () => {
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(
      window.innerWidth - 12,
    );
    vi.spyOn(window.visualViewport!, 'scale', 'get').mockReturnValue(2);
    vi.spyOn(mockedPlatform.engine, 'webkit', 'get').mockReturnValue(false);

    const { unmount } = render(<Lock />);
    clock.tick(1);

    expect(document.body.style.overflowY).toBe('hidden');

    unmount();
    clock.tick(1);

    expect(document.body.style.overflowY).toBe('');
  });

  it('only hides the overflow on iOS', () => {
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(
      window.innerWidth - 12,
    );
    vi.spyOn(mockedPlatform.os, 'ios', 'get').mockReturnValue(true);

    const { unmount } = render(<Lock />);
    clock.tick(1);

    expect(document.body.style.overflowY).toBe('hidden');
    expect(document.documentElement.style.scrollbarGutter).toBe('');

    unmount();
    clock.tick(1);

    expect(document.body.style.overflowY).toBe('');
  });

  it('keeps the original body padding through nested scroll locks without a scrollbar gap', () => {
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(window.innerWidth);
    const { style } = document.body;
    const previous = style.cssText;
    style.paddingRight = '12px';
    try {
      const { unmount: releaseFirst } = render(<Lock />);
      clock.tick(1);
      expect(style.overflowY).toBe('hidden');
      expect(style.paddingRight).toBe('12px');
      const { unmount: releaseSecond } = render(<Lock />);
      releaseFirst();
      clock.tick(1);
      expect(style.overflowY).toBe('hidden');
      releaseSecond();
      clock.tick(1);
      expect(style.overflowY).not.toBe('hidden');
      expect(style.paddingRight).toBe('12px');
    } finally {
      style.cssText = previous;
    }
  });
});
