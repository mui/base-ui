'use client';
import * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { AnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { Timeout } from '@base-ui/utils/useTimeout';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { warn } from '@base-ui/utils/warn';
import { ownerWindow } from '@base-ui/utils/owner';
import type { BaseUIComponentProps, HTMLProps } from '../../internals/types';
import type { StateAttributesMapping } from '../../internals/getStateAttributesProps';
import { useRenderElement } from '../../internals/useRenderElement';
import { resolveStyle } from '../../utils/resolveStyle';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { useOpenChangeComplete } from '../../internals/useOpenChangeComplete';
import { useAnimationsFinished } from '../../internals/useAnimationsFinished';
import * as CollapsiblePanelDataAttributes from './CollapsiblePanelDataAttributes';
import { useCollapsibleRootContext } from '../root/CollapsibleRootContext';
import type { TransitionStatus } from '../../internals/useTransitionStatus';

type AnimationType = 'css-transition' | 'css-animation' | 'none';

interface Dimensions {
  height: number | undefined;
  width: number | undefined;
}

const EMPTY_DIMENSIONS: Dimensions = {
  height: undefined,
  width: undefined,
};

/**
 * Opens, measures and closes the panel of a Collapsible or an Accordion item, and renders it.
 */
export function useCollapsiblePanel<State extends object>(
  elementProps: BaseUIComponentProps<'div', State & CollapsiblePanelTransitionState>,
  parameters: UseCollapsiblePanelParameters<State>,
) {
  const {
    externalRef,
    hiddenUntilFound,
    id: idParam,
    keepMounted,
    state: rootState,
    heightVariable,
    widthVariable,
    props,
    style,
    stateAttributesMapping,
  } = parameters;

  const {
    defaultPanelId,
    mounted,
    onOpenChange,
    open,
    setMounted,
    setOpen,
    setPanelIdState,
    transitionStatus,
  } = useCollapsibleRootContext();

  const registeredId = idParam || undefined;

  useIsoLayoutEffect(() => {
    setPanelIdState((currentId) => registeredId ?? (currentId === null ? undefined : currentId));
    return () => {
      setPanelIdState((currentId) => (currentId === registeredId ? null : currentId));
    };
  }, [registeredId, setPanelIdState]);

  const panelRef = React.useRef<HTMLDivElement | null>(null);
  // `null` until the first open or close transition needs the animation type.
  // Detecting it reads the computed style, so an idle mount leaves it unknown
  // instead of forcing a style recalculation of the page during the commit.
  const animationTypeRef = React.useRef<AnimationType | null>(null);
  const [dimensions, setDimensions] = React.useState<Dimensions>(EMPTY_DIMENSIONS);
  const lastMeasuredDimensionsRef = React.useRef<Dimensions>(EMPTY_DIMENSIONS);
  // `beforematch` should reveal the matched content immediately, so the next
  // open cycle skips author-defined motion once and then returns to normal.
  const shouldSkipNextOpenRef = React.useRef(false);
  // Keyframe mount animations on initially open panels cause a visible layout
  // shift during the server-rendered first paint, so suppress that first open
  // lifecycle until the panel has been closed once.
  const shouldPreventMountAnimationRef = React.useRef(open);
  // React.Activity tears down Effects while preserving state, so revealing an
  // already-open panel would otherwise replay its CSS keyframe open animation.
  const shouldPreventActivityResumeAnimationRef = React.useRef(false);
  // Some open paths intentionally bypass motion, but the shared root transition
  // status still advances asynchronously. Override the panel to idle so its data
  // attributes and dimension cleanup reflect the immediate open state.
  const [forcePanelIdle, setForcePanelIdle] = React.useState(false);
  const pendingTemporaryStyleRestoreRef = React.useRef<(() => void) | null>(null);

  const mergedPanelRef = useMergedRefs(externalRef, panelRef);
  const latestOpenRef = useValueAsRef(open);
  // Only used to handle panel close
  const runOnceCloseAnimationsFinish = useAnimationsFinished(panelRef);

  const hidden = !open && !mounted;
  const panelTransitionStatus = forcePanelIdle ? 'idle' : transitionStatus;
  const shouldPreventOpenAnimation =
    open &&
    // These 2 refs are safe to read in render, they are only written from committed
    // layout/effect paths and gate one-shot motion suppression for the next open
    // lifecycle. They intentionally expose the last committed motion snapshot.
    (shouldPreventMountAnimationRef.current || shouldPreventActivityResumeAnimationRef.current);
  const renderedDimensions =
    !open &&
    mounted &&
    // These 2 refs are also safe to read in render, both hold the last committed
    // animation mode and measurement. This fallback only restores a previously
    // measured pixel size after the live dimensions state has been reset back to `auto`.
    animationTypeRef.current === 'css-animation' &&
    dimensions.height === undefined &&
    dimensions.width === undefined
      ? lastMeasuredDimensionsRef.current
      : dimensions;
  // An unknown animation type (no transition has run yet) persists the
  // starting style like a transition panel does. The `beforematch` handler
  // removes it synchronously before the browser measures the reveal.
  const shouldPersistHiddenTransitionStyles =
    hiddenUntilFound && hidden && animationTypeRef.current !== 'css-animation';

  // Measured dimensions are reused later when CSS keyframe closes need a pixel
  // size after the rendered dimensions have been reset back to `auto`.
  const setMeasuredDimensions = useStableCallback((nextDimensions: Dimensions) => {
    lastMeasuredDimensionsRef.current = nextDimensions;
    setDimensions(nextDimensions);
  });

  const restorePendingTemporaryStyle = useStableCallback(() => {
    pendingTemporaryStyleRestoreRef.current?.();
    pendingTemporaryStyleRestoreRef.current = null;
  });

  const handleEffectTeardown = useStableCallback(() => {
    // React.Activity unmounts Effects while preserving component state. If that
    // teardown happens while an already-open keyframe panel is visible, remember
    // to suppress the replayed open animation on the next committed reveal.
    if (open && mounted && animationTypeRef.current === 'css-animation') {
      shouldPreventActivityResumeAnimationRef.current = true;
    }

    restorePendingTemporaryStyle();
  });

  useIsoLayoutEffect(() => {
    // `forcePanelIdle` is only a temporary override for open paths that skip
    // motion. Keep it active while the shared root still reports `starting`,
    // then drop it once the root transition state catches up.
    if (forcePanelIdle && transitionStatus !== 'starting') {
      setForcePanelIdle(false);
    }
  }, [forcePanelIdle, transitionStatus]);

  React.useEffect(() => handleEffectTeardown, [handleEffectTeardown]);

  useIsoLayoutEffect(() => {
    // A render function can remove the panel on close. Clear one-shot open animation
    // suppression even without an element, so the next open animates normally.
    if (!open) {
      shouldPreventMountAnimationRef.current = false;
      shouldPreventActivityResumeAnimationRef.current = false;
    }

    const panel = panelRef.current;
    if (!panel) {
      return undefined;
    }

    // `beforematch` can temporarily force a `0s` motion duration so the matched
    // content reveals immediately. Restore the authored duration before detecting
    // the next close animation type, otherwise that first close is misread as
    // "no motion" and the close transition or keyframe gets skipped.
    if (!open) {
      restorePendingTemporaryStyle();
    }

    // Only an open or close transition needs the animation type. Reading it
    // calls `getComputedStyle`, which forces the browser to recalculate the
    // style of the whole page inside this layout effect, so an idle panel
    // (open and settled, or closed and kept mounted) skips the read and
    // detects the type lazily when `open` next changes. The first close of an
    // initially open panel still starts from a measured pixel size: the close
    // branch below measures and caches the dimensions in this same layout
    // effect, before the ending styles are applied in the next frame.
    const needsAnimationType =
      (open && transitionStatus === 'starting') ||
      (!open && mounted && (transitionStatus === 'idle' || transitionStatus === 'starting')) ||
      (mounted && transitionStatus === 'ending');

    if (!needsAnimationType) {
      return undefined;
    }

    const animationType = getAnimationType(panel, shouldPreventOpenAnimation);
    animationTypeRef.current = animationType;

    // Handle the opening pass: measure the expanded size and, when necessary,
    // neutralize author-defined motion so the panel can open immediately.
    if (open && transitionStatus === 'starting') {
      // `beforematch` opens should reveal the panel immediately so find-in-page
      // does not wait for the author-defined transition or animation to finish.
      const skipNextOpen = shouldSkipNextOpenRef.current;
      shouldSkipNextOpenRef.current = false;

      const restoreLayoutStyles =
        animationType === 'css-transition' ? resetLayoutStyles(panel) : undefined;
      setMeasuredDimensions(getDimensions(panel));

      if (skipNextOpen && animationType !== 'none') {
        const restoreDuration = setTemporaryStyle(
          panel,
          animationType === 'css-transition' ? 'transition-duration' : 'animation-duration',
          '0s',
        );
        restorePendingTemporaryStyle();
        pendingTemporaryStyleRestoreRef.current = restoreDuration;
      }

      if (skipNextOpen || animationType === 'none') {
        setForcePanelIdle(true);
      }

      return restoreLayoutStyles;
    }

    if (!open && mounted && (transitionStatus === 'idle' || transitionStatus === 'starting')) {
      // Capture the current size as soon as close is requested, before the
      // deferred ending phase applies closed styles. This keeps close transitions
      // starting from a measured pixel value, including interrupted opens and the
      // first close of an initially open panel, whose size is measured here
      // instead of being cached on mount. `setMeasuredDimensions` also caches
      // the size in `lastMeasuredDimensionsRef` for the rendered-dimensions
      // fallback used by keyframe closes.
      if (animationType === 'none') {
        setDimensions(EMPTY_DIMENSIONS);
        setMounted(false);
      } else {
        setMeasuredDimensions(getDimensions(panel));
      }
    } else if (transitionStatus === 'ending') {
      // Reachable when `transitionStatus` already flipped to `ending` before this effect ran, so
      // the close branch above was skipped. Without motion or a measurable size there is nothing
      // to wait for, so unmount here instead of deferring to the animation-finished path below.
      const nextDimensions = animationType !== 'none' && getDimensions(panel);

      if (nextDimensions && (nextDimensions.height > 0 || nextDimensions.width > 0)) {
        setMeasuredDimensions(nextDimensions);
      } else {
        setMounted(false);
      }
    }

    return undefined;
  }, [
    mounted,
    open,
    restorePendingTemporaryStyle,
    setMeasuredDimensions,
    setMounted,
    shouldPreventOpenAnimation,
    transitionStatus,
  ]);

  useOpenChangeComplete({
    enabled: open && mounted && panelTransitionStatus === 'idle',
    open: true,
    ref: panelRef,
    onComplete() {
      // `useOpenChangeComplete` only aborts from its effect cleanup, which React runs in the
      // post-paint passive flush. An animation's `finished` microtask can resolve after the render
      // that set `open` to `false` but before that cleanup, so re-check the latest value here.
      // Clearing the measured size in that window would make the close transition start from
      // `height: 0` instead of the expanded pixel height.
      if (open) {
        setDimensions(EMPTY_DIMENSIONS);
      }
    },
  });

  // Closing panels need extra sequencing beyond `useOpenChangeComplete`.
  // This passive effect runs after the `ending` render has committed, so
  // `[data-ending-style]` is already present. Chrome can still register the
  // exit transition one frame later when an Accordion closes one item while
  // opening another, so wait one frame before watching animations.
  // See https://github.com/mui/base-ui/issues/3099
  React.useEffect(() => {
    if (open || !mounted || panelTransitionStatus !== 'ending') {
      return undefined;
    }

    function handleComplete() {
      // Same post-paint race as the `useOpenChangeComplete` callback above, except `open` is
      // captured by this effect's closure and always `false` here, so read the latest value from
      // a ref. Unmounting a panel that has already reopened would drop it from the DOM.
      if (latestOpenRef.current) {
        return;
      }

      setMounted(false);
      setDimensions(EMPTY_DIMENSIONS);
    }

    if (!panelRef.current) {
      // A render function can drop the panel element while it closes. There is nothing left
      // to animate, so finish closing instead of staying in the ending phase.
      handleComplete();
      return undefined;
    }

    const abortController = new AbortController();
    const endingStyleFrame = AnimationFrame.request(() => {
      runOnceCloseAnimationsFinish(handleComplete, abortController.signal);
    });

    return () => {
      AnimationFrame.cancel(endingStyleFrame);
      abortController.abort();
    };
  }, [
    latestOpenRef,
    mounted,
    open,
    panelTransitionStatus,
    runOnceCloseAnimationsFinish,
    setMounted,
  ]);

  useIsoLayoutEffect(() => {
    // React only supports a boolean for the `hidden` attribute and forces
    // legit string values to booleans so we have to force it back in the DOM
    // when necessary: https://github.com/react/react/issues/24740
    if (hiddenUntilFound && hidden) {
      panelRef.current?.setAttribute('hidden', 'until-found');
    }
  }, [hidden, hiddenUntilFound]);

  React.useEffect(
    function registerBeforeMatchListener() {
      const panel = panelRef.current;
      if (!panel) {
        return undefined;
      }

      const revealDecisionTimeout = Timeout.create();
      let revertRevealFrame = -1;

      // Reverting must wait until the browser has measured the match, and React
      // cannot do it: it keeps rendering the same `hidden` and `data-starting-style`
      // props while the panel stays closed, so it never rewrites attributes that were
      // changed behind its back (the browser removes `hidden` as part of the reveal).
      //
      // Whether the open arrived is decided in a task, not a frame: `setOpen` has
      // already scheduled React's own task by the time the timeout is queued, so the
      // decision drains after the commit even when a busy main thread delays both,
      // whereas a rendering update could preempt the still-queued commit and make an
      // animation frame read a stale value. When the consumer ignores the open, no
      // commit is ever scheduled and the decision holds. The DOM revert then runs
      // in a frame so it stays atomic with respect to paint.
      const scheduleRevealRevert = (
        revertSkippedMotion: boolean,
        restoreStartingStyle: boolean,
      ) => {
        revealDecisionTimeout.start(0, () => {
          if (latestOpenRef.current) {
            return;
          }

          revertRevealFrame = AnimationFrame.request(() => {
            if (latestOpenRef.current) {
              return;
            }

            if (revertSkippedMotion) {
              // The open never happened, so the next one is an ordinary open that
              // should keep its author-defined motion.
              shouldSkipNextOpenRef.current = false;
            }

            if (restoreStartingStyle) {
              panel.setAttribute(CollapsiblePanelDataAttributes.startingStyle, '');
            }

            panel.setAttribute('hidden', 'until-found');
          });
        });
      };

      // Declared as a `const` after the null check so `panel` stays narrowed: the
      // handler must touch the same element the listener is attached to.
      const handleBeforeMatch = (event: Event) => {
        const eventDetails = createChangeEventDetails(REASONS.none, event);

        onOpenChange(true, eventDetails);

        if (eventDetails.isCanceled) {
          // A canceled reveal means the panel must stay hidden, so undo the
          // browser's removal of `hidden` and keep the content searchable.
          scheduleRevealRevert(false, false);
          return;
        }

        shouldSkipNextOpenRef.current = true;

        // The browser removes `hidden` and measures the match in the same task that
        // dispatches this event, while the React state update below only lands in a
        // later one. Panels kept collapsed by persisted starting styles would still
        // be zero-sized at that point and the match highlight is dropped, so drop
        // those styles synchronously here.
        const hadStartingStyle = panel.hasAttribute(CollapsiblePanelDataAttributes.startingStyle);
        panel.removeAttribute(CollapsiblePanelDataAttributes.startingStyle);

        setOpen(true);

        // A controlled panel whose `onOpenChange` is ignored never receives the open
        // state, so return it to the fully closed state once the browser has measured.
        scheduleRevealRevert(true, hadStartingStyle);
      };

      const cleanupBeforeMatchListener = addEventListener(panel, 'beforematch', handleBeforeMatch);

      return () => {
        revealDecisionTimeout.clear();
        AnimationFrame.cancel(revertRevealFrame);
        cleanupBeforeMatchListener();
      };
    },
    [latestOpenRef, onOpenChange, setOpen],
  );

  const { height, width } = renderedDimensions;

  const state = { ...rootState, transitionStatus: panelTransitionStatus };
  const resolvedStyle = resolveStyle(style, state);

  const element = useRenderElement('div', elementProps, {
    state,
    ref: mergedPanelRef,
    props: [
      {
        ...(shouldPersistHiddenTransitionStyles
          ? { [CollapsiblePanelDataAttributes.startingStyle]: '' }
          : undefined),
        hidden,
        id: idParam ?? defaultPanelId,
        style: {
          [heightVariable]: height === undefined ? 'auto' : `${height}px`,
          [widthVariable]: width === undefined ? 'auto' : `${width}px`,
        },
        ...props,
      },
      elementProps,
      resolvedStyle ? { style: resolvedStyle } : undefined,
      // Resolve the public `style` prop so temporary `animationName: 'none'`
      // can still win after user's inline styles have been merged.
      shouldPreventOpenAnimation ? { style: { animationName: 'none' } } : undefined,
    ],
    stateAttributesMapping,
  });

  return keepMounted || hiddenUntilFound || mounted || open ? element : null;
}

function getDimensions(element: HTMLElement) {
  return {
    height: element.scrollHeight,
    width: element.scrollWidth,
  };
}

function getAnimationType(
  element: HTMLElement,
  hasSuppressedMountAnimation: boolean,
): AnimationType {
  const panelStyles = ownerWindow(element).getComputedStyle(element);
  const hasAnimation =
    (panelStyles.animationName
      .split(',')
      .map((name) => name.trim())
      .some((name) => name !== '' && name !== 'none') ||
      hasSuppressedMountAnimation) &&
    hasNonZeroDuration(panelStyles.animationDuration);
  const hasTransition = hasNonZeroDuration(panelStyles.transitionDuration);

  if (hasTransition) {
    if (hasAnimation) {
      /* istanbul ignore else -- `process.env.NODE_ENV` is a build-time constant under test */
      if (process.env.NODE_ENV !== 'production') {
        warn(
          'CSS transitions and CSS animations both detected on Collapsible or Accordion panel.',
          'Only one of either animation type should be used.',
        );
      }
    }

    return 'css-transition';
  }

  return hasAnimation ? 'css-animation' : 'none';
}

function hasNonZeroDuration(value: string) {
  return value.split(',').some((part) => Number.parseFloat(part) > 0);
}

/**
 * Temporarily overrides an inline style property and returns a cleanup that
 * restores the previous inline value and priority.
 * @param element - The element whose inline style should be updated.
 * @param property - The CSS property name to override.
 * @param value - The temporary value to assign.
 * @returns A cleanup function that restores the original inline style state.
 */
function setTemporaryStyle(element: HTMLElement, property: string, value: string): () => void {
  const previousValue = element.style.getPropertyValue(property);
  const previousPriority = element.style.getPropertyPriority(property);

  element.style.setProperty(property, value);

  // Setting an empty value removes the property.
  return () => element.style.setProperty(property, previousValue, previousPriority);
}

/**
 * Temporarily resets inline alignment styles that can distort scroll-based
 * size measurements, then restores them on the next animation frame.
 * @param element - The panel element being measured.
 * @returns A cleanup function that cancels the scheduled restore and reapplies
 * the original inline layout styles immediately.
 */
function resetLayoutStyles(element: HTMLElement): () => void {
  const originalLayoutStyles = {
    'justify-content': element.style.justifyContent,
    'align-items': element.style.alignItems,
    'align-content': element.style.alignContent,
    'justify-items': element.style.justifyItems,
  };

  Object.keys(originalLayoutStyles).forEach((key) => {
    element.style.setProperty(key, 'initial', 'important');
  });

  function restoreLayoutStyles() {
    Object.entries(originalLayoutStyles).forEach(([key, value]) => {
      element.style.setProperty(key, value);
    });
  }

  const frame = AnimationFrame.request(restoreLayoutStyles);

  return () => {
    AnimationFrame.cancel(frame);
    restoreLayoutStyles();
  };
}

interface CollapsiblePanelTransitionState {
  transitionStatus: TransitionStatus;
}

export interface UseCollapsiblePanelParameters<State> {
  externalRef: React.ForwardedRef<HTMLDivElement>;
  /**
   * Allows the browser's built-in page search to find and expand the panel contents.
   *
   * Overrides the `keepMounted` prop and uses `hidden="until-found"`
   * to hide the element without removing it from the DOM.
   */
  hiddenUntilFound: boolean;
  /**
   * The `id` attribute of the panel. Falls back to the generated default when nullish.
   */
  id: React.HTMLAttributes<Element>['id'];
  /**
   * Whether to keep the element in the DOM while the panel is closed.
   * This prop is ignored when `hiddenUntilFound` is used.
   */
  keepMounted: boolean;
  /**
   * The state of the item, without the panel's own transition status.
   */
  state: State;
  /**
   * The CSS variables that hold the panel's size.
   */
  heightVariable: string;
  widthVariable: string;
  /**
   * Default props of the panel element, which `elementProps` can override.
   */
  props?: HTMLProps | undefined;
  style: BaseUIComponentProps<'div', State & CollapsiblePanelTransitionState>['style'];
  stateAttributesMapping: StateAttributesMapping<State & CollapsiblePanelTransitionState>;
}
