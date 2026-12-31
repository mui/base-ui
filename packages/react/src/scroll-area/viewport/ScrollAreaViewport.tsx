'use client';
import * as React from 'react';
import { SafeReact } from '@base-ui/utils/safeReact';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { platform } from '@base-ui/utils/platform';
import { useTimeout } from '@base-ui/utils/useTimeout';
import { clamp } from '@base-ui/utils/clamp';
import { NOOP } from '@base-ui/utils/empty';
import type { BaseUIComponentProps } from '../../internals/types';
import { useScrollAreaRootContext } from '../root/ScrollAreaRootContext';
import { ScrollAreaViewportContext } from './ScrollAreaViewportContext';
import { useRenderElement } from '../../internals/useRenderElement';
import { useDirection } from '../../internals/direction-context/DirectionContext';
import { getOffset } from '../utils/getOffset';
import { MIN_THUMB_SIZE } from '../constants';
import { styleDisableScrollbar } from '../../utils/styles';
import { scrollAreaStateAttributesMapping } from '../root/stateAttributes';
import type { HiddenState, ScrollAreaRootState } from '../root/ScrollAreaRoot';
import { normalizeScrollOffset } from '../../utils/scrollEdges';
import { getFiniteAnimations } from '../../utils/getFiniteAnimations';
import * as ScrollAreaViewportCssVars from './ScrollAreaViewportCssVars';
import * as ScrollAreaScrollbarCssVars from '../scrollbar/ScrollAreaScrollbarCssVars';

const OVERFLOW_EDGE_VARS = [
  ScrollAreaViewportCssVars.scrollAreaOverflowXStart,
  ScrollAreaViewportCssVars.scrollAreaOverflowXEnd,
  ScrollAreaViewportCssVars.scrollAreaOverflowYStart,
  ScrollAreaViewportCssVars.scrollAreaOverflowYEnd,
];

// Registering a property restyles the whole document. Doing it before layout effects run lets
// that restyle share the commit's first style recalculation instead of repeating it.
// React 17 has no insertion effects.
const useStyleRegistrationEffect = SafeReact.useInsertionEffect ?? useIsoLayoutEffect;

// Module-level flag to ensure we only register the CSS properties once,
// regardless of how many Scroll Area components are mounted.
let scrollAreaOverflowVarsRegistered = false;

/**
 * Removes inheritance of the scroll area overflow CSS variables, which
 * improves rendering performance in complex scroll areas with deep subtrees.
 * Instead, each child must manually opt-in to using these properties by
 * specifying `inherit`.
 * See https://motion.dev/blog/web-animation-performance-tier-list
 * under the "Improving CSS variable performance" section.
 */
function removeCSSVariableInheritance() {
  if (
    scrollAreaOverflowVarsRegistered ||
    // With `inherits: false`, an element that opts in with `inherit` can keep a stale value in
    // WebKit when the viewport's value changes. `<ScrollArea.Content>` stops the inheritance
    // through a stylesheet rule instead (see `utils/styles`).
    // See https://bugs.webkit.org/show_bug.cgi?id=325900
    platform.engine.webkit
  ) {
    return;
  }

  if (typeof CSS !== 'undefined' && 'registerProperty' in CSS) {
    OVERFLOW_EDGE_VARS.forEach((name) => {
      try {
        CSS.registerProperty({
          name,
          syntax: '<length>',
          inherits: false,
          initialValue: '0px',
        });
      } catch {
        /* ignore already-registered */
      }
    });
  }

  scrollAreaOverflowVarsRegistered = true;
}

/**
 * The actual scrollable container of the scroll area.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Scroll Area](https://base-ui.com/react/components/scroll-area)
 */
export const ScrollAreaViewport = React.forwardRef(function ScrollAreaViewport(
  componentProps: ScrollAreaViewport.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    viewportRef,
    scrollbarYRef,
    scrollbarXRef,
    thumbYRef,
    thumbXRef,
    cornerRef,
    cornerSize,
    setCornerSize,
    setThumbSize,
    rootId,
    setHiddenState,
    hiddenState,
    setHasMeasuredScrollbar,
    handleScroll,
    touchModalityRef,
    setHovering,
    setOverflowEdges,
    overflowEdgeThreshold,
    viewportState,
  } = useScrollAreaRootContext();

  const direction = useDirection();

  const programmaticScrollRef = React.useRef(true);
  const lastMeasuredViewportMetricsRef = React.useRef<number[]>([]);

  const scrollEndTimeout = useTimeout();
  const waitForAnimationsTimeout = useTimeout();

  const computeThumbPosition = useStableCallback(() => {
    const viewportEl = viewportRef.current;
    if (!viewportEl) {
      return;
    }

    if (lastMeasuredViewportMetricsRef.current.length === 0) {
      if (typeof viewportEl.checkVisibility === 'function' && !viewportEl.checkVisibility()) {
        return;
      }
      setHasMeasuredScrollbar(true);
    }

    const metrics = getViewportMetrics(viewportEl);
    const [viewportHeight, contentHeight, viewportWidth, contentWidth] = metrics;
    lastMeasuredViewportMetricsRef.current = metrics;

    if (contentHeight === 0 || contentWidth === 0) {
      return;
    }

    const scrollbarYEl = scrollbarYRef.current;
    const scrollbarXEl = scrollbarXRef.current;
    const x = viewportWidth >= contentWidth;
    const y = viewportHeight >= contentHeight;
    const nextHiddenState: HiddenState = { x, y, corner: x || y };

    // Both stay 0 when either scrollbar is hidden.
    let nextCornerWidth = 0;
    let nextCornerHeight = 0;
    if (!nextHiddenState.corner) {
      nextCornerWidth = scrollbarYEl?.offsetWidth || 0;
      nextCornerHeight = scrollbarXEl?.offsetHeight || 0;
    }

    // Only subtract corner size from scrollbar dimensions if the corner hasn't been sized yet.
    // Once sized, the layout will already account for it.
    const cornerNotYetSized = cornerSize.width === 0 && cornerSize.height === 0;

    // Read both offsets before the first call writes its thumb styles; reading one afterwards
    // would force a style recalculation on every scroll event.
    const { scrollTop, scrollLeft } = viewportEl;

    const [thumbHeight, scrollTopFromStart, scrollTopFromEnd] = computeAxis(
      scrollTop,
      viewportHeight,
      contentHeight,
      scrollbarYEl,
      thumbYRef.current,
      true,
      false,
      nextHiddenState.y,
      cornerNotYetSized ? nextCornerHeight : 0,
    );
    const [thumbWidth, scrollLeftFromStart, scrollLeftFromEnd] = computeAxis(
      scrollLeft,
      viewportWidth,
      contentWidth,
      scrollbarXEl,
      thumbXRef.current,
      false,
      direction === 'rtl',
      nextHiddenState.x,
      cornerNotYetSized ? nextCornerWidth : 0,
    );

    // The setters below bail when the value is unchanged; otherwise a fresh object literal on
    // every scroll frame rebuilds the root context and re-renders every scroll-area part.
    setThumbSize((prevSize) => pickState(prevSize, { width: thumbWidth, height: thumbHeight }));

    const overflowMetricsPx = [
      scrollLeftFromStart,
      scrollLeftFromEnd,
      scrollTopFromStart,
      scrollTopFromEnd,
    ];

    OVERFLOW_EDGE_VARS.forEach((cssVar, index) => {
      viewportEl.style.setProperty(cssVar, `${overflowMetricsPx[index]}px`);
    });

    if (cornerRef.current) {
      setCornerSize((prevSize) =>
        pickState(prevSize, { width: nextCornerWidth, height: nextCornerHeight }),
      );
    }

    setHiddenState((prevState) => pickState(prevState, nextHiddenState));

    setOverflowEdges((prev) =>
      pickState(prev, {
        xStart: !nextHiddenState.x && scrollLeftFromStart > overflowEdgeThreshold.xStart,
        xEnd: !nextHiddenState.x && scrollLeftFromEnd > overflowEdgeThreshold.xEnd,
        yStart: !nextHiddenState.y && scrollTopFromStart > overflowEdgeThreshold.yStart,
        yEnd: !nextHiddenState.y && scrollTopFromEnd > overflowEdgeThreshold.yEnd,
      }),
    );
  });

  const observeResize = React.useCallback(
    (element: HTMLElement | null) => {
      if (!element) {
        // Removing the content can change overflow without resizing the viewport.
        // There is no replacement element to deliver a resize notification.
        computeThumbPosition();
        return undefined;
      }

      if (typeof ResizeObserver === 'undefined') {
        return undefined;
      }

      // Content mounted after the first measurement may bring a new scrollbar even if
      // the viewport dimensions haven't changed. Only skip the initial mount notification.
      let shouldMeasure = lastMeasuredViewportMetricsRef.current.length > 0;
      const resizeObserver = new ResizeObserver(() => {
        const viewport = viewportRef.current;
        if (
          viewport &&
          (shouldMeasure ||
            getViewportMetrics(viewport).join() !== lastMeasuredViewportMetricsRef.current.join())
        ) {
          computeThumbPosition();
        }
        shouldMeasure = true;
      });
      resizeObserver.observe(element);

      return () => {
        resizeObserver.disconnect();
      };
    },
    [computeThumbPosition, viewportRef],
  );

  useStyleRegistrationEffect(removeCSSVariableInheritance, []);

  useIsoLayoutEffect(() => {
    // Wait for scrollbar and thumb refs after hidden-state toggles, refresh math on direction
    // flips, and re-evaluate overflow edges when the threshold changes.
    queueMicrotask(computeThumbPosition);
  }, [
    computeThumbPosition,
    hiddenState,
    direction,
    overflowEdgeThreshold.xStart,
    overflowEdgeThreshold.xEnd,
    overflowEdgeThreshold.yStart,
    overflowEdgeThreshold.yEnd,
  ]);

  useIsoLayoutEffect(() => {
    // `onMouseEnter` doesn't fire upon load, so we need to check if the viewport is already
    // being hovered.
    if (viewportRef.current?.matches(':hover')) {
      setHovering(true);
    }
  }, [viewportRef, setHovering]);

  useIsoLayoutEffect(() => {
    const viewport = viewportRef.current;
    const disconnect = observeResize(viewport);
    if (!viewport || !disconnect) {
      return undefined;
    }

    // Wait for subtree animations to finish, then recompute thumb geometry that
    // may have been affected by transform-based animations.
    waitForAnimationsTimeout.start(0, () => {
      if (typeof viewport.getAnimations !== 'function') {
        return;
      }

      const animations = getFiniteAnimations(viewport, { subtree: true });
      if (animations.length === 0) {
        return;
      }

      // `allSettled` never rejects, but `computeThumbPosition` can still run against a
      // torn-down tree once the animations resolve. Swallow instead of leaking an unhandled
      // rejection; `void` alone would only silence the floating-promise lint.
      // Discard fulfilled Animation values so unfinished animations cannot retain their targets.
      Promise.allSettled(animations.map((animation) => animation.finished.then(NOOP)))
        .then(computeThumbPosition)
        .catch(() => {});
    });

    return () => {
      disconnect();
      waitForAnimationsTimeout.clear();
    };
  }, [computeThumbPosition, observeResize, viewportRef, waitForAnimationsTimeout]);

  function handleUserInteraction() {
    programmaticScrollRef.current = false;
  }

  const props: React.ComponentProps<'div'> = {
    ...(rootId && { 'data-id': `${rootId}-viewport` }),
    // https://accessibilityinsights.io/info-examples/web/scrollable-region-focusable/
    // Keep non-scrollable viewports out of tab order.
    tabIndex: hiddenState.x && hiddenState.y ? -1 : 0,
    className: styleDisableScrollbar.className,
    style: {
      overflow: 'scroll',
    },
    onScroll() {
      if (!viewportRef.current) {
        return;
      }

      computeThumbPosition();

      // WebKit consumes a touch that catches an in-flight momentum scroll or
      // rubber-band bounce without dispatching any DOM events for the whole
      // gesture (not even `touchstart`), so scrolls cannot be attributed to
      // the user through events. Treat every scroll in touch modality as
      // user-driven instead.
      if (touchModalityRef.current || !programmaticScrollRef.current) {
        handleScroll(viewportRef.current);
      }

      // Debounce the restoration of the programmatic flag so that it only
      // flips back to `true` once scrolling has come to a rest. This ensures
      // that momentum scrolling (where no further user-interaction events fire)
      // is still treated as user-driven.
      // 100 ms without scroll events ≈ scroll end
      // https://developer.mozilla.org/en-US/docs/Web/API/Element/scrollend_event
      scrollEndTimeout.start(100, () => {
        programmaticScrollRef.current = true;
      });
    },
    onWheel: handleUserInteraction,
    onPointerMove: handleUserInteraction,
    onPointerEnter: handleUserInteraction,
    onKeyDown: handleUserInteraction,
  };

  const element = useRenderElement('div', componentProps, {
    ref: [forwardedRef, viewportRef],
    state: viewportState,
    props: [props, componentProps],
    stateAttributesMapping: scrollAreaStateAttributesMapping,
  });

  return (
    <ScrollAreaViewportContext.Provider value={observeResize}>
      {element}
    </ScrollAreaViewportContext.Provider>
  );
});

export interface ScrollAreaViewportProps extends BaseUIComponentProps<
  'div',
  ScrollAreaViewportState
> {}

export interface ScrollAreaViewportState extends ScrollAreaRootState {}

export namespace ScrollAreaViewport {
  export type Props = ScrollAreaViewportProps;
  export type State = ScrollAreaViewportState;
}

function getViewportMetrics(viewportEl: HTMLElement) {
  return [
    viewportEl.clientHeight,
    viewportEl.scrollHeight,
    viewportEl.clientWidth,
    viewportEl.scrollWidth,
  ];
}

/**
 * Returns `prev` when `next` is shallow-equal to it so setState bails out and
 * scroll-frame updates don't rebuild the root context.
 */
function pickState<T extends object>(prev: T, next: T): T {
  for (const key in next) {
    if (prev[key as keyof T] !== next[key as keyof T]) {
      return next;
    }
  }

  return prev;
}

/**
 * Sizes and positions the thumb of one axis. Returns the thumb size followed by the scroll
 * distances from the start and end edges, which are 0 while the axis is hidden.
 */
function computeAxis(
  scroll: number,
  viewportSize: number,
  contentSize: number,
  scrollbarEl: HTMLElement | null,
  thumbEl: HTMLElement | null,
  vertical: boolean,
  rtl: boolean,
  hidden: boolean,
  cornerOffset: number,
): [thumbSize: number, scrollFromStart: number, scrollFromEnd: number] {
  const axis = vertical ? 'y' : 'x';
  const trackSize = (vertical ? scrollbarEl?.offsetHeight : scrollbarEl?.offsetWidth) || 0;
  const ratio = viewportSize / contentSize;
  const maxScroll = Math.max(0, contentSize - viewportSize);
  // RTL scrolls from 0 down to `-maxScroll`; measure from the inline start edge so the math is
  // direction-agnostic, then flip the resulting thumb offset back below.
  const scrollFromStart = rtl ? -scroll : scroll;
  // `normalizeScrollOffset` clamps internally.
  const fromStart = hidden ? 0 : normalizeScrollOffset(scrollFromStart, maxScroll);
  const fromEnd = hidden ? 0 : maxScroll - fromStart;

  const scrollbarOffset = getOffset(scrollbarEl, 'padding', axis);
  const thumbOffset = getOffset(thumbEl, 'margin', axis);
  const idealSize = (hidden ? 0 : viewportSize) - scrollbarOffset - thumbOffset;
  const maxSize = scrollbarEl ? Math.min(trackSize - cornerOffset, idealSize) : idealSize;
  const size = Math.max(MIN_THUMB_SIZE, maxSize * ratio);

  if (scrollbarEl && thumbEl) {
    const maxThumbOffset = trackSize - size - scrollbarOffset - thumbOffset;
    // On overscroll (Safari rubber-band only) the thumb shrinks against the pinned edge, damped by
    // `content / (content + overscroll)` to match native feedback.
    const clamped = clamp(scrollFromStart, 0, maxScroll);
    const overscroll = scrollFromStart - clamped;
    const shrunkSize = Math.max(
      MIN_THUMB_SIZE,
      (size * contentSize) / (contentSize + Math.abs(overscroll)),
    );

    // The size flows through the thumb-size variable; passing an empty string removes the
    // override, restoring the resting `var(...)` size.
    thumbEl.style.setProperty(
      vertical
        ? ScrollAreaScrollbarCssVars.scrollAreaThumbHeight
        : ScrollAreaScrollbarCssVars.scrollAreaThumbWidth,
      overscroll ? `${shrunkSize}px` : '',
    );

    // Slide proportionally; at the end edge push down by the shrink so the thumb stays pinned to
    // it, while a start overscroll pins to offset 0.
    const offset =
      (maxScroll ? (clamped / maxScroll) * maxThumbOffset : 0) +
      (overscroll > 0 ? size - shrunkSize : 0);
    const translate = rtl ? -offset : offset;
    thumbEl.style.transform = vertical
      ? `translate3d(0,${translate}px,0)`
      : `translate3d(${translate}px,0,0)`;
  }

  return [size, fromStart, fromEnd];
}
