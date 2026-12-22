import { vi, expect, describe, beforeEach, afterEach, it } from 'vitest';
import { act } from '@mui/internal-test-utils';
import { Timeout } from '@base-ui/utils/useTimeout';
import { PopupTreeRegistry } from '../tree/PopupTreeRegistry';
import type { PopupNodeSnapshot } from '../tree/PopupTreeRegistry';
import { safePolygon } from './safePolygon';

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

function createHandler({
  domReference,
  floating,
  onClose,
  tree,
  x = 2,
  y = 0,
}: {
  domReference: Element;
  floating: HTMLElement;
  onClose: () => void;
  tree: PopupTreeRegistry;
  x?: number;
  y?: number;
}) {
  return safePolygon(
    domReference,
    floating,
    x,
    y,
    new Timeout(),
    () => tree.descendants('root').length > 0,
    onClose,
  );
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
    const context = {
      domReference,
      floating,
      onClose,
      tree,
    };

    const openChildContext = createNodeSnapshot({ domReference, floating, open: true });
    tree.addNode({ id: 'child', parentId: 'root', context: openChildContext });

    const handler = createHandler(context);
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
    const context = {
      domReference,
      floating,
      onClose,
      tree,
    };

    const openChildContext = createNodeSnapshot({ domReference, floating, open: true });
    tree.addNode({ id: 'inline-root', parentId: 'root' });
    tree.addNode({ id: 'child', parentId: 'inline-root', context: openChildContext });

    const handler = createHandler(context);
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
    const context = {
      domReference,
      floating,
      onClose,
      tree,
    };

    const closedChildContext = createNodeSnapshot({ domReference, floating, open: false });
    tree.addNode({ id: 'child', parentId: 'root', context: closedChildContext });

    const handler = createHandler(context);
    handler(createMouseMoveEvent(3, -1));

    await act(async () => {
      vi.advanceTimersByTime(50);
    });

    expect(onClose).toHaveBeenCalledTimes(1);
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
      const context = {
        domReference,
        floating,
        onClose,
        tree,
        x: scenario.leavePoint[0],
        y: scenario.leavePoint[1],
      };

      const handler = createHandler(context);
      handler(createMouseMoveEvent(scenario.troughPoint[0], scenario.troughPoint[1]));

      expect(onClose).toHaveBeenCalledTimes(0);
    },
  );

  it.each([
    { name: 'closes at once', distance: 40, calls: 1 },
    { name: 'waits', distance: 5, calls: 0 },
  ])(
    '$name when the pointer leaves $distance px beyond the floating element',
    ({ distance, calls }) => {
      const domReference = document.createElement('button');
      const floating = document.createElement('div');
      domReference.getBoundingClientRect = () => createRect(100, 100, 60, 30);
      floating.getBoundingClientRect = () => createRect(100, 138, 160, 200);
      const onClose = vi.fn();
      const x = 100 - distance;
      const y = 115;

      const handler = createHandler({
        domReference,
        floating,
        onClose,
        tree: new PopupTreeRegistry(),
        x,
        y,
      });
      handler({ ...createMouseMoveEvent(x, y, domReference), type: 'mouseleave' });

      expect(onClose).toHaveBeenCalledTimes(calls);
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
      const context = {
        domReference,
        floating,
        onClose,
        tree,
        x: scenario.leavePoint[0],
        y: scenario.leavePoint[1],
      };

      const handler = createHandler(context);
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
    ({ referenceRect, floatingRect, leave, inside, outside }) => {
      const domReference = document.createElement('button');
      const floating = document.createElement('div');
      domReference.getBoundingClientRect = () => referenceRect;
      floating.getBoundingClientRect = () => floatingRect;

      const onClose = vi.fn();
      const context = {
        domReference,
        floating,
        onClose,
        tree: new PopupTreeRegistry(),
        x: leave[0],
        y: leave[1],
      };

      const handler = createHandler(context);
      // Both points are outside the rectangular trough, so only the diagonal polygon keeps it open.
      handler(createMouseMoveEvent(inside[0], inside[1]));
      expect(onClose).not.toHaveBeenCalled();

      handler(createMouseMoveEvent(outside[0], outside[1]));
      expect(onClose).toHaveBeenCalledTimes(1);
    },
  );

  function createHorizontalGap(triggerHeight: number, popupHeight: number) {
    const domReference = document.createElement('button');
    const floating = document.createElement('div');
    domReference.getBoundingClientRect = () => createRect(0, 0, 100, triggerHeight);
    floating.getBoundingClientRect = () => createRect(120, 0, 100, popupHeight);
    const onClose = vi.fn();
    const handler = createHandler({
      domReference,
      floating,
      onClose,
      tree: new PopupTreeRegistry(),
      x: 100,
      y: 15,
    });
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
      // After landing, the shared strip stays safe on the way back. Moving
      // beyond the shorter edge should close even within the approach polygon.
      handler(createMouseMoveEvent(110, 15));
      vi.advanceTimersByTime(100);
      expect(onClose).not.toHaveBeenCalled();

      handler(createMouseMoveEvent(110, 60));
      expect(onClose).toHaveBeenCalledTimes(1);
    },
  );

  it('cancels a pending diagonal close when the pointer lands inside the popup', () => {
    const { floating, onClose, handler } = createHorizontalGap(30, 200);
    handler(createMouseMoveEvent(110, 80));
    vi.advanceTimersByTime(10);
    handler(createMouseMoveEvent(125, 85, floating));
    vi.advanceTimersByTime(100);
    expect(onClose).not.toHaveBeenCalled();

    handler(createMouseMoveEvent(230, 85));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('resets traversal state for a new handler invocation', () => {
    const domReference = document.createElement('button');
    const floating = document.createElement('div');
    const scenario = createPlacementScenario('right');

    domReference.getBoundingClientRect = () => scenario.referenceRect;
    floating.getBoundingClientRect = () => scenario.floatingRect;

    const tree = new PopupTreeRegistry();
    const onClose = vi.fn();
    const context = {
      domReference,
      floating,
      onClose,
      tree,
      x: scenario.leavePoint[0],
      y: scenario.leavePoint[1],
    };

    const firstHandler = createHandler(context);
    firstHandler(createMouseMoveEvent(130, 50, floating));

    const secondHandler = createHandler(context);
    secondHandler(createMouseMoveEvent(scenario.troughPoint[0], scenario.troughPoint[1]));

    expect(onClose).toHaveBeenCalledTimes(0);
  });
});
