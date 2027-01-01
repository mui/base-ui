import type * as React from 'react';
import { describe, expect, it } from 'vitest';
import type { InlineRectCoords } from './inlineRect';
import {
  createInlineAnchorRect,
  getInlineRectTriggerProps,
  updateInlineRectCoords,
} from './inlineRect';

type RectLike = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

function createTrigger(rects: RectLike[] | (() => RectLike[])) {
  const trigger = document.createElement('span');
  Object.defineProperty(trigger, 'getClientRects', {
    value: () => (typeof rects === 'function' ? rects() : rects),
  });
  return trigger;
}

function createMouseEvent(
  trigger: Element,
  clientX: number,
  clientY: number,
): React.MouseEvent<Element> {
  return {
    currentTarget: trigger,
    clientX,
    clientY,
  } as unknown as React.MouseEvent<Element>;
}

describe('inlineRect', () => {
  it('clears stored coords on focus', () => {
    const trigger = document.createElement('span');
    const coordsRef: React.MutableRefObject<InlineRectCoords | undefined> = {
      current: { x: 2, y: 3, lineIndex: undefined, element: trigger },
    };

    getInlineRectTriggerProps(coordsRef, false).onFocus?.({} as React.FocusEvent<Element>);

    expect(coordsRef.current).toBeUndefined();
  });

  it('stores undefined when the trigger does not wrap', () => {
    const trigger = createTrigger([
      { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 },
    ]);
    const coordsRef: React.MutableRefObject<InlineRectCoords | undefined> = {
      current: { x: 1, y: 1, lineIndex: 0, element: trigger },
    };

    getInlineRectTriggerProps(coordsRef, false).onMouseMove?.(createMouseEvent(trigger, 5, 5));

    expect(coordsRef.current).toBeUndefined();
  });

  it('updates stored coords on mouse move while closed', () => {
    const trigger = createTrigger([
      { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 },
      { left: 0, top: 20, right: 10, bottom: 30, width: 10, height: 10 },
    ]);
    const coordsRef: React.MutableRefObject<InlineRectCoords | undefined> = { current: undefined };

    getInlineRectTriggerProps(coordsRef, false).onMouseMove?.(createMouseEvent(trigger, 5, 25));

    expect(coordsRef.current).toEqual({ x: 5, y: 25, lineIndex: 1, element: trigger });
  });

  it('does not update stored coords on mouse move while open', () => {
    const trigger = createTrigger([
      { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 },
      { left: 0, top: 20, right: 10, bottom: 30, width: 10, height: 10 },
    ]);
    const coordsRef: React.MutableRefObject<InlineRectCoords | undefined> = {
      current: { x: 1, y: 1, lineIndex: 0, element: trigger },
    };

    getInlineRectTriggerProps(coordsRef, true).onMouseMove?.(createMouseEvent(trigger, 5, 25));

    expect(coordsRef.current).toEqual({ x: 1, y: 1, lineIndex: 0, element: trigger });
  });

  it('does not update stored coords on mouse enter while open', () => {
    const trigger = createTrigger([
      { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 },
      { left: 0, top: 20, right: 10, bottom: 30, width: 10, height: 10 },
    ]);
    const coordsRef: React.MutableRefObject<InlineRectCoords | undefined> = {
      current: { x: 1, y: 1, lineIndex: 0, element: trigger },
    };

    getInlineRectTriggerProps(coordsRef, true).onMouseEnter?.(createMouseEvent(trigger, 5, 25));

    expect(coordsRef.current).toEqual({ x: 1, y: 1, lineIndex: 0, element: trigger });
  });

  it('updates stored coords from a native mouse event while open', () => {
    const trigger = createTrigger([
      { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 },
      { left: 0, top: 20, right: 10, bottom: 30, width: 10, height: 10 },
    ]);
    const coordsRef: React.MutableRefObject<InlineRectCoords | undefined> = {
      current: { x: 1, y: 1, lineIndex: 0, element: trigger },
    };

    updateInlineRectCoords(coordsRef, trigger, 5, 25);

    expect(coordsRef.current).toEqual({ x: 5, y: 25, lineIndex: 1, element: trigger });
  });

  it('uses the rect from the hovered line', async () => {
    const rects: RectLike[] = [
      { left: 0, top: 0, right: 80, bottom: 10, width: 80, height: 10 },
      { left: 0, top: 20, right: 80, bottom: 30, width: 80, height: 10 },
      { left: 0, top: 40, right: 80, bottom: 50, width: 80, height: 10 },
    ];
    const trigger = createTrigger(rects);
    const getAnchorRect = createInlineAnchorRect({
      current: { x: 2, y: 23, lineIndex: 1, element: trigger },
    });

    expect(getAnchorRect(trigger as never, 'bottom')).toMatchObject({
      x: rects[1].left,
      y: rects[1].top,
      width: rects[1].width,
      height: rects[1].height,
    });
  });

  it('reuses the captured line index if client coordinates become stale', async () => {
    let rects: RectLike[] = [
      { left: 80, top: 0, right: 120, bottom: 10, width: 40, height: 10 },
      { left: 0, top: 20, right: 60, bottom: 30, width: 60, height: 10 },
    ];
    const trigger = createTrigger(() => rects);
    const coordsRef: React.MutableRefObject<InlineRectCoords | undefined> = { current: undefined };

    getInlineRectTriggerProps(coordsRef, false).onMouseEnter?.(createMouseEvent(trigger, 100, 5));

    rects = [
      { left: 80, top: 100, right: 120, bottom: 110, width: 40, height: 10 },
      { left: 0, top: 120, right: 60, bottom: 130, width: 60, height: 10 },
    ];

    expect(createInlineAnchorRect(coordsRef)(trigger as never, 'bottom')).toMatchObject({
      x: rects[0].left,
      y: rects[0].top,
      width: rects[0].width,
      height: rects[0].height,
    });
  });

  it('uses the edge-aligned rect for right placements', async () => {
    const rects: RectLike[] = [
      { left: 0, top: 0, right: 40, bottom: 10, width: 40, height: 10 },
      { left: 0, top: 20, right: 60, bottom: 30, width: 60, height: 10 },
      { left: 20, top: 40, right: 60, bottom: 50, width: 40, height: 10 },
    ];
    const trigger = createTrigger(rects);
    const getAnchorRect = createInlineAnchorRect({ current: undefined });

    expect(getAnchorRect(trigger as never, 'right')).toMatchObject({
      x: rects[0].left,
      y: rects[1].top,
      width: rects[1].right - rects[0].left,
      height: rects[2].bottom - rects[1].top,
    });
  });

  it('uses the edge-aligned rect for left placements', async () => {
    const rects: RectLike[] = [
      { left: 20, top: 0, right: 60, bottom: 10, width: 40, height: 10 },
      { left: 0, top: 20, right: 60, bottom: 30, width: 60, height: 10 },
      { left: 0, top: 40, right: 40, bottom: 50, width: 40, height: 10 },
    ];
    const trigger = createTrigger(rects);
    const getAnchorRect = createInlineAnchorRect({ current: undefined });

    expect(getAnchorRect(trigger as never, 'left')).toMatchObject({
      x: rects[1].left,
      y: rects[1].top,
      width: rects[1].right - rects[1].left,
      height: rects[2].bottom - rects[1].top,
    });
  });

  it('uses the fallback rect for disjoint two-line rects when coords miss', async () => {
    const rects: RectLike[] = [
      { left: 80, top: 0, right: 120, bottom: 10, width: 40, height: 10 },
      { left: 0, top: 20, right: 60, bottom: 30, width: 60, height: 10 },
    ];
    const trigger = createTrigger(rects);

    expect(
      createInlineAnchorRect({
        current: { x: 200, y: 200, lineIndex: undefined, element: trigger },
      })(trigger as never, 'bottom'),
    ).toMatchObject({
      x: rects[1].left,
      y: rects[0].top,
      width: rects[0].right - rects[1].left,
      height: rects[1].bottom - rects[0].top,
    });
  });

  it('does not create inline rects when the reference does not wrap', async () => {
    const trigger = createTrigger([
      { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 },
    ]);

    expect(createInlineAnchorRect({ current: undefined })(trigger as never, 'bottom')).toBe(null);
  });

  it('does not run when the reference has no client rects', () => {
    expect(createInlineAnchorRect({ current: undefined })({} as never, 'bottom')).toBe(null);
  });

  it('ignores stored coords from a different element', async () => {
    const previousTrigger = createTrigger([
      { left: 80, top: 0, right: 120, bottom: 10, width: 40, height: 10 },
      { left: 0, top: 20, right: 60, bottom: 30, width: 60, height: 10 },
    ]);
    const rects: RectLike[] = [
      { left: 80, top: 100, right: 120, bottom: 110, width: 40, height: 10 },
      { left: 0, top: 120, right: 60, bottom: 130, width: 60, height: 10 },
    ];
    const trigger = createTrigger(rects);
    const getAnchorRect = createInlineAnchorRect({
      current: { x: 100, y: 5, lineIndex: 0, element: previousTrigger },
    });

    expect(getAnchorRect(trigger as never, 'bottom')).toMatchObject({
      x: rects[1].left,
      y: rects[0].top,
      width: rects[1].width,
      height: rects[1].bottom - rects[0].top,
    });
  });

  it('accepts stored coords from a virtual reference context element', async () => {
    const rects: RectLike[] = [
      { left: 80, top: 0, right: 120, bottom: 10, width: 40, height: 10 },
      { left: 0, top: 20, right: 60, bottom: 30, width: 60, height: 10 },
    ];
    const trigger = createTrigger(rects);
    const reference = {
      contextElement: trigger,
      getClientRects: () => rects,
    };
    const getAnchorRect = createInlineAnchorRect({
      current: { x: 100, y: 5, lineIndex: 0, element: trigger },
    });

    expect(getAnchorRect(reference as never, 'bottom')).toMatchObject({
      x: rects[0].left,
      y: rects[0].top,
      width: rects[0].width,
      height: rects[0].height,
    });
  });
});
