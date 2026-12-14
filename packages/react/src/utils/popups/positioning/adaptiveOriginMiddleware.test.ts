import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MiddlewareState, Placement, Rect } from '@floating-ui/react-dom';
import { adaptiveOrigin } from './adaptiveOriginMiddleware';

const referenceRect: Rect = { x: 0, y: 0, width: 32, height: 32 };
const floatingRect: Rect = { x: 0, y: 0, width: 324, height: 100.3 };
const offsetParentSize = { width: 400, height: 300 };

function createState(
  x: number,
  y: number,
  placement: Placement,
  transitionDuration: string,
): MiddlewareState {
  const floating = document.createElement('div');
  floating.style.transitionDuration = transitionDuration;
  document.body.append(floating);
  const offsetParent = document.createElement('div');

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
    platform: {
      detectOverflow: vi.fn(),
      getElementRects: vi.fn(async () => ({ reference: referenceRect, floating: floatingRect })),
      getClippingRect: vi.fn(async () => referenceRect),
      getDimensions: vi.fn(async () => offsetParentSize),
      getOffsetParent: vi.fn(async () => offsetParent),
      isElement: vi.fn(async () => true),
    },
  };
}

describe('adaptiveOriginMiddleware', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it.each([
    { name: 'DPR 1', dpr: 1, expected: { x: 72, y: 10 } },
    { name: 'DPR 2', dpr: 2, expected: { x: 71.5, y: 10.5 } },
    { name: 'DPR 1.25', dpr: 1.25, expected: { x: 71.2, y: 10.4 } },
  ])('rounds the coordinates to device pixels at $name', async ({ dpr, expected }) => {
    vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(dpr);

    const result = await adaptiveOrigin.fn(createState(71.5, 10.3, 'bottom', '0s'));

    expect(result.x).toBeCloseTo(expected.x, 10);
    expect(result.y).toBeCloseTo(expected.y, 10);
  });

  it('keeps the top edge on a device pixel when a top placement is converted to bottom', async () => {
    vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(1);

    const result = await adaptiveOrigin.fn(createState(71.5, 10.3, 'top', '0.2s'));

    expect(result.data?.sideY).toBe('bottom');
    expect(result.x).toBe(72);
    expect(offsetParentSize.height - (result.y ?? 0) - floatingRect.height).toBeCloseTo(10, 10);
  });

  it('keeps the left edge on a device pixel when a left placement is converted to right', async () => {
    vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(2);
    const state = createState(71.3, 10.3, 'left', '0.2s');
    state.rects.floating = { ...floatingRect, width: 324.3 };

    const result = await adaptiveOrigin.fn(state);

    expect(result.data?.sideX).toBe('right');
    expect(offsetParentSize.width - (result.x ?? 0) - state.rects.floating.width).toBeCloseTo(
      71.5,
      10,
    );
  });
});
