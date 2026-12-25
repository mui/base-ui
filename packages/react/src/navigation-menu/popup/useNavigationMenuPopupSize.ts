'use client';
import * as React from 'react';
import type { Dimensions } from '@floating-ui/utils';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { ownerWindow } from '@base-ui/utils/owner';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useAnimationsFinished } from '../../internals/useAnimationsFinished';
import { TransitionStatusDataAttributes } from '../../internals/stateAttributesMapping';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import { getCssDimensions } from '../../utils/getCssDimensions';
import { setPopupSize, setPositionerSize, setSharedFixedSize } from '../utils/setSharedFixedSize';
import * as NavigationMenuPopupCssVars from './NavigationMenuPopupCssVars';
import * as NavigationMenuPositionerCssVars from '../positioner/NavigationMenuPositionerCssVars';

const EMPTY_SIZE: Dimensions = { width: 0, height: 0 };

export interface UseNavigationMenuPopupSizeParameters {
  /**
   * Whether the navigation menu is open.
   */
  open: boolean;
  /**
   * The active item's value. A change starts a size transition to the new content.
   */
  value: unknown;
  /**
   * Whether the popup is mounted.
   */
  mounted: boolean;
  /**
   * The popup's transition status.
   */
  transitionStatus: TransitionStatus;
  /**
   * The active content, observed for mutations that change the popup size.
   */
  contentRef: React.RefObject<HTMLElement | null>;
}

export interface UseNavigationMenuPopupSizeReturnValue {
  /**
   * Connect to the popup. The hook writes its `--popup-width` and `--popup-height` variables.
   */
  popupRef: React.RefCallback<HTMLElement>;
  /**
   * Connect to the positioner. The hook writes its `--positioner-width` and
   * `--positioner-height` variables.
   */
  positionerRef: React.RefCallback<HTMLElement>;
}

/**
 * Owns the popup and positioner size variables for the whole navigation menu.
 * The popup is shared by every item, so a single owner runs one size transition at a time:
 * starting a new transition (value switch, content mutation, window resize or close) cancels
 * the pending work of the previous one.
 */
export function useNavigationMenuPopupSize(
  parameters: UseNavigationMenuPopupSizeParameters,
): UseNavigationMenuPopupSizeReturnValue {
  const { open, value, mounted, transitionStatus, contentRef } = parameters;

  const [popupElement, setPopupElement] = React.useState<HTMLElement | null>(null);
  const [positionerElement, setPositionerElement] = React.useState<HTMLElement | null>(null);

  const sizeFrame = useAnimationFrame();
  const mutationFrame = useAnimationFrame();
  const resizeFrame = useAnimationFrame();
  const runOnceAnimationsFinish = useAnimationsFinished(popupElement);

  // Last rendered popup size, kept by the ResizeObserver. Content has already
  // changed by the time a transition starts, so this is the size to animate from.
  const renderedSizeRef = React.useRef<Dimensions>(EMPTY_SIZE);
  const autoSizeResetRef = React.useRef<AbortController | null>(null);

  const cancelPendingWork = useStableCallback(() => {
    sizeFrame.cancel();
    mutationFrame.cancel();
    autoSizeResetRef.current?.abort();
    autoSizeResetRef.current = null;
  });

  function scheduleAutoSizeReset(popup: HTMLElement) {
    const abortController = new AbortController();
    autoSizeResetRef.current = abortController;

    runOnceAnimationsFinish(() => {
      autoSizeResetRef.current = null;
      applyAutoSize(popup);
    }, abortController.signal);
  }

  const transitionToContentSize = useStableCallback(
    (popup: HTMLElement, positioner: HTMLElement, from: Dimensions) => {
      cancelPendingWork();

      const target = measureWithoutFixedSizes(popup, positioner, renderedSizeRef.current);
      const start = hasZeroDimension(from) ? target : from;

      setPopupSize(popup, start);
      setPositionerSize(positioner, target);

      sizeFrame.request(() => {
        setPopupSize(popup, target);
        scheduleAutoSizeReset(popup);
      });
    },
  );

  const transitionInterruptedMutation = useStableCallback(
    (popup: HTMLElement, positioner: HTMLElement, from: Dimensions) => {
      cancelPendingWork();

      if (hasZeroDimension(from)) {
        return;
      }

      setSharedFixedSize(popup, positioner, from);

      mutationFrame.request(() => {
        mutationFrame.request(() => {
          const target = measureWithoutFixedSizes(popup, positioner, from);

          setSharedFixedSize(popup, positioner, from);

          sizeFrame.request(() => {
            setSharedFixedSize(popup, positioner, target);
            scheduleAutoSizeReset(popup);
          });
        });
      });
    },
  );

  const syncToContentSize = useStableCallback((popup: HTMLElement, positioner: HTMLElement) => {
    cancelPendingWork();

    const measured = measureWithoutFixedSizes(popup, positioner);

    if (hasZeroDimension(measured)) {
      return;
    }

    renderedSizeRef.current = measured;
    applyAutoSize(popup);
    setPositionerSize(positioner, measured);
  });

  useIsoLayoutEffect(() => {
    if (mounted) {
      return;
    }

    renderedSizeRef.current = EMPTY_SIZE;

    // A kept-mounted popup still holds the size frozen for its exit transition,
    // which the next open would otherwise animate from.
    if (popupElement && positionerElement) {
      clearFixedSizes(popupElement, positionerElement);
    }
  }, [mounted, popupElement, positionerElement]);

  useIsoLayoutEffect(() => {
    if (!popupElement || typeof ResizeObserver !== 'function') {
      return undefined;
    }

    const resizeObserver = new ResizeObserver(() => {
      renderedSizeRef.current = {
        width: popupElement.offsetWidth,
        height: popupElement.offsetHeight,
      };
    });

    resizeObserver.observe(popupElement);

    return () => {
      resizeObserver.disconnect();
    };
  }, [popupElement]);

  // The value whose content the popup was last sized for. A value switch has already
  // replaced the content when the layout effect runs, so the popup can no longer be
  // measured for the size to animate from.
  const sizedValueRef = React.useRef<unknown>(null);

  useIsoLayoutEffect(() => {
    if (!open || !popupElement || !positionerElement) {
      sizedValueRef.current = null;
      return;
    }

    const previousValue = sizedValueRef.current;
    sizedValueRef.current = value;

    const previousSize = renderedSizeRef.current;
    // After a panel switch the DOM already holds the new content. A fixed-size popup,
    // however, is mid-transition and still reports the size to animate from.
    const canUsePreviousSize =
      previousValue != null &&
      previousValue !== value &&
      !hasZeroDimension(previousSize) &&
      !hasFixedPopupSize(popupElement);
    const currentSize = canUsePreviousSize ? previousSize : getCssDimensions(popupElement);
    transitionToContentSize(popupElement, positionerElement, currentSize);
  }, [open, value, transitionStatus, popupElement, positionerElement, transitionToContentSize]);

  // Freeze the last positioner size on close so the exit transition has a stable
  // size to animate from, including controlled closes that skip the interaction path.
  useIsoLayoutEffect(() => {
    if (open || !positionerElement || !popupElement) {
      return;
    }

    cancelPendingWork();

    const { style } = positionerElement;
    const width = parseFloat(
      style.getPropertyValue(NavigationMenuPositionerCssVars.positionerWidth),
    );
    const height = parseFloat(
      style.getPropertyValue(NavigationMenuPositionerCssVars.positionerHeight),
    );

    if (width > 0 && height > 0) {
      setSharedFixedSize(popupElement, positionerElement, { width, height });
    }
  }, [open, popupElement, positionerElement, cancelPendingWork]);

  React.useEffect(() => {
    if (!open || !popupElement || !positionerElement) {
      return undefined;
    }

    const win = ownerWindow(positionerElement);
    const unsubscribe = addEventListener(win, 'resize', () => {
      resizeFrame.request(() => syncToContentSize(popupElement, positionerElement));
    });

    return () => {
      resizeFrame.cancel();
      unsubscribe();
    };
  }, [open, popupElement, positionerElement, resizeFrame, syncToContentSize]);

  React.useEffect(() => {
    // Passive effects run after every layout effect, so the active content has
    // claimed the shared ref by now regardless of where it renders in the tree.
    const observedElement = contentRef.current;

    if (
      !open ||
      !observedElement ||
      !popupElement ||
      !positionerElement ||
      typeof MutationObserver !== 'function'
    ) {
      return undefined;
    }

    const mutationObserver = new MutationObserver(() => {
      if (isStartingTransition(popupElement, transitionStatus)) {
        syncToContentSize(popupElement, positionerElement);
        return;
      }

      if (hasFixedPopupSize(popupElement)) {
        transitionInterruptedMutation(popupElement, positionerElement, {
          width: popupElement.offsetWidth || renderedSizeRef.current.width,
          height: popupElement.offsetHeight || renderedSizeRef.current.height,
        });
      } else {
        transitionToContentSize(popupElement, positionerElement, renderedSizeRef.current);
      }
    });

    mutationObserver.observe(observedElement, {
      childList: true,
      subtree: true,
      characterData: true,
      // `keepMounted` submenu switches update dimensions by toggling hidden
      // content rather than inserting or removing content nodes.
      attributes: true,
      attributeFilter: ['hidden'],
    });

    return () => {
      mutationObserver.disconnect();
    };
  }, [
    open,
    value,
    contentRef,
    popupElement,
    positionerElement,
    transitionStatus,
    transitionInterruptedMutation,
    transitionToContentSize,
    syncToContentSize,
  ]);

  React.useEffect(() => cancelPendingWork, [cancelPendingWork]);

  return { popupRef: setPopupElement, positionerRef: setPositionerElement };
}

/**
 * The status in the observer's closure can be stale, so the popup's starting style
 * attribute is checked as well.
 */
function isStartingTransition(popup: Readonly<HTMLElement>, transitionStatus: TransitionStatus) {
  return (
    transitionStatus === 'starting' ||
    popup.hasAttribute(TransitionStatusDataAttributes.startingStyle)
  );
}

function hasFixedPopupSize(popup: HTMLElement) {
  const width = popup.style.getPropertyValue(NavigationMenuPopupCssVars.popupWidth);
  const height = popup.style.getPropertyValue(NavigationMenuPopupCssVars.popupHeight);
  return width !== '' && width !== 'auto' && height !== '' && height !== 'auto';
}

function hasZeroDimension(size: Dimensions) {
  return size.width === 0 || size.height === 0;
}

function applyAutoSize(popup: HTMLElement) {
  popup.style.setProperty(NavigationMenuPopupCssVars.popupWidth, 'auto');
  popup.style.setProperty(NavigationMenuPopupCssVars.popupHeight, 'auto');
}

function clearFixedSizes(popup: HTMLElement, positioner: HTMLElement) {
  popup.style.removeProperty(NavigationMenuPopupCssVars.popupWidth);
  popup.style.removeProperty(NavigationMenuPopupCssVars.popupHeight);
  positioner.style.removeProperty(NavigationMenuPositionerCssVars.positionerWidth);
  positioner.style.removeProperty(NavigationMenuPositionerCssVars.positionerHeight);
}

function measureWithoutFixedSizes(
  popup: HTMLElement,
  positioner: HTMLElement,
  fallback: Dimensions = EMPTY_SIZE,
) {
  clearFixedSizes(popup, positioner);
  const size = getCssDimensions(popup);
  // A panel can temporarily measure zero on just one axis.
  return {
    width: size.width || fallback.width,
    height: size.height || fallback.height,
  };
}
