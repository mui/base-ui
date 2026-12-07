'use client';
import * as React from 'react';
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

interface Size {
  width: number;
  height: number;
}

const EMPTY_SIZE: Size = { width: 0, height: 0 };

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
  const renderedSizeRef = React.useRef<Size>(EMPTY_SIZE);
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
    (popup: HTMLElement, positioner: HTMLElement, from: Size) => {
      cancelPendingWork();

      const measured = measureWithoutFixedSizes(popup, positioner);
      const target = {
        width: measured.width || renderedSizeRef.current.width,
        height: measured.height || renderedSizeRef.current.height,
      };
      const start = from.width === 0 || from.height === 0 ? target : from;

      setPopupSize(popup, start.width, start.height);
      setPositionerSize(positioner, target.width, target.height);

      sizeFrame.request(() => {
        setPopupSize(popup, target.width, target.height);
        scheduleAutoSizeReset(popup);
      });
    },
  );

  const transitionInterruptedMutation = useStableCallback(
    (popup: HTMLElement, positioner: HTMLElement, from: Size) => {
      cancelPendingWork();

      if (from.width === 0 || from.height === 0) {
        return;
      }

      setSharedFixedSize(popup, positioner, from.width, from.height);

      mutationFrame.request(() => {
        mutationFrame.request(() => {
          const measured = measureWithoutFixedSizes(popup, positioner);
          const target = {
            width: measured.width || from.width,
            height: measured.height || from.height,
          };

          setSharedFixedSize(popup, positioner, from.width, from.height);

          sizeFrame.request(() => {
            setSharedFixedSize(popup, positioner, target.width, target.height);
            scheduleAutoSizeReset(popup);
          });
        });
      });
    },
  );

  const syncToContentSize = useStableCallback((popup: HTMLElement, positioner: HTMLElement) => {
    cancelPendingWork();

    const measured = measureWithoutFixedSizes(popup, positioner);

    if (measured.width === 0 || measured.height === 0) {
      return;
    }

    renderedSizeRef.current = measured;
    applyAutoSize(popup);
    setPositionerSize(positioner, measured.width, measured.height);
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

    const contentReplaced = sizedValueRef.current != null && sizedValueRef.current !== value;
    sizedValueRef.current = value;

    const currentSize = getCurrentSize(
      popupElement,
      contentReplaced ? renderedSizeRef.current : null,
    );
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
    const positionerWidth = style.getPropertyValue(NavigationMenuPositionerCssVars.positionerWidth);
    const positionerHeight = style.getPropertyValue(
      NavigationMenuPositionerCssVars.positionerHeight,
    );
    const width = parseFloat(positionerWidth);
    const height = parseFloat(positionerHeight);

    if (width > 0 && height > 0) {
      setSharedFixedSize(popupElement, positionerElement, width, height);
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

/**
 * While a size transition is running the popup has fixed size variables, so its
 * rendered size is the in-flight animated size. Otherwise the popup is sized by its
 * content, so after the content was replaced the last observed size is used instead.
 */
function getCurrentSize(popup: HTMLElement, sizeBeforeContentChange: Size | null): Size {
  const canMeasure =
    hasFixedPopupSize(popup) ||
    sizeBeforeContentChange == null ||
    sizeBeforeContentChange.width === 0 ||
    sizeBeforeContentChange.height === 0;

  return canMeasure ? getCssDimensions(popup) : sizeBeforeContentChange;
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

function measureWithoutFixedSizes(popup: HTMLElement, positioner: HTMLElement) {
  clearFixedSizes(popup, positioner);
  return getCssDimensions(popup);
}
