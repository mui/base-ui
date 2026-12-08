'use client';
import * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { ownerWindow } from '@base-ui/utils/owner';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useAnimationsFinished } from '../../internals/useAnimationsFinished';
import { TransitionStatusDataAttributes } from '../../internals/stateAttributesMapping';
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
   * Whether the navigation menu is open. Only an open popup is sized when the elements attach
   * or the window resizes.
   */
  open: boolean;
  /**
   * The popup. The hook writes its `--popup-width` and `--popup-height` variables.
   */
  popupElement: HTMLElement | null;
  /**
   * The positioner. The hook writes its `--positioner-width` and `--positioner-height` variables.
   */
  positionerElement: HTMLElement | null;
}

export interface UseNavigationMenuPopupSizeReturnValue {
  /**
   * Opens or switches the popup content. Measures the popup before `commitValue`, which must
   * commit the new content synchronously, then transitions from that size to the new content's.
   */
  transitionToValue: (commitValue: () => void) => void;
  /**
   * Transitions to the active content after the app changed the value without calling `setValue`.
   * The content was already replaced, so the transition starts from the last rendered size.
   */
  transitionToReplacedContent: () => void;
  /**
   * Resizes the popup after the active content changed in place.
   */
  transitionToMutatedContent: () => void;
  /**
   * Freezes the current size so the exit transition has a stable size to animate from.
   */
  freezeForClose: () => void;
  /**
   * Clears the sizes once the popup unmounts, so a kept-mounted popup does not reopen from
   * the size frozen for its exit transition.
   */
  clearAfterUnmount: () => void;
}

/**
 * Owns the popup and positioner size variables for the whole navigation menu.
 * The popup is shared by every item, so a single owner runs one size transition at a time:
 * starting a new transition cancels the pending work of the previous one.
 * Transitions start from the callers' events; the hook only subscribes to the elements
 * themselves (their first attach, the popup's rendered size and window resizes).
 */
export function useNavigationMenuPopupSize(
  parameters: UseNavigationMenuPopupSizeParameters,
): UseNavigationMenuPopupSizeReturnValue {
  const { open, popupElement, positionerElement } = parameters;

  const sizeFrame = useAnimationFrame();
  const mutationFrame = useAnimationFrame();
  const resizeFrame = useAnimationFrame();
  const runOnceAnimationsFinish = useAnimationsFinished(popupElement);

  // Last rendered popup size, kept by the ResizeObserver. Used when the content was replaced
  // before a transition could measure it (controlled changes made by the app).
  const renderedSizeRef = React.useRef<Size>(EMPTY_SIZE);
  const autoSizeResetRef = React.useRef<AbortController | null>(null);
  // Set while `transitionToValue` commits the new value. A controlled app applies that value in
  // the same commit, and its value-sync effect must not start a second transition.
  const committingValueRef = React.useRef(false);

  const cancelPendingWork = useStableCallback(() => {
    sizeFrame.cancel();
    mutationFrame.cancel();
    autoSizeResetRef.current?.abort();
    autoSizeResetRef.current = null;
  });

  const scheduleAutoSizeReset = useStableCallback((popup: HTMLElement) => {
    const abortController = new AbortController();
    autoSizeResetRef.current = abortController;

    runOnceAnimationsFinish(() => {
      autoSizeResetRef.current = null;
      applyAutoSize(popup);
    }, abortController.signal);
  });

  const transitionFrom = useStableCallback((from: Size) => {
    if (!popupElement || !positionerElement) {
      return;
    }

    cancelPendingWork();

    const measured = measureWithoutFixedSizes(popupElement, positionerElement);
    const target = {
      width: measured.width || renderedSizeRef.current.width,
      height: measured.height || renderedSizeRef.current.height,
    };
    setPositionerSize(positionerElement, target.width, target.height);

    // Without a previous size, such as when the popup opens, there is nothing to animate from,
    // so the popup sizes to its content right away instead of waiting for frames.
    if (from.width === 0 || from.height === 0) {
      applyAutoSize(popupElement);
      return;
    }

    setPopupSize(popupElement, from.width, from.height);

    sizeFrame.request(() => {
      setPopupSize(popupElement, target.width, target.height);
      scheduleAutoSizeReset(popupElement);
    });
  });

  const syncToContentSize = useStableCallback(() => {
    if (!popupElement || !positionerElement) {
      return;
    }

    cancelPendingWork();

    const measured = measureWithoutFixedSizes(popupElement, positionerElement);

    if (measured.width === 0 || measured.height === 0) {
      return;
    }

    renderedSizeRef.current = measured;
    applyAutoSize(popupElement);
    setPositionerSize(positionerElement, measured.width, measured.height);
  });

  const transitionToValue = useStableCallback((commitValue: () => void) => {
    // The previous content is still rendered, so the popup measures the size to animate from,
    // including an in-flight transition's size.
    const from = popupElement ? getCssDimensions(popupElement) : EMPTY_SIZE;
    committingValueRef.current = true;
    try {
      commitValue();
    } finally {
      committingValueRef.current = false;
    }
    // `transitionFrom` is a stable callback, so it reads the elements of the render that
    // `commitValue` committed, including a popup that mounted with it.
    transitionFrom(from);
  });

  const transitionToReplacedContent = useStableCallback(() => {
    // `transitionToValue` transitions the content it commits once the commit returns.
    if (!popupElement || committingValueRef.current) {
      return;
    }

    const sizeBeforeReplacement = getSizeBeforeReplacement(popupElement, renderedSizeRef.current);
    transitionFrom(sizeBeforeReplacement);
  });

  const transitionToMutatedContent = useStableCallback(() => {
    if (!popupElement || !positionerElement) {
      return;
    }

    if (popupElement.hasAttribute(TransitionStatusDataAttributes.startingStyle)) {
      syncToContentSize();
      return;
    }

    if (!hasFixedPopupSize(popupElement)) {
      transitionFrom(renderedSizeRef.current);
      return;
    }

    cancelPendingWork();

    const from = {
      width: popupElement.offsetWidth || renderedSizeRef.current.width,
      height: popupElement.offsetHeight || renderedSizeRef.current.height,
    };

    if (from.width === 0 || from.height === 0) {
      return;
    }

    setSharedFixedSize(popupElement, positionerElement, from.width, from.height);

    mutationFrame.request(() => {
      mutationFrame.request(() => {
        const measured = measureWithoutFixedSizes(popupElement, positionerElement);
        const target = {
          width: measured.width || from.width,
          height: measured.height || from.height,
        };

        setSharedFixedSize(popupElement, positionerElement, from.width, from.height);

        sizeFrame.request(() => {
          setSharedFixedSize(popupElement, positionerElement, target.width, target.height);
          scheduleAutoSizeReset(popupElement);
        });
      });
    });
  });

  const freezeForClose = useStableCallback(() => {
    if (!popupElement || !positionerElement) {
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
  });

  const clearAfterUnmount = useStableCallback(() => {
    cancelPendingWork();
    renderedSizeRef.current = EMPTY_SIZE;

    if (popupElement && positionerElement) {
      clearFixedSizes(popupElement, positionerElement);
    }
  });

  const isOpen = useStableCallback(() => open);

  // Sizes a popup that attaches open without a value change to start from, such as one
  // rendered open by `defaultValue`.
  useIsoLayoutEffect(() => {
    if (isOpen()) {
      syncToContentSize();
    }
  }, [popupElement, positionerElement, isOpen, syncToContentSize]);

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

  React.useEffect(() => {
    if (!positionerElement) {
      return undefined;
    }

    const win = ownerWindow(positionerElement);
    const unsubscribe = addEventListener(win, 'resize', () => {
      if (isOpen()) {
        resizeFrame.request(syncToContentSize);
      }
    });

    return () => {
      resizeFrame.cancel();
      unsubscribe();
    };
  }, [positionerElement, resizeFrame, isOpen, syncToContentSize]);

  React.useEffect(() => cancelPendingWork, [cancelPendingWork]);

  return {
    transitionToValue,
    transitionToReplacedContent,
    transitionToMutatedContent,
    freezeForClose,
    clearAfterUnmount,
  };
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
function getSizeBeforeReplacement(popup: HTMLElement, renderedSize: Size): Size {
  const canMeasure =
    hasFixedPopupSize(popup) || renderedSize.width === 0 || renderedSize.height === 0;

  return canMeasure ? getCssDimensions(popup) : renderedSize;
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
