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
import { useDirection } from '../../internals/direction-context/DirectionContext';
import type { TextDirection } from '../../internals/direction-context/DirectionContext';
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
  const direction = useDirection();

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

  const activePointerIdRef = React.useRef<number | null>(null);
  // The drag's axis, with its pointer coordinate and scroll offset at the press.
  const draggingVerticalRef = React.useRef(true);
  const startPointerRef = React.useRef(0);
  const startScrollRef = React.useRef(0);
  const scrollPositionRef = React.useRef(DEFAULT_COORDS);
  const savedSnapTypeRef = React.useRef<string | null>(null);

  function startScrolling(vertical: boolean) {
    const setScrolling = vertical ? setScrollingY : setScrollingX;
    const timeout = vertical ? scrollYTimeout : scrollXTimeout;

    setScrolling(true);
    timeout.start(SCROLL_TIMEOUT, () => {
      setScrolling(false);
    });
  }

  function getDraggedThumb() {
    return (draggingVerticalRef.current ? thumbYRef : thumbXRef).current;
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

  // A live drag holds capture for the active pointer, so other pointers are
  // ignored. No capture means the release went missing entirely (silent
  // capture drop with an id that never reappears, e.g. a lost touch contact),
  // so a new pointer may take over the latch instead of leaving dragging dead.
  function isDragCaptured() {
    const pointerId = activePointerIdRef.current;
    return pointerId !== null && getDraggedThumb()?.hasPointerCapture(pointerId) === true;
  }

  function getGestureElements(vertical: boolean) {
    const viewportEl = viewportRef.current;
    const thumbEl = (vertical ? thumbYRef : thumbXRef).current;
    const scrollbarEl = (vertical ? scrollbarYRef : scrollbarXRef).current;
    if (!viewportEl || !thumbEl || !scrollbarEl) {
      return null;
    }

    return { viewportEl, thumbEl, scrollbarEl };
  }

  const handlePointerDown = useStableCallback((event: React.PointerEvent, vertical: boolean) => {
    if (event.button !== 0 || isDragCaptured()) {
      return;
    }

    const elements = getGestureElements(vertical);
    if (!elements) {
      return;
    }

    const { viewportEl, thumbEl, scrollbarEl } = elements;
    // Presses on the thumb drag from where they landed; presses on the track
    // first jump the thumb under the pointer. React retargets the synthetic
    // event to the track host across a shadow boundary, so test the real target.
    const target = getTarget(event.nativeEvent) as Element | null;
    const pressedTrack = !contains(thumbEl, target);
    const geometry = getScrollbarGeometry(viewportEl, scrollbarEl, thumbEl, vertical);

    // A short or heavily padded track can drive the thumb's travel to zero or
    // negative once the thumb hits its `MIN_THUMB_SIZE` floor. Dividing by it
    // would yield a non-finite (`Infinity`/`NaN`) or inverted scroll position.
    if (pressedTrack && geometry.maxThumbOffset <= 0) {
      return;
    }

    // CSS scroll snap forces every programmatic scroll to land on a snap
    // point, making the jump and the drag quantize to snap points. Native
    // scrollbars suppress snapping until the pointer is released; restoring
    // the value on release re-snaps the viewport. A pointer taking over a
    // drag whose release went missing keeps the value saved by that drag.
    if (savedSnapTypeRef.current === null) {
      savedSnapTypeRef.current = viewportEl.style.scrollSnapType;
      viewportEl.style.scrollSnapType = 'none';
    }

    const scrollProperty = vertical ? 'scrollTop' : 'scrollLeft';

    if (pressedTrack) {
      const trackRect = scrollbarEl.getBoundingClientRect();
      const trackPressScroll = getTrackPressScroll(event, trackRect, geometry, direction);
      viewportEl[scrollProperty] = trackPressScroll;
      handleScroll(viewportEl);
    }

    activePointerIdRef.current = event.pointerId;
    draggingVerticalRef.current = vertical;
    startPointerRef.current = vertical ? event.clientY : event.clientX;
    startScrollRef.current = viewportEl[scrollProperty];

    thumbEl.setPointerCapture(event.pointerId);
  });

  const handlePointerUp = useStableCallback((event: React.PointerEvent) => {
    if (event.pointerId !== activePointerIdRef.current) {
      return;
    }

    activePointerIdRef.current = null;
    // Clear the drag's scrolling state immediately rather than waiting for the
    // `SCROLL_TIMEOUT` timer armed by the last drag move, so every release path
    // (real, `pointercancel`, or the missed-release fallback) behaves the same.
    (draggingVerticalRef.current ? setScrollingY : setScrollingX)(false);

    if (savedSnapTypeRef.current !== null) {
      if (viewportRef.current) {
        viewportRef.current.style.scrollSnapType = savedSnapTypeRef.current;
      }
      savedSnapTypeRef.current = null;
    }

    const thumb = getDraggedThumb();
    // `pointercancel` releases capture implicitly, so guard against releasing a
    // capture we no longer hold (which would throw).
    if (thumb?.hasPointerCapture(event.pointerId)) {
      thumb.releasePointerCapture(event.pointerId);
    }
  });

  const handlePointerMove = useStableCallback((event: React.PointerEvent) => {
    if (event.pointerId !== activePointerIdRef.current) {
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

    const vertical = draggingVerticalRef.current;
    const elements = getGestureElements(vertical);
    if (!elements) {
      return;
    }

    const { viewportEl, thumbEl, scrollbarEl } = elements;
    const { maxThumbOffset, maxScroll } = getScrollbarGeometry(
      viewportEl,
      scrollbarEl,
      thumbEl,
      vertical,
    );
    // See `handlePointerDown`: a non-positive thumb offset must not be divided by.
    const delta = (vertical ? event.clientY : event.clientX) - startPointerRef.current;
    const scrollRatio = maxThumbOffset <= 0 ? 0 : delta / maxThumbOffset;
    const nextScroll = startScrollRef.current + scrollRatio * maxScroll;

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

/**
 * Measures one scrollbar axis: how far the thumb can travel along its track,
 * the offsets that pointer positions on the track are corrected by, and how far
 * the viewport can scroll.
 */
function getScrollbarGeometry(
  viewportEl: HTMLElement,
  scrollbarEl: HTMLElement,
  thumbEl: HTMLElement,
  vertical: boolean,
) {
  const axis = vertical ? 'y' : 'x';
  const scrollbarOffset = getOffset(scrollbarEl, 'padding', axis);
  const thumbOffset = getOffset(thumbEl, 'margin', axis);
  const thumbSize = vertical ? thumbEl.offsetHeight : thumbEl.offsetWidth;
  const trackSize = vertical ? scrollbarEl.offsetHeight : scrollbarEl.offsetWidth;
  const maxScroll = vertical
    ? viewportEl.scrollHeight - viewportEl.clientHeight
    : viewportEl.scrollWidth - viewportEl.clientWidth;

  return {
    vertical,
    thumbSize,
    scrollbarOffset,
    thumbOffset,
    maxThumbOffset: trackSize - thumbSize - scrollbarOffset - thumbOffset,
    maxScroll,
  };
}

type ScrollbarGeometry = ReturnType<typeof getScrollbarGeometry>;

/**
 * Returns the scroll position that centers the thumb under a track press.
 * RTL tracks start at the inline end and scroll through negative `scrollLeft` values.
 */
function getTrackPressScroll(
  event: React.PointerEvent,
  trackRect: DOMRect,
  geometry: ScrollbarGeometry,
  direction: TextDirection,
) {
  const { vertical, thumbSize, scrollbarOffset, thumbOffset, maxThumbOffset, maxScroll } = geometry;
  const pointerOnTrack = vertical ? event.clientY - trackRect.top : event.clientX - trackRect.left;
  const thumbStart = pointerOnTrack - thumbSize / 2 - scrollbarOffset + thumbOffset / 2;
  const scrollRatio = thumbStart / maxThumbOffset;

  if (!vertical && direction === 'rtl') {
    return -(1 - scrollRatio) * maxScroll;
  }

  return scrollRatio * maxScroll;
}
