import { vi, expect, describe, beforeEach, afterEach, it } from 'vitest';
import { act } from '@mui/internal-test-utils';
import { Timeout } from '@base-ui/utils/useTimeout';
import { PopupTreeRegistry } from '../tree/PopupTreeRegistry';
import type { PopupNodeSnapshot } from '../tree/PopupTreeRegistry';
import { safePolygon } from './safePolygon';
import type { SafePolygonContext } from './safePolygon';

function createRect(left: number, top: number, width: number, height: number) {
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON() {
      return this;
    },
  } satisfies DOMRect;
}

function createMouseMoveEvent(
  clientX: number,
  clientY: number,
  target: EventTarget | null = null,
): MouseEvent {
  return {
    type: 'mousemove',
    clientX,
    clientY,
    relatedTarget: null,
    composedPath: () => [target],
  } as unknown as MouseEvent;
}

function createContext({
  domReference,
  floating,
  onClose,
  tree,
  placement = 'right',
  x = 2,
  y = 0,
}: {
  domReference: Element;
  floating: HTMLElement;
  onClose: () => void;
  tree: PopupTreeRegistry;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  x?: number;
  y?: number;
}): SafePolygonContext {
  return {
    x,
    y,
    side: placement,
    elements: { domReference, floating },
    timeout: new Timeout(),
    nodeId: 'root',
    onClose,
    tree,
  };
}

function createNodeSnapshot({
  domReference,
  floating,
  open,
}: {
  domReference: Element;
  floating: HTMLElement;
  open: boolean;
}): PopupNodeSnapshot {
  return {
    open,
    elements: { domReference, floating },
    rootStore: { context: {} },
  };
}

function createPlacementScenario(placement: 'top' | 'bottom' | 'left' | 'right') {
  const referenceRect = createRect(0, 0, 100, 100);

  switch (placement) {
    case 'top':
      return {
        referenceRect,
        floatingRect: createRect(0, -120, 100, 100),
        leavePoint: [50, 0] as const,
        troughPoint: [50, -10] as const,
        outsidePoint: [50, 150] as const,
      };
    case 'bottom':
      return {
        referenceRect,
        floatingRect: createRect(0, 120, 100, 100),
        leavePoint: [50, 100] as const,
        troughPoint: [50, 110] as const,
        outsidePoint: [50, -50] as const,
      };
    case 'left':
      return {
        referenceRect,
        floatingRect: createRect(-120, 0, 100, 100),
        leavePoint: [0, 50] as const,
        troughPoint: [-10, 50] as const,
        outsidePoint: [150, 50] as const,
      };
    case 'right':
      return {
        referenceRect,
        floatingRect: createRect(120, 0, 100, 100),
        leavePoint: [100, 50] as const,
        troughPoint: [110, 50] as const,
        outsidePoint: [-50, 50] as const,
      };
    default:
      return {
        referenceRect,
        floatingRect: createRect(120, 0, 100, 100),
        leavePoint: [100, 50] as const,
        troughPoint: [110, 50] as const,
        outsidePoint: [-50, 50] as const,
      };
  }
}

describe('safePolygon', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not close when a nested child is open', async () => {
    const domReference = document.createElement('button');
    const floating = document.createElement('div');
    domReference.getBoundingClientRect = () => createRect(0, 0, 100, 100);
    floating.getBoundingClientRect = () => createRect(120, 0, 100, 100);

    const tree = new PopupTreeRegistry();
    const onClose = vi.fn();
    const context = createContext({
      domReference,
      floating,
      onClose,
      tree,
    });

    const openChildContext = createNodeSnapshot({ domReference, floating, open: true });
    tree.addNode({ id: 'child', parentId: 'root', context: openChildContext });

    const handler = safePolygon(context);
    handler(createMouseMoveEvent(3, -1));

    await act(async () => {
      vi.advanceTimersByTime(50);
    });

    expect(onClose).toHaveBeenCalledTimes(0);
  });

  it('does not close when an open nested child is behind a contextless intermediary node', async () => {
    const domReference = document.createElement('button');
    const floating = document.createElement('div');
    domReference.getBoundingClientRect = () => createRect(0, 0, 100, 100);
    floating.getBoundingClientRect = () => createRect(120, 0, 100, 100);

    const tree = new PopupTreeRegistry();
    const onClose = vi.fn();
    const context = createContext({
      domReference,
      floating,
      onClose,
      tree,
    });

    const openChildContext = createNodeSnapshot({ domReference, floating, open: true });
    tree.addNode({ id: 'inline-root', parentId: 'root' });
    tree.addNode({ id: 'child', parentId: 'inline-root', context: openChildContext });

    const handler = safePolygon(context);
    handler(createMouseMoveEvent(3, -1));

    await act(async () => {
      vi.advanceTimersByTime(50);
    });

    expect(onClose).toHaveBeenCalledTimes(0);
  });

  it('closes after intent timeout when no nested child is open', async () => {
    const domReference = document.createElement('button');
    const floating = document.createElement('div');
    domReference.getBoundingClientRect = () => createRect(0, 0, 100, 100);
    floating.getBoundingClientRect = () => createRect(120, 0, 100, 100);

    const tree = new PopupTreeRegistry();
    const onClose = vi.fn();
    const context = createContext({
      domReference,
      floating,
      onClose,
      tree,
    });

    const closedChildContext = createNodeSnapshot({ domReference, floating, open: false });
    tree.addNode({ id: 'child', parentId: 'root', context: closedChildContext });

    const handler = safePolygon(context);
    handler(createMouseMoveEvent(3, -1));

    await act(async () => {
      vi.advanceTimersByTime(50);
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not close when a nested child opens during the intent timeout', async () => {
    const domReference = document.createElement('button');
    const floating = document.createElement('div');
    domReference.getBoundingClientRect = () => createRect(0, 0, 100, 100);
    floating.getBoundingClientRect = () => createRect(120, 0, 100, 100);

    const tree = new PopupTreeRegistry();
    const onClose = vi.fn();

    const handler = safePolygon(createContext({ domReference, floating, onClose, tree }));
    handler(createMouseMoveEvent(3, -1));
    vi.advanceTimersByTime(39);

    tree.addNode({
      id: 'child',
      parentId: 'root',
      context: createNodeSnapshot({ domReference, floating, open: true }),
    });
    vi.advanceTimersByTime(1);

    expect(onClose).not.toHaveBeenCalled();
  });

  it.each(['top', 'bottom', 'left', 'right'] as const)(
    'keeps open while moving through the trough on %s placement',
    (placement) => {
      const domReference = document.createElement('button');
      const floating = document.createElement('div');
      const scenario = createPlacementScenario(placement);

      domReference.getBoundingClientRect = () => scenario.referenceRect;
      floating.getBoundingClientRect = () => scenario.floatingRect;

      const tree = new PopupTreeRegistry();
      const onClose = vi.fn();
      const context = createContext({
        domReference,
        floating,
        onClose,
        tree,
        placement,
        x: scenario.leavePoint[0],
        y: scenario.leavePoint[1],
      });

      const handler = safePolygon(context);
      handler(createMouseMoveEvent(scenario.troughPoint[0], scenario.troughPoint[1]));

      expect(onClose).toHaveBeenCalledTimes(0);
    },
  );

  it.each(['top', 'bottom', 'left', 'right'] as const)(
    'closes when moving away from corridor on %s placement',
    (placement) => {
      const domReference = document.createElement('button');
      const floating = document.createElement('div');
      const scenario = createPlacementScenario(placement);

      domReference.getBoundingClientRect = () => scenario.referenceRect;
      floating.getBoundingClientRect = () => scenario.floatingRect;

      const tree = new PopupTreeRegistry();
      const onClose = vi.fn();
      const context = createContext({
        domReference,
        floating,
        onClose,
        tree,
        placement,
        x: scenario.leavePoint[0],
        y: scenario.leavePoint[1],
      });

      const handler = safePolygon(context);
      handler(createMouseMoveEvent(scenario.outsidePoint[0], scenario.outsidePoint[1]));

      expect(onClose).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    {
      name: 'right',
      referenceRect: createRect(0, 0, 100, 30),
      floatingRect: createRect(120, 0, 100, 200),
      leave: [100, 15],
      inside: [110, 100],
      outside: [110, 115],
    },
    {
      name: 'bottom',
      referenceRect: createRect(0, 0, 30, 100),
      floatingRect: createRect(0, 120, 200, 100),
      leave: [15, 100],
      inside: [100, 110],
      outside: [115, 110],
    },
  ] as const)(
    'stays open inside the diagonal polygon and closes just outside it on $name placement',
    ({ name: placement, referenceRect, floatingRect, leave, inside, outside }) => {
      const domReference = document.createElement('button');
      const floating = document.createElement('div');
      domReference.getBoundingClientRect = () => referenceRect;
      floating.getBoundingClientRect = () => floatingRect;

      const onClose = vi.fn();
      const context = createContext({
        domReference,
        floating,
        onClose,
        tree: new PopupTreeRegistry(),
        placement,
        x: leave[0],
        y: leave[1],
      });

      const handler = safePolygon(context);
      // Both points are outside the rectangular trough, so only the diagonal polygon keeps it open.
      handler(createMouseMoveEvent(inside[0], inside[1]));
      expect(onClose).not.toHaveBeenCalled();

      handler(createMouseMoveEvent(outside[0], outside[1]));
      expect(onClose).toHaveBeenCalledTimes(1);
    },
  );

  it('closes at once when the pointer leaves far beyond the floating element', () => {
    const domReference = document.createElement('button');
    const floating = document.createElement('div');
    domReference.getBoundingClientRect = () => createRect(100, 100, 60, 30);
    floating.getBoundingClientRect = () => createRect(100, 138, 160, 200);
    const onClose = vi.fn();

    const handler = safePolygon(
      createContext({
        domReference,
        floating,
        onClose,
        tree: new PopupTreeRegistry(),
        placement: 'bottom',
        x: 60,
        y: 115,
      }),
    );
    handler({ ...createMouseMoveEvent(60, 115, domReference), type: 'mouseleave' });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  function createHorizontalGap(triggerHeight: number, popupHeight: number) {
    const domReference = document.createElement('button');
    const floating = document.createElement('div');
    domReference.getBoundingClientRect = () => createRect(0, 0, 100, triggerHeight);
    floating.getBoundingClientRect = () => createRect(120, 0, 100, popupHeight);
    const onClose = vi.fn();
    const handler = safePolygon(
      createContext({
        domReference,
        floating,
        onClose,
        tree: new PopupTreeRegistry(),
        x: 100,
        y: 15,
      }),
    );
    return { floating, onClose, handler };
  }

  it.each([
    { name: 'taller popup', triggerHeight: 30, popupHeight: 200 },
    { name: 'taller trigger', triggerHeight: 200, popupHeight: 30 },
  ])(
    'limits the return path to the smaller element with a $name',
    ({ triggerHeight, popupHeight }) => {
      const { floating, onClose, handler } = createHorizontalGap(triggerHeight, popupHeight);

      handler(createMouseMoveEvent(125, 15, floating));
      // After landing, the strip between the two stays safe on the way back.
      handler(createMouseMoveEvent(110, 15));
      vi.advanceTimersByTime(100);
      expect(onClose).not.toHaveBeenCalled();

      handler(createMouseMoveEvent(110, 60));
      expect(onClose).toHaveBeenCalledTimes(1);
    },
  );

  it('cancels a pending close when the pointer lands inside the popup', () => {
    const { floating, onClose, handler } = createHorizontalGap(30, 200);
    handler(createMouseMoveEvent(110, 80));
    vi.advanceTimersByTime(10);
    handler(createMouseMoveEvent(125, 85, floating));
    vi.advanceTimersByTime(100);
    expect(onClose).not.toHaveBeenCalled();

    handler(createMouseMoveEvent(230, 85));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Positions are along the trigger's edge (0 to 100) and away from it toward the popup, which
  // starts 20px from the trigger. The polygon starts 1px further back for popups before the trigger.
  describe.each([
    { placement: 'top', wideEdge: -25.06, narrowEdge: 94.6 },
    { placement: 'bottom', wideEdge: -23.88, narrowEdge: 94.78 },
    { placement: 'left', wideEdge: -25.06, narrowEdge: 94.6 },
    { placement: 'right', wideEdge: -23.88, narrowEdge: 94.78 },
  ] as const)('on $placement placement', ({ placement, wideEdge, narrowEdge }) => {
    const isVertical = placement === 'top' || placement === 'bottom';
    const direction = placement === 'top' || placement === 'left' ? -1 : 1;

    function point(along: number, away: number): [number, number] {
      return isVertical ? [along, away * direction] : [away * direction, along];
    }

    function rect(alongStart: number, alongEnd: number, awayStart: number, awayEnd: number) {
      const [x1, y1] = point(alongStart, awayStart);
      const [x2, y2] = point(alongEnd, awayEnd);

      return createRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    }

    function createTravel(from: [number, number], popup: 'wide' | 'narrow' = 'wide') {
      const domReference = document.createElement('button');
      const floating = document.createElement('div');

      domReference.getBoundingClientRect = () => rect(0, 100, -30, 0);
      floating.getBoundingClientRect = () =>
        popup === 'wide' ? rect(-50, 150, 20, 80) : rect(20, 80, 20, 80);

      const onClose = vi.fn();
      const [x, y] = point(...from);

      const handler = safePolygon(
        createContext({
          domReference,
          floating,
          onClose,
          tree: new PopupTreeRegistry(),
          placement,
          x,
          y,
        }),
      );

      const move = (along: number, away: number) =>
        handler(createMouseMoveEvent(...point(along, away)));

      const leave = (element: Element, along: number, away: number) =>
        handler({ ...createMouseMoveEvent(...point(along, away), element), type: 'mouseleave' });

      return { domReference, floating, move, leave, onClose };
    }

    it('closes at once when the pointer leaves within 1px of the opposite edge', () => {
      const nearEdge = createTravel([50, -28]);
      nearEdge.leave(nearEdge.domReference, 50, -28);
      expect(nearEdge.onClose).not.toHaveBeenCalled();

      const atEdge = createTravel([50, -29]);
      atEdge.leave(atEdge.domReference, 50, -29);
      expect(atEdge.onClose).toHaveBeenCalledTimes(1);
    });

    it('gives the pointer 40ms to keep moving toward the popup', () => {
      const { move, onClose } = createTravel([50, 0]);

      move(-10, 15);
      vi.advanceTimersByTime(39);
      expect(onClose).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('closes once the pointer moves slower than 0.1px per millisecond', () => {
      const { move, onClose } = createTravel([50, 0]);

      move(-10, 15);
      vi.advanceTimersByTime(20);
      move(-7.9, 15);
      expect(onClose).not.toHaveBeenCalled();

      vi.advanceTimersByTime(20);
      move(-6, 15);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it.each([
      { popup: 'wide', from: [50, 0], away: 15, edge: wideEdge, inward: 0.3 },
      { popup: 'narrow', from: [95, 0], away: 10, edge: narrowEdge, inward: -0.2 },
    ] as const)(
      'keeps the popup open up to the edge of the polygon of a $popup popup',
      ({ popup, from, away, edge, inward }) => {
        const inside = createTravel([...from], popup);
        inside.move(edge + inward, away);
        expect(inside.onClose).not.toHaveBeenCalled();

        const outside = createTravel([...from], popup);
        outside.move(edge - inward, away);
        expect(outside.onClose).toHaveBeenCalledTimes(1);
      },
    );

    it('keeps the popup open within 1px of the gap', () => {
      const { move, onClose } = createTravel([95, 0]);

      move(5, -0.9);
      vi.advanceTimersByTime(100);
      expect(onClose).not.toHaveBeenCalled();

      move(5, -1.1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it.each([
      { name: 'stays open on the way to the popup', landed: false, closes: 0 },
      { name: 'closes at once after the pointer reached the popup', landed: true, closes: 1 },
    ])('$name when the pointer is beside the gap', ({ landed, closes }) => {
      const { floating, leave, move, onClose } = createTravel([95, 0], 'narrow');

      if (landed) {
        leave(floating, 50, 20);
      }

      const closesBefore = onClose.mock.calls.length;

      move(90, 10);

      expect(closesBefore).toBe(0);
      expect(onClose).toHaveBeenCalledTimes(closes);
    });

    it('closes at once when the pointer leaves the popup outside of the gap', () => {
      const { domReference, floating, leave, onClose } = createTravel([50, 0]);

      leave(domReference, 50, 0);
      expect(onClose).not.toHaveBeenCalled();

      leave(floating, -10, 15);

      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it('resets traversal state for a new handler invocation', () => {
    const domReference = document.createElement('button');
    const floating = document.createElement('div');
    const scenario = createPlacementScenario('right');

    domReference.getBoundingClientRect = () => scenario.referenceRect;
    floating.getBoundingClientRect = () => scenario.floatingRect;

    const tree = new PopupTreeRegistry();
    const onClose = vi.fn();
    const context = createContext({
      domReference,
      floating,
      onClose,
      tree,
      placement: 'right',
      x: scenario.leavePoint[0],
      y: scenario.leavePoint[1],
    });

    const firstHandler = safePolygon(context);
    firstHandler(createMouseMoveEvent(130, 50, floating));

    const secondHandler = safePolygon(context);
    secondHandler(createMouseMoveEvent(scenario.troughPoint[0], scenario.troughPoint[1]));

    expect(onClose).toHaveBeenCalledTimes(0);
  });
});
