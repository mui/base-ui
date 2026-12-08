'use client';
import * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { ownerWindow } from '@base-ui/utils/owner';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useAnimationsFinished } from '../../internals/useAnimationsFinished';
import { TransitionStatusDataAttributes } from '../../internals/stateAttributesMapping';
import { getCssDimensions } from '../../utils/getCssDimensions';
import * as NavigationMenuPopupCssVars from './NavigationMenuPopupCssVars';
import * as NavigationMenuPositionerCssVars from '../positioner/NavigationMenuPositionerCssVars';

interface Size {
  width: number;
  height: number;
}

const EMPTY_SIZE: Size = { width: 0, height: 0 };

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
  /**
   * Connect to the active content only. The popup is sized to the content attached here and
   * resizes when it changes in place.
   */
  activeContentRef: React.RefCallback<HTMLElement>;
}

/**
 * Owns the popup and positioner size variables for the whole navigation menu.
 * The popup is shared by every item, so a single owner runs one size transition at a time:
 * starting a new transition cancels the pending work of the previous one.
 * The elements attaching and detaching are the events: new active content starts a transition, and
 * active content detaching freezes the size for the exit transition. The popup or positioner
 * re-attaching, such as when its callback ref changes identity, changes nothing. A popup that opens
 * again, including a kept-mounted one, sizes to its content right away instead of animating from
 * the frozen size.
 */
export function useNavigationMenuPopupSize(): UseNavigationMenuPopupSizeReturnValue {
  const popupElementRef = React.useRef<HTMLElement | null>(null);
  const positionerElementRef = React.useRef<HTMLElement | null>(null);
  const contentElementRef = React.useRef<HTMLElement | null>(null);
  const resizeObserverRef = React.useRef<ResizeObserver | null>(null);
  const mutationObserverRef = React.useRef<MutationObserver | null>(null);
  const unsubscribeWindowResizeRef = React.useRef<(() => void) | null>(null);

  const sizeFrame = useAnimationFrame();
  const mutationFrame = useAnimationFrame();
  const resizeFrame = useAnimationFrame();
  const runOnceAnimationsFinish = useAnimationsFinished(popupElementRef);

  // Last rendered popup size, kept by the ResizeObserver. Content has already
  // changed by the time a transition starts, so this is the size to animate from.
  const renderedSizeRef = React.useRef<Size>(EMPTY_SIZE);
  const autoSizeResetRef = React.useRef<AbortController | null>(null);

  function cancelPendingWork() {
    sizeFrame.cancel();
    mutationFrame.cancel();
    resizeFrame.cancel();
    autoSizeResetRef.current?.abort();
    autoSizeResetRef.current = null;
  }

  function scheduleAutoSizeReset(popup: HTMLElement) {
    const abortController = new AbortController();
    autoSizeResetRef.current = abortController;

    runOnceAnimationsFinish(() => {
      autoSizeResetRef.current = null;
      applyAutoSize(popup);
    }, abortController.signal);
  }

  function transitionToContentSize(popup: HTMLElement, positioner: HTMLElement, from: Size) {
    cancelPendingWork();

    const measured = measureWithoutFixedSizes(popup, positioner);
    const target = {
      width: measured.width || renderedSizeRef.current.width,
      height: measured.height || renderedSizeRef.current.height,
    };
    setPositionerSize(positioner, target.width, target.height);

    // Without a previous size, such as when the popup opens, there is nothing to animate from,
    // so the popup sizes to its content right away instead of waiting for frames.
    if (from.width === 0 || from.height === 0) {
      applyAutoSize(popup);
      return;
    }

    setPopupSize(popup, from.width, from.height);

    sizeFrame.request(() => {
      setPopupSize(popup, target.width, target.height);
      scheduleAutoSizeReset(popup);
    });
  }

  function syncToContentSize(popup: HTMLElement, positioner: HTMLElement) {
    cancelPendingWork();

    const measured = measureWithoutFixedSizes(popup, positioner);

    if (measured.width === 0 || measured.height === 0) {
      return;
    }

    renderedSizeRef.current = measured;
    applyAutoSize(popup);
    setPositionerSize(positioner, measured.width, measured.height);
  }

  // Runs whenever one of the elements attaches, so the popup is sized once all three are present,
  // whichever attaches last.
  function transitionToActiveContent() {
    const popup = popupElementRef.current;
    const positioner = positionerElementRef.current;

    // A popup or positioner that unmounted stays referenced until its replacement attaches.
    if (!popup?.isConnected || !positioner?.isConnected || !contentElementRef.current) {
      return;
    }

    // An opening popup sizes to its content right away, including content that remounts while
    // it opens, such as when it moves into the viewport.
    if (isStartingTransition(popup)) {
      syncToContentSize(popup, positioner);
      return;
    }

    transitionToContentSize(
      popup,
      positioner,
      getSizeBeforeReplacement(popup, renderedSizeRef.current),
    );
  }

  function freezeSize() {
    cancelPendingWork();

    const popup = popupElementRef.current;
    const positioner = positionerElementRef.current;

    // A running transition already holds the popup at a fixed size, and an opening popup has
    // not shown a size to keep yet.
    if (!popup || !positioner || hasFixedPopupSize(popup) || isStartingTransition(popup)) {
      return;
    }

    // The last rendered size includes changes that weren't sized, such as an image loading.
    // Without one, the positioner holds the last size the popup was sized to.
    const width =
      renderedSizeRef.current.width ||
      parseFloat(
        positioner.style.getPropertyValue(NavigationMenuPositionerCssVars.positionerWidth),
      );
    const height =
      renderedSizeRef.current.height ||
      parseFloat(
        positioner.style.getPropertyValue(NavigationMenuPositionerCssVars.positionerHeight),
      );

    if (width > 0 && height > 0) {
      setSharedFixedSize(popup, positioner, width, height);
    }
  }

  function transitionInterruptedMutation(popup: HTMLElement, positioner: HTMLElement, from: Size) {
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
  }

  function handleContentMutation() {
    const popup = popupElementRef.current;
    const positioner = positionerElementRef.current;

    if (!popup || !positioner) {
      return;
    }

    if (isStartingTransition(popup)) {
      syncToContentSize(popup, positioner);
      return;
    }

    if (hasFixedPopupSize(popup)) {
      transitionInterruptedMutation(popup, positioner, {
        width: popup.offsetWidth || renderedSizeRef.current.width,
        height: popup.offsetHeight || renderedSizeRef.current.height,
      });
    } else {
      transitionToContentSize(popup, positioner, renderedSizeRef.current);
    }
  }

  function handleWindowResize() {
    const popup = popupElementRef.current;
    const positioner = positionerElementRef.current;

    // Only open content follows the window; the exit transition keeps its frozen size.
    if (popup && positioner && contentElementRef.current) {
      syncToContentSize(popup, positioner);
    }
  }

  const popupRef = useStableCallback((popup: HTMLElement | null) => {
    resizeObserverRef.current?.disconnect();
    resizeObserverRef.current = null;

    if (!popup) {
      return;
    }

    const reattached = popup === popupElementRef.current;
    popupElementRef.current = popup;

    if (typeof ResizeObserver === 'function') {
      const resizeObserver = new ResizeObserver(() => {
        renderedSizeRef.current = {
          width: popup.offsetWidth,
          height: popup.offsetHeight,
        };
      });
      resizeObserver.observe(popup);
      resizeObserverRef.current = resizeObserver;
    }

    if (!reattached) {
      renderedSizeRef.current = EMPTY_SIZE;
      transitionToActiveContent();
    }
  });

  const positionerRef = useStableCallback((positioner: HTMLElement | null) => {
    unsubscribeWindowResizeRef.current?.();
    unsubscribeWindowResizeRef.current = null;

    if (!positioner) {
      return;
    }

    const reattached = positioner === positionerElementRef.current;
    positionerElementRef.current = positioner;
    unsubscribeWindowResizeRef.current = addEventListener(ownerWindow(positioner), 'resize', () => {
      resizeFrame.request(handleWindowResize);
    });

    if (!reattached) {
      transitionToActiveContent();
    }
  });

  const activeContentRef = useStableCallback((content: HTMLElement | null) => {
    mutationObserverRef.current?.disconnect();
    mutationObserverRef.current = null;

    if (!content) {
      // Detaches run before the next content attaches, so this freezes the size both for an exit
      // transition and as the size a switch animates from.
      contentElementRef.current = null;
      freezeSize();
      return;
    }

    contentElementRef.current = content;

    if (typeof MutationObserver === 'function') {
      const mutationObserver = new MutationObserver(handleContentMutation);
      mutationObserver.observe(content, {
        childList: true,
        subtree: true,
        characterData: true,
        // `keepMounted` submenu switches update dimensions by toggling hidden
        // content rather than inserting or removing content nodes.
        attributes: true,
        attributeFilter: ['hidden'],
      });
      mutationObserverRef.current = mutationObserver;
    }

    transitionToActiveContent();
  });

  return { popupRef, positionerRef, activeContentRef };
}

function isStartingTransition(popup: HTMLElement) {
  return popup.hasAttribute(TransitionStatusDataAttributes.startingStyle);
}

function hasFixedPopupSize(popup: HTMLElement) {
  const width = popup.style.getPropertyValue(NavigationMenuPopupCssVars.popupWidth);
  const height = popup.style.getPropertyValue(NavigationMenuPopupCssVars.popupHeight);
  return width !== '' && width !== 'auto' && height !== '' && height !== 'auto';
}

/**
 * While the popup has fixed size variables (a running transition, or the size frozen when the
 * previous content detached), its rendered size is still the size before the replacement.
 * Otherwise the popup is sized by the new content already, so the last observed size is used.
 */
function getSizeBeforeReplacement(popup: HTMLElement, renderedSize: Size): Size {
  return hasFixedPopupSize(popup) ? getCssDimensions(popup) : renderedSize;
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

function setPopupSize(popup: HTMLElement, width: number, height: number) {
  popup.style.setProperty(NavigationMenuPopupCssVars.popupWidth, `${width}px`);
  popup.style.setProperty(NavigationMenuPopupCssVars.popupHeight, `${height}px`);
}

function setPositionerSize(positioner: HTMLElement, width: number, height: number) {
  positioner.style.setProperty(NavigationMenuPositionerCssVars.positionerWidth, `${width}px`);
  positioner.style.setProperty(NavigationMenuPositionerCssVars.positionerHeight, `${height}px`);
}

function setSharedFixedSize(
  popup: HTMLElement,
  positioner: HTMLElement,
  width: number,
  height: number,
) {
  setPopupSize(popup, width, height);
  setPositionerSize(positioner, width, height);
}
