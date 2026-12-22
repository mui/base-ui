'use client';
import * as React from 'react';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useTimeout } from '@base-ui/utils/useTimeout';
import { contains, getTarget } from '@base-ui/utils/shadowDom';
import type { BaseUIComponentProps, HTMLProps } from '../../internals/types';
import { ScrollAreaRootContext } from './ScrollAreaRootContext';
import { useRenderElement } from '../../internals/useRenderElement';
import { SCROLL_TIMEOUT } from '../constants';
import { getOffset } from '../utils/getOffset';
import { styleDisableScrollbar } from '../../utils/styles';
import { useBaseUiId } from '../../internals/useBaseUiId';
import { scrollAreaStateAttributesMapping } from './stateAttributes';
import { useCSPContext } from '../../internals/csp-context/CSPContext';
import * as ScrollAreaRootCssVars from './ScrollAreaRootCssVars';

const DEFAULT_COORDS = { x: 0, y: 0 };
const DEFAULT_SIZE = { width: 0, height: 0 };
const DEFAULT_OVERFLOW_EDGES = { xStart: false, xEnd: false, yStart: false, yEnd: false };
const DEFAULT_HIDDEN_STATE = { x: true, y: true, corner: true };

export type HiddenState = typeof DEFAULT_HIDDEN_STATE;
export type OverflowEdges = typeof DEFAULT_OVERFLOW_EDGES;
export type Size = typeof DEFAULT_SIZE;
export type Coords = typeof DEFAULT_COORDS;
type HandlePointerDown = ScrollAreaRootContext['handlePointerDown'];

/**
 * Groups all parts of the scroll area.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Scroll Area](https://base-ui.com/react/components/scroll-area)
 */
export const ScrollAreaRoot = React.forwardRef(function ScrollAreaRoot(
  componentProps: ScrollAreaRoot.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    render,
    className,
    overflowEdgeThreshold: overflowEdgeThresholdProp,
    style,
    ...elementProps
  } = componentProps;

  const { xStart, xEnd, yStart, yEnd } = normalizeOverflowEdgeThreshold(overflowEdgeThresholdProp);

  const rootId = useBaseUiId();

  const scrollYTimeout = useTimeout();
  const scrollXTimeout = useTimeout();

  const { nonce, disableStyleElements } = useCSPContext();

  const [hovering, setHovering] = React.useState(false);
  const [scrollingX, setScrollingX] = React.useState(false);
  const [scrollingY, setScrollingY] = React.useState(false);
  const [touchModality, setTouchModality] = React.useState(false);
  const [hasMeasuredScrollbar, setHasMeasuredScrollbar] = React.useState(false);
  const [cornerSize, setCornerSize] = React.useState<Size>(DEFAULT_SIZE);
  const [thumbSize, setThumbSize] = React.useState<Size>(DEFAULT_SIZE);
  const [overflowEdges, setOverflowEdges] = React.useState(DEFAULT_OVERFLOW_EDGES);
  const [hiddenState, setHiddenState] = React.useState(DEFAULT_HIDDEN_STATE);

  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const scrollbarYRef = React.useRef<HTMLDivElement | null>(null);
  const scrollbarXRef = React.useRef<HTMLDivElement | null>(null);
  const thumbYRef = React.useRef<HTMLDivElement | null>(null);
  const thumbXRef = React.useRef<HTMLDivElement | null>(null);
  const cornerRef = React.useRef<HTMLDivElement | null>(null);

  const dragRef = React.useRef<{
    pointerId: number;
    vertical: boolean;
    startPointer: number;
    startScroll: number;
    snapType: string;
  } | null>(null);
  const scrollPositionRef = React.useRef(DEFAULT_COORDS);

  function startScrolling(vertical: boolean) {
    const setScrolling = vertical ? setScrollingY : setScrollingX;
    const timeout = vertical ? scrollYTimeout : scrollXTimeout;

    setScrolling(true);
    timeout.start(SCROLL_TIMEOUT, () => {
      setScrolling(false);
    });
  }

  function getThumb(vertical: boolean) {
    return (vertical ? thumbYRef : thumbXRef).current;
  }

  const handleScroll = useStableCallback((viewportEl: HTMLElement) => {
    const { x, y } = scrollPositionRef.current;
    const { scrollLeft, scrollTop } = viewportEl;

    scrollPositionRef.current = { x: scrollLeft, y: scrollTop };

    if (scrollTop !== y) {
      startScrolling(true);
    }

    if (scrollLeft !== x) {
      startScrolling(false);
    }
  });

  const handlePointerDown = useStableCallback<HandlePointerDown>((event, vertical, rtl) => {
    if (event.button !== 0) {
      return;
    }

    // A live drag holds capture for the active pointer — ignore other pointers.
    // No capture means the release went missing entirely (silent capture drop
    // with an id that never reappears, e.g. a lost touch contact), so let the
    // new pointer take over the latch instead of leaving dragging dead.
    const activeDrag = dragRef.current;
    if (activeDrag && getThumb(activeDrag.vertical)?.hasPointerCapture(activeDrag.pointerId)) {
      return;
    }

    const viewportEl = viewportRef.current;
    const thumbEl = getThumb(vertical);
    const scrollbarEl = (vertical ? scrollbarYRef : scrollbarXRef).current;
    if (!viewportEl || !thumbEl || !scrollbarEl) {
      return;
    }

    const scrollProperty = vertical ? 'scrollTop' : 'scrollLeft';
    const startPointer = vertical ? event.clientY : event.clientX;
    // React can retarget a thumb press to the track host across a shadow boundary.
    const target = getTarget(event.nativeEvent) as Element | null;

    const onTrack = !contains(thumbEl, target);
    const ratio = onTrack ? getScrollRatio(scrollbarEl, thumbEl, vertical, startPointer) : 0;
    if (ratio === null) {
      return;
    }

    // Disable snapping before the jump. A new pointer taking over after a
    // lost capture must restore the original setting when it releases.
    const snapType = activeDrag ? activeDrag.snapType : viewportEl.style.scrollSnapType;
    if (!activeDrag) {
      viewportEl.style.scrollSnapType = 'none';
    }

    if (onTrack) {
      const scrollRatio = !vertical && rtl ? -(1 - ratio) : ratio;
      viewportEl[scrollProperty] = scrollRatio * getScrollDistance(viewportEl, vertical);
      handleScroll(viewportEl);
    }

    dragRef.current = {
      pointerId: event.pointerId,
      vertical,
      startPointer,
      startScroll: viewportEl[scrollProperty],
      snapType,
    };

    getThumb(vertical)?.setPointerCapture(event.pointerId);
  });

  const handlePointerUp = useStableCallback((event: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) {
      return;
    }

    dragRef.current = null;
    // Clear the drag's scrolling state immediately rather than waiting for the
    // `SCROLL_TIMEOUT` timer armed by the last drag move, so every release path
    // (real, `pointercancel`, or the missed-release fallback) behaves the same.
    (drag.vertical ? setScrollingY : setScrollingX)(false);

    if (viewportRef.current) {
      viewportRef.current.style.scrollSnapType = drag.snapType;
    }

    const thumb = getThumb(drag.vertical);
    // `pointercancel` releases capture implicitly, so guard against releasing a
    // capture we no longer hold (which would throw).
    if (thumb?.hasPointerCapture(event.pointerId)) {
      thumb.releasePointerCapture(event.pointerId);
    }
  });

  const handlePointerMove = useStableCallback((event: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) {
      return;
    }

    // The release can go missing entirely (e.g. the browser drops pointer
    // capture while the scrollbar is hidden mid-drag), leaving the drag
    // latched so a buttonless hover over the thumb scrolls the viewport.
    // Treat a move without the primary button held (`buttons` bit 1 unset)
    // as the missed release.
    if (event.buttons % 2 === 0) {
      handlePointerUp(event);
      return;
    }

    const { vertical } = drag;
    const viewportEl = viewportRef.current;
    const thumbEl = getThumb(vertical);
    const scrollbarEl = (vertical ? scrollbarYRef : scrollbarXRef).current;
    if (!viewportEl || !thumbEl || !scrollbarEl) {
      return;
    }

    const pointer = vertical ? event.clientY : event.clientX;
    const scrollRatio =
      getScrollRatio(scrollbarEl, thumbEl, vertical, pointer, drag.startPointer) ?? 0;
    const nextScroll = drag.startScroll + scrollRatio * getScrollDistance(viewportEl, vertical);
    viewportEl[vertical ? 'scrollTop' : 'scrollLeft'] = nextScroll;
    event.preventDefault();

    startScrolling(vertical);
  });

  function handleTouchModalityChange(event: React.PointerEvent) {
    setTouchModality(event.pointerType === 'touch');
  }

  function handlePointerEnterOrMove(event: React.PointerEvent) {
    handleTouchModalityChange(event);

    if (event.pointerType !== 'touch') {
      const isTargetRootChild = contains(rootRef.current, event.target as Element);
      setHovering(isTargetRootChild);
    }
  }

  const state: ScrollAreaRootState = React.useMemo(
    () => ({
      scrolling: scrollingX || scrollingY,
      hasOverflowX: !hiddenState.x,
      hasOverflowY: !hiddenState.y,
      overflowXStart: overflowEdges.xStart,
      overflowXEnd: overflowEdges.xEnd,
      overflowYStart: overflowEdges.yStart,
      overflowYEnd: overflowEdges.yEnd,
      cornerHidden: hiddenState.corner,
    }),
    [scrollingX, scrollingY, hiddenState.x, hiddenState.y, hiddenState.corner, overflowEdges],
  );

  const props: HTMLProps = {
    role: 'presentation',
    onPointerEnter: handlePointerEnterOrMove,
    onPointerMove: handlePointerEnterOrMove,
    onPointerDown: handleTouchModalityChange,
    onPointerLeave() {
      setHovering(false);
    },
    style: {
      position: 'relative',
      [ScrollAreaRootCssVars.scrollAreaCornerHeight as string]: `${cornerSize.height}px`,
      [ScrollAreaRootCssVars.scrollAreaCornerWidth as string]: `${cornerSize.width}px`,
    },
  };

  const element = useRenderElement('div', componentProps, {
    state,
    ref: [forwardedRef, rootRef],
    props: [props, elementProps],
    stateAttributesMapping: scrollAreaStateAttributesMapping,
  });

  const contextValue = React.useMemo(
    () => ({
      handlePointerDown,
      handlePointerMove,
      handlePointerUp,
      handleScroll,
      cornerSize,
      setCornerSize,
      thumbSize,
      setThumbSize,
      hasMeasuredScrollbar,
      setHasMeasuredScrollbar,
      touchModality,
      cornerRef,
      scrollingX,
      scrollingY,
      hovering,
      setHovering,
      viewportRef,
      scrollbarYRef,
      scrollbarXRef,
      thumbYRef,
      thumbXRef,
      rootId,
      hiddenState,
      setHiddenState,
      setOverflowEdges,
      viewportState: state,
      overflowEdgeThreshold: { xStart, xEnd, yStart, yEnd },
    }),
    [
      handlePointerDown,
      handlePointerMove,
      handlePointerUp,
      handleScroll,
      cornerSize,
      thumbSize,
      hasMeasuredScrollbar,
      touchModality,
      scrollingX,
      scrollingY,
      hovering,
      rootId,
      hiddenState,
      state,
      xStart,
      xEnd,
      yStart,
      yEnd,
    ],
  );

  return (
    <ScrollAreaRootContext.Provider value={contextValue}>
      {!disableStyleElements && styleDisableScrollbar.getElement(nonce)}
      {element}
    </ScrollAreaRootContext.Provider>
  );
});

export interface ScrollAreaRootState {
  /**
   * Whether the scroll area is being scrolled.
   */
  scrolling: boolean;
  /**
   * Whether horizontal overflow is present.
   */
  hasOverflowX: boolean;
  /**
   * Whether vertical overflow is present.
   */
  hasOverflowY: boolean;
  /**
   * Whether there is overflow on the inline start side for the horizontal axis.
   */
  overflowXStart: boolean;
  /**
   * Whether there is overflow on the inline end side for the horizontal axis.
   */
  overflowXEnd: boolean;
  /**
   * Whether there is overflow on the block start side.
   */
  overflowYStart: boolean;
  /**
   * Whether there is overflow on the block end side.
   */
  overflowYEnd: boolean;
  /**
   * Whether the scrollbar corner is hidden.
   */
  cornerHidden: boolean;
}

export interface ScrollAreaRootProps extends BaseUIComponentProps<'div', ScrollAreaRootState> {
  /**
   * The threshold in pixels that must be passed before the overflow edge attributes are applied.
   * Accepts a single number for all edges or an object to configure them individually.
   * @default 0
   */
  overflowEdgeThreshold?:
    | number
    | Partial<{
        xStart: number;
        xEnd: number;
        yStart: number;
        yEnd: number;
      }>
    | undefined;
}

export namespace ScrollAreaRoot {
  export type State = ScrollAreaRootState;
  export type Props = ScrollAreaRootProps;
}

// A track press positions the thumb under the pointer. A drag moves it
// relative to where the press landed, using the current track dimensions.
function getScrollRatio(
  scrollbarEl: HTMLElement,
  thumbEl: HTMLElement,
  vertical: boolean,
  pointer: number,
  startPointer?: number,
) {
  const axis = vertical ? 'y' : 'x';
  const scrollbarOffset = getOffset(scrollbarEl, 'padding', axis);
  const thumbOffset = getOffset(thumbEl, 'margin', axis);
  const thumbSize = vertical ? thumbEl.offsetHeight : thumbEl.offsetWidth;
  const trackSize = vertical ? scrollbarEl.offsetHeight : scrollbarEl.offsetWidth;
  const maxThumbOffset = trackSize - thumbSize - scrollbarOffset - thumbOffset;
  // A short or heavily padded track may leave no room for thumb travel.
  if (maxThumbOffset <= 0) {
    return null;
  }

  let delta: number;
  if (startPointer === undefined) {
    const rect = scrollbarEl.getBoundingClientRect();
    const position = pointer - (vertical ? rect.top : rect.left);
    delta = position - thumbSize / 2 - scrollbarOffset + thumbOffset / 2;
  } else {
    delta = pointer - startPointer;
  }

  return delta / maxThumbOffset;
}

function getScrollDistance(viewportEl: HTMLElement, vertical: boolean) {
  return vertical
    ? viewportEl.scrollHeight - viewportEl.clientHeight
    : viewportEl.scrollWidth - viewportEl.clientWidth;
}

function normalizeOverflowEdgeThreshold(
  threshold: ScrollAreaRoot.Props['overflowEdgeThreshold'] | undefined,
) {
  const thresholds =
    typeof threshold === 'number'
      ? { xStart: threshold, xEnd: threshold, yStart: threshold, yEnd: threshold }
      : threshold;

  return {
    xStart: Math.max(0, thresholds?.xStart || 0),
    xEnd: Math.max(0, thresholds?.xEnd || 0),
    yStart: Math.max(0, thresholds?.yStart || 0),
    yEnd: Math.max(0, thresholds?.yEnd || 0),
  };
}
