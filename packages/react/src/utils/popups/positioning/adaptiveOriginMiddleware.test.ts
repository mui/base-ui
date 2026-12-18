import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectOverflow, platform } from '@floating-ui/react-dom';
import type { MiddlewareState, Placement, Rect } from '@floating-ui/react-dom';
import { adaptiveOrigin } from './adaptiveOriginMiddleware';

const referenceRect: Rect = { x: 0, y: 0, width: 32, height: 32 };
const floatingRect: Rect = { x: 0, y: 0, width: 324.25, height: 100.25 };

function createState(
  x: number,
  y: number,
  placement: Placement,
  transitionDuration: string,
): MiddlewareState {
  const floating = document.createElement('div');
  floating.style.transitionDuration = transitionDuration;
  document.body.append(floating);

  return {
    x,
    y,
    initialPlacement: placement,
    placement,
    strategy: 'absolute',
    middlewareData: {},
    elements: {
      reference: document.createElement('button'),
      floating,
    },
    rects: {
      reference: referenceRect,
      floating: floatingRect,
    },
    platform: { ...platform, detectOverflow, getOffsetParent: vi.fn() },
  };
}

describe('adaptiveOriginMiddleware', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it.each([
    { name: 'DPR 1', dpr: 1, expected: { left: 72, top: 10 } },
    { name: 'DPR 2', dpr: 2, expected: { left: 71.5, top: 10.5 } },
    { name: 'DPR 1.25', dpr: 1.25, expected: { left: 71.2, top: 10.4 } },
  ])('rounds the coordinates to device pixels at $name', async ({ dpr, expected }) => {
    vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(dpr);

    const result = await adaptiveOrigin.fn(createState(71.5, 10.3, 'top', '0s'));

    expect(result.data).toEqual(expected);
  });

  it.each([
    { name: 'bottom', expected: { left: 72, top: 10 } },
    { name: 'right', expected: { left: 72, top: 10 } },
    { name: 'top', expected: { left: 72, bottom: 'calc(100% - 110.25px)' } },
    { name: 'left', expected: { right: 'calc(100% - 396.25px)', top: 10 } },
  ] as const)(
    'positions a transitioning $name placement without measuring the offset parent',
    async ({ name, expected }) => {
      vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(1);
      const state = createState(71.5, 10.3, name, '0.2s');

      const result = await adaptiveOrigin.fn(state);

      expect(result.data).toEqual(expected);
      expect(state.platform.getOffsetParent).not.toHaveBeenCalled();
    },
  );
});
