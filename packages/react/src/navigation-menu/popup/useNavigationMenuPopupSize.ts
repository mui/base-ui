'use client';
import * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { ownerWindow } from '@base-ui/utils/owner';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useAnimationsFinished } from '../../internals/useAnimationsFinished';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import { getCssDimensions } from '../../utils/getCssDimensions';
import * as NavigationMenuPopupCssVars from './NavigationMenuPopupCssVars';
import * as NavigationMenuPositionerCssVars from '../positioner/NavigationMenuPositionerCssVars';

interface Size {
  width: number;
  height: number;
}

const EMPTY_SIZE: Size = { width: 0, height: 0 };

export interface UseNavigationMenuPopupSizeParameters {
  /**
   * The active item's value, or `null` when the menu is closed.
   */
  value: unknown;
  /**
   * The popup's transition status.
   */
  transitionStatus: TransitionStatus;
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
  /**
   * Report every content element, with the value of the item it belongs to, when it attaches.
   * The active item's content that changes in place resizes the popup to fit.
   */
  onContentChange: (element: HTMLElement | null, itemValue: unknown) => void;
}

function createWeakMap() {
  return new WeakMap<Element, unknown>();
}

/**
 * Owns the popup and positioner size variables for the whole navigation menu.
 * The popup is shared by every item, so a single owner runs one size transition at a time:
 * starting a new transition cancels the pending work of the previous one.
 * A `value` change starts a transition to the new content's size, and closing freezes the size for
 * the exit transition. Content changing in place resizes the popup too. An element that
 * re-attaches, such as when its callback ref changes identity, changes nothing, and an element
 * detaching means only that it left the DOM. A popup that opens again, including a kept-mounted
 * one, sizes to its content right away instead of animating from the frozen size.
 */
export function useNavigationMenuPopupSize(
  parameters: UseNavigationMenuPopupSizeParameters,
): UseNavigationMenuPopupSizeReturnValue {
  const { value, transitionStatus } = parameters;
  const open = value != null;
  const starting = transitionStatus === 'starting';

  const popupElementRef = React.useRef<HTMLElement | null>(null);
  const positionerElementRef = React.useRef<HTMLElement | null>(null);
  // The item value each content element belongs to.
  const contentValues = useRefWithInit(createWeakMap).current;
  const resizeObserverRef = React.useRef<ResizeObserver | null>(null);
  const unsubscribeWindowResizeRef = React.useRef<(() => void) | null>(null);
  // The value whose content the popup was last sized for.
  const sizedValueRef = React.useRef<unknown>(null);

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
    // so the popup sizes to its content right away instead of waiting for frames. The size is
    // recorded so changes before the ResizeObserver first reports are compared against it.
    if (from.width === 0 || from.height === 0) {
      renderedSizeRef.current = target;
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

  // Runs when the value changes and whenever one of the elements attaches, so an open popup is
  // sized once its popup, positioner and content are all present, whichever attaches last.
  function transitionToContent() {
    const popup = popupElementRef.current;
    const positioner = positionerElementRef.current;

    // A popup or positioner that unmounted stays referenced until its replacement attaches. An
    // element attaching in the same commit as a value change leaves the sizing to that change.
    if (
      !popup?.isConnected ||
      !positioner?.isConnected ||
      !open ||
      value !== sizedValueRef.current
    ) {
      return;
    }

    // An opening popup sizes to its content right away, including content that remounts while
    // it opens, such as when it moves into the viewport.
    if (starting) {
      syncToContentSize(popup, positioner);
      return;
    }

    const from = getSizeBeforeReplacement(popup, renderedSizeRef.current);
    transitionToContentSize(popup, positioner, from);
  }

  function freezeSize() {
    cancelPendingWork();

    const popup = popupElementRef.current;
    const positioner = positionerElementRef.current;

    // A running transition already holds the popup at a fixed size, and an opening popup has
    // not shown a size to keep yet.
    if (!popup || !positioner || hasFixedPopupSize(popup) || starting) {
      return;
    }

    // The last rendered size includes changes that weren't sized, such as an image loading.
    // Without one, the positioner holds the last size the popup was sized to.
    const sizedWidth = positioner.style.getPropertyValue(
      NavigationMenuPositionerCssVars.positionerWidth,
    );
    const sizedHeight = positioner.style.getPropertyValue(
      NavigationMenuPositionerCssVars.positionerHeight,
    );
    const width = renderedSizeRef.current.width || parseFloat(sizedWidth);
    const height = renderedSizeRef.current.height || parseFloat(sizedHeight);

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

  // Only the active item's content is sized: inactive kept-mounted content and content that is
  // leaving don't change the size the popup is sized or transitioning to. A content element's own
  // `hidden` toggle follows a value change, which is sized already. Changes inside content,
  // including nested kept-mounted content toggling `hidden`, are size changes.
  function changesContentSize(content: Element, records: readonly MutationRecord[]) {
    return (
      contentValues.get(content) === value &&
      records.some((record) => record.type !== 'attributes' || record.target !== content)
    );
  }

  // The observer outlives renders, so it reads the latest value and transition status.
  const handleContentMutation = useStableCallback(
    (content: Element, records: readonly MutationRecord[]) => {
      const popup = popupElementRef.current;
      const positioner = positionerElementRef.current;

      // A closing popup keeps its frozen size while its content leaves.
      if (!popup || !positioner || !open || !changesContentSize(content, records)) {
        return;
      }

      if (starting) {
        syncToContentSize(popup, positioner);
        return;
      }

      if (hasFixedPopupSize(popup)) {
        transitionInterruptedMutation(popup, positioner, {
          width: popup.offsetWidth || renderedSizeRef.current.width,
          height: popup.offsetHeight || renderedSizeRef.current.height,
        });
        return;
      }

      // Changes that don't affect the popup's size have nothing to animate.
      const size = getCssDimensions(popup);
      if (!isSameSize(size, renderedSizeRef.current)) {
        transitionToContentSize(popup, positioner, renderedSizeRef.current);
      }
    },
  );

  // The window listener outlives renders, so it reads the latest value.
  const handleWindowResize = useStableCallback(() => {
    const popup = popupElementRef.current;
    const positioner = positionerElementRef.current;

    // Only open content follows the window; the exit transition keeps its frozen size.
    if (popup && positioner && open) {
      syncToContentSize(popup, positioner);
    }
  });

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
      transitionToContent();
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
    const win = ownerWindow(positioner);
    unsubscribeWindowResizeRef.current = addEventListener(win, 'resize', () => {
      resizeFrame.request(handleWindowResize);
    });

    if (!reattached) {
      transitionToContent();
    }
  });

  const onContentChange = useStableCallback((content: HTMLElement | null, itemValue: unknown) => {
    // A detach only means the element left the DOM, and re-attaching the same element changes
    // nothing beyond the item value it belongs to.
    if (!content) {
      return;
    }

    const attached = contentValues.has(content);
    contentValues.set(content, itemValue);

    if (attached) {
      return;
    }

    if (typeof MutationObserver === 'function') {
      // One observer per element, so each change is known to come from its own item's content.
      const mutationObserver = new MutationObserver((records) => {
        handleContentMutation(content, records);
      });
      mutationObserver.observe(content, {
        childList: true,
        subtree: true,
        characterData: true,
        // Nested `keepMounted` content switches by toggling `hidden` rather than inserting or
        // removing nodes.
        attributes: true,
        attributeFilter: ['hidden'],
      });
    }

    // Only the active item's content has a size: inactive kept-mounted content is hidden, and
    // every kept-mounted content attaches together when the popup opens.
    if (itemValue === value) {
      transitionToContent();
    }
  });

  const handleValueChange = useStableCallback((nextValue: unknown) => {
    const previousValue = sizedValueRef.current;
    sizedValueRef.current = nextValue;

    if (nextValue == null) {
      if (previousValue != null) {
        freezeSize();
      }
      return;
    }

    transitionToContent();
  });

  // Measures the new content after the commit and writes the sizes before paint, whether Root or
  // the app changed the value. It depends on `value` alone, so a transition status change never
  // re-runs it; the handler reads the latest status.
  useIsoLayoutEffect(() => {
    handleValueChange(value);
  }, [value, handleValueChange]);

  return { popupRef, positionerRef, onContentChange };
}

function isSameSize(a: Size, b: Size) {
  return (
    Math.round(a.width) === Math.round(b.width) && Math.round(a.height) === Math.round(b.height)
  );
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
