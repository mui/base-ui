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
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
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

  it.each([{ name: 'bottom' }, { name: 'right' }] as const)(
    'skips offset parent measurement for a transitioning $name placement',
    async ({ name }) => {
      vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(1);
      const state = createState(71.5, 10.3, name, '0.2s');

      const result = await adaptiveOrigin.fn(state);

      expect(result).toEqual({ x: 72, y: 10, data: { sideX: 'left', sideY: 'top' } });
      expect(state.platform.getOffsetParent).not.toHaveBeenCalled();
    },
  );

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

  it.each([
    {
      name: 'the fractional visual viewport size',
      visualViewport: { width: 1001.6, height: 1003.2 },
      expected: { width: 1001.6, height: 1003.2 },
    },
    {
      name: 'the layout viewport size when the visual viewport is pinch-zoomed',
      visualViewport: { width: 500, height: 501 },
      expected: { width: 1002, height: 1003 },
    },
  ])('converts to the window edges using $name', async ({ visualViewport, expected }) => {
    vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(1.25);
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1002);
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(1003);
    vi.stubGlobal('visualViewport', visualViewport);
    const state = createState(72, 92, 'top', '0.2s');
    state.platform.getOffsetParent = vi.fn(async () => window);

    const result = await adaptiveOrigin.fn(state);

    expect(result.data?.sideY).toBe('bottom');
    expect(expected.height - (result.y ?? 0) - floatingRect.height).toBeCloseTo(92, 10);

    const leftResult = await adaptiveOrigin.fn({ ...state, placement: 'left' });

    expect(leftResult.data?.sideX).toBe('right');
    expect(expected.width - (leftResult.x ?? 0) - floatingRect.width).toBeCloseTo(72, 10);
  });
});
