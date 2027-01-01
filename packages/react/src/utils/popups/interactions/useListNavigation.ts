'use client';
import * as React from 'react';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import type { AnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { ownerDocument } from '@base-ui/utils/owner';
import { EMPTY_OBJECT } from '@base-ui/utils/empty';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { activeElement, contains, getTarget } from '@base-ui/utils/shadowDom';
import { isElement, isHTMLElement } from '@floating-ui/utils/dom';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import type { ElementProps, PopupInteractionStore } from '../types';
import {
  findNonDisabledListIndex,
  getMaxListIndex,
  getMinListIndex,
  getNextListIndex,
  isExplicitlyDisabledIndex,
  isIndexOutOfListBounds,
  isListIndexDisabled,
} from '../../../internals/composite/listIndex';
import type { gridNavigation } from './gridNavigation';
import {
  ARROW_DOWN,
  ARROW_LEFT,
  ARROW_RIGHT,
  ARROW_UP,
  LIST_PAGE_SIZE,
  PAGE_DOWN,
  PAGE_UP,
} from '../constants';
import {
  getFloatingFocusElement,
  isEventFromNestedPopup,
  isTypeableCombobox,
  isTypeableElement,
} from '../element';
import { enqueueFocus } from '../focus/enqueueFocus';
import {
  isStationaryWebKitPointer,
  isVirtualClick,
  isVirtualPointerEvent,
  stopEvent,
} from '../event';

type Orientation = 'vertical' | 'horizontal' | undefined;

export function isMainOrientationKey(key: string, orientation: Orientation) {
  return orientation === 'horizontal'
    ? key === ARROW_LEFT || key === ARROW_RIGHT
    : key === ARROW_UP || key === ARROW_DOWN;
}

export function isMainOrientationToEndKey(key: string, orientation: Orientation, rtl: boolean) {
  return (
    isCrossOrientationOpenKey(key, orientation === 'horizontal' ? 'vertical' : 'horizontal', rtl) ||
    key === 'Enter' ||
    key === ' ' ||
    key === ''
  );
}

export function isCrossOrientationOpenKey(key: string, orientation: Orientation, rtl: boolean) {
  const endKey = rtl ? ARROW_LEFT : ARROW_RIGHT;
  return key === (orientation === 'horizontal' ? ARROW_DOWN : endKey);
}

export function isCrossOrientationCloseKey(key: string, orientation: Orientation, rtl: boolean) {
  const startKey = rtl ? ARROW_RIGHT : ARROW_LEFT;
  return key === (orientation === 'horizontal' ? ARROW_UP : startKey);
}

export interface UseListNavigationProps {
  /**
   * A ref that holds an array of list items.
   * @default empty list
   */
  listRef: React.RefObject<Array<HTMLElement | null>>;
  /**
   * The index of the currently active (focused or highlighted) item, which may
   * or may not be selected.
   * @default null
   */
  activeIndex: number | null;
  /**
   * A callback that is called when the user navigates to a new active item,
   * passed in a new `activeIndex`.
   */
  onNavigate?:
    ((activeIndex: number | null, event: React.SyntheticEvent | undefined) => void) | undefined;
  /**
   * Whether the Hook is enabled, including all internal Effects and event
   * handlers.
   * @default true
   */
  enabled?: boolean | undefined;
  /**
   * The currently selected item index, which may or may not be active.
   * @default null
   */
  selectedIndex?: number | null | undefined;
  /**
   * Whether to focus the item upon opening the floating element. 'auto' infers
   * what to do based on the input type (keyboard vs. pointer), while a boolean
   * value will force the value.
   * @default 'auto'
   */
  focusItemOnOpen?: boolean | 'auto' | undefined;
  /**
   * Whether hovering an item synchronizes the focus.
   * @default true
   */
  focusItemOnHover?: boolean | undefined;
  /**
   * Whether pressing an arrow key on the navigation's main axis opens the
   * floating element.
   * @default true
   */
  openOnArrowKeyDown?: boolean | undefined;
  /**
   * By default elements with either a `disabled` or `aria-disabled` attribute
   * are skipped in the list navigation — however, this requires the items to
   * be rendered.
   * This prop allows you to manually specify indices which should be disabled,
   * overriding the default logic.
   * For Windows-style select popups, where the menu does not open when
   * navigating via arrow keys, specify an empty array.
   * @default undefined
   */
  disabledIndices?: ReadonlyArray<number> | ((index: number) => boolean) | undefined;
  /**
   * Determines whether focus can escape the list, such that nothing is selected
   * after navigating beyond the boundary of the list. In some
   * autocomplete/combobox components, this may be desired, as screen
   * readers will return to the input.
   * `loopFocus` must be `true`.
   * @default false
   */
  allowEscape?: boolean | undefined;
  /**
   * Determines whether focus should loop around when navigating past the first
   * or last item.
   * @default false
   */
  loopFocus?: boolean | undefined;
  /**
   * If the list is nested within another one (e.g. a nested submenu), the
   * navigation semantics change.
   * @default false
   */
  nested?: boolean | undefined;
  /**
   * Allows to specify the orientation of the parent list, which is used to
   * determine the direction of the navigation.
   */
  parentOrientation?: Orientation;
  /**
   * Whether the direction of the floating element's navigation is in RTL
   * layout.
   * @default false
   */
  rtl?: boolean | undefined;
  /**
   * Whether the focus is virtual (using `aria-activedescendant`).
   * Use this if you need focus to remain on the reference element
   * (such as an input), but allow arrow keys to navigate list items.
   * This is common in autocomplete listbox components.
   * Your virtually-focused list items must have a unique `id` set on them.
   * @default false
   */
  virtual?: boolean | undefined;
  /**
   * The orientation in which navigation occurs.
   * @default 'vertical'
   */
  orientation?: Orientation;
  /**
   * The orientation used to open the list from its trigger.
   * @default orientation
   */
  triggerOrientation?: Orientation;
  /**
   * Whether to clear the active index when the pointer leaves an item.
   * @default true
   */
  resetOnPointerLeave?: boolean | undefined;
  /**
   * Whether to scroll the active item into view when navigating, evaluated when a scroll would
   * occur. Return `false` when an external mechanism owns the scroll position of the list (such
   * as a virtualizer): the DOM scroll here is asynchronous, so it can operate on a stale layout
   * and drag the scroll position away from where that mechanism placed it.
   * @default undefined (scrolls into view)
   */
  scrollItemIntoView?: (() => boolean) | undefined;
  /**
   * Focus target used when a nested list returns to a virtually focused parent.
   */
  nestedReturnFocusRef?: React.RefObject<HTMLElement | null> | undefined;
  /**
   * Computes two-dimensional list navigation for grid-capable consumers.
   */
  grid?: typeof gridNavigation | null | undefined;
  /**
   * Whether Tab closes the open list the same way Shift+Tab does.
   * @default false
   */
  closeOnTab?: boolean | undefined;
}

/**
 * The index a page key moves the highlight to from `currentIndex`. With nothing highlighted there
 * is no position to page from, so it lands on the end it travels from, the way an arrow key does.
 */
function getPagedListIndex(
  list: ReadonlyArray<HTMLElement | null>,
  currentIndex: number,
  options: {
    decrement: boolean;
    disabledIndices: UseListNavigationProps['disabledIndices'];
    minIndex: number;
    maxIndex: number;
  },
) {
  const { decrement, disabledIndices, minIndex, maxIndex } = options;

  if (currentIndex < 0) {
    return decrement ? maxIndex : minIndex;
  }

  const startingIndex = Math.min(
    maxIndex,
    Math.max(minIndex, currentIndex + (decrement ? -LIST_PAGE_SIZE : LIST_PAGE_SIZE)),
  );

  if (!isListIndexDisabled(list, startingIndex, disabledIndices)) {
    return startingIndex;
  }

  // Carry on in the direction of travel, and only turn back when the page landed against a
  // disabled run at the end of the list.
  const ahead = findNonDisabledListIndex(list, { startingIndex, decrement, disabledIndices });
  return isIndexOutOfListBounds(list, ahead)
    ? findNonDisabledListIndex(list, { startingIndex, decrement: !decrement, disabledIndices })
    : ahead;
}

type ListNavigationItemEvent = React.SyntheticEvent<HTMLElement>;

function createListNavigation(
  store: PopupInteractionStore,
  getProps: () => UseListNavigationProps,
  focusFrame: AnimationFrame,
  populateFrame: AnimationFrame,
) {
  // The committed open state. The store can be ahead of it while an event is being handled.
  let isOpen = store.select('open');
  let previousOpen = isOpen;
  let previousMounted = store.select('positionerElement') != null;

  let currentIndex = -1;
  let isPointerModality = true;

  // The key pressed on the trigger, which decides which end of the list to highlight on open.
  let openKey: string | null = null;
  let focusOnOpen: boolean | 'auto' = 'auto';

  let forceSyncFocus = false;
  let forceScrollIntoView = false;
  let cancelQueuedFocus: (() => void) | undefined;

  function navigate(index: number, event?: React.SyntheticEvent) {
    currentIndex = index;
    getProps().onNavigate?.(index === -1 ? null : index, event);
  }

  function getFocusElement() {
    return getFloatingFocusElement(store.select('positionerElement'));
  }

  function close(
    event: React.KeyboardEvent,
    reason: typeof REASONS.listNavigation | typeof REASONS.focusOut,
  ) {
    // Closing can clear the anchor, so it's read first.
    const returnElement = getProps().nestedReturnFocusRef?.current ?? store.select('anchorElement');
    const details = createChangeEventDetails(reason, event.nativeEvent);
    store.setOpen(false, details);

    if (
      isHTMLElement(returnElement) &&
      (reason === REASONS.listNavigation || !details.isCanceled)
    ) {
      returnElement.focus();
    }
  }

  function focusItem() {
    // Synchronous navigation must also supersede any deferred focus from an earlier update.
    focusFrame.cancel();

    const { listRef, virtual } = getProps();
    const initialItem = listRef.current[currentIndex];
    const scrollIntoView = forceScrollIntoView;

    function runFocus(item: HTMLElement) {
      if (!virtual) {
        cancelQueuedFocus = enqueueFocus(item, { sync: forceSyncFocus, preventScroll: true });
      }
    }

    function focusWaitedItem() {
      const item = listRef.current[currentIndex] || initialItem;

      if (!item) {
        return;
      }

      if (!initialItem) {
        runFocus(item);
      }

      if ((scrollIntoView || !isPointerModality) && (getProps().scrollItemIntoView?.() ?? true)) {
        // JSDOM doesn't support `.scrollIntoView()`.
        item.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }
    }

    if (initialItem) {
      runFocus(initialItem);
    }

    if (forceSyncFocus) {
      focusWaitedItem();
    } else {
      focusFrame.request(focusWaitedItem);
    }
  }

  function handleListKeyDown(event: React.KeyboardEvent) {
    const {
      listRef,
      activeIndex,
      disabledIndices,
      orientation,
      rtl = false,
      loopFocus = false,
      allowEscape = false,
      grid,
    } = getProps();
    const { key } = event;
    const list = listRef.current;

    isPointerModality = false;
    forceSyncFocus = true;

    if (
      // When composing a character, Chrome fires ArrowDown twice. `event.isComposing` is unreliable
      // in Safari.
      event.which === 229 ||
      // While the popup animates out, navigating would highlight an item for the next open.
      (!isOpen && event.currentTarget === getFocusElement())
    ) {
      return;
    }

    if (getProps().nested && isCrossOrientationCloseKey(key, orientation, rtl)) {
      // If the nested list's close key is also the parent navigation key, let the parent navigate.
      if (!isMainOrientationKey(key, getProps().parentOrientation)) {
        stopEvent(event);
      }

      close(event, REASONS.listNavigation);
      return;
    }

    // The consumer owns `activeIndex` and may decline a navigation this hook proposed, such as a
    // virtual list keeping its highlight when the reference is refocused. Declining produces no
    // re-render, so reconcile here: otherwise the cursor drifts from the rendered highlight and
    // this key moves from the wrong position.
    if (activeIndex != null && !isIndexOutOfListBounds(list, activeIndex)) {
      currentIndex = activeIndex;
    }

    const startIndex = currentIndex;
    const minIndex = getMinListIndex(listRef, disabledIndices);
    const maxIndex = getMaxListIndex(listRef, disabledIndices);

    // Unlike Home and End, paging has no caret meaning in a single-line input, so it is offered
    // to a typeable combobox reference too, but not to a `<textarea>`, where it moves the caret. It
    // is what makes a long list traversable from the keyboard without turning the scroll container
    // into a tab stop: the list scrolls because the highlight moves, which is the only way to reach
    // the far end of a windowed collection whose items are not all in the DOM. With a modifier, the
    // page keys are browser shortcuts, such as Ctrl+Page Down for the next tab.
    if (
      isOpen &&
      (key === PAGE_UP || key === PAGE_DOWN) &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      (getTarget(event.nativeEvent) as Element | null)?.tagName !== 'TEXTAREA'
    ) {
      if (minIndex <= maxIndex) {
        stopEvent(event);

        const nextIndex = getPagedListIndex(list, startIndex, {
          decrement: key === PAGE_UP,
          disabledIndices,
          minIndex,
          maxIndex,
        });

        if (!isIndexOutOfListBounds(list, nextIndex) && nextIndex !== startIndex) {
          navigate(nextIndex, event);
        }
      }

      return;
    }

    if ((key === 'Home' || key === 'End') && !isTypeableCombobox(store.select('anchorElement'))) {
      stopEvent(event);
      navigate(key === 'Home' ? minIndex : maxIndex, event);
    }

    // Grid navigation is injected by grid-capable consumers so non-grid
    // consumers (menu, select) tree-shake the grid helpers out.
    const gridIndex = grid?.(
      event,
      currentIndex,
      listRef,
      loopFocus,
      disabledIndices,
      minIndex,
      maxIndex,
    );

    // The grid navigator returns the unchanged index for keys it does not handle, and
    // reporting that as a navigation would re-emit the current highlight on every keydown.
    if (gridIndex != null && gridIndex !== currentIndex) {
      navigate(gridIndex, event);
    }

    if (!isMainOrientationKey(key, orientation)) {
      return;
    }

    stopEvent(event);

    const decrement = !isMainOrientationToEndKey(key, orientation, rtl);

    // Start from the edge if no item is focused. Focus can also rest on a container inside the
    // popup, such as a list that holds the `menu` role. Keys bubbling from a portaled submenu
    // are not in this popup's DOM, so they navigate from the current index.
    const focusedElement = activeElement(event.currentTarget.ownerDocument);
    if (
      isOpen &&
      !getProps().virtual &&
      contains(event.currentTarget, focusedElement) &&
      !list.some((item) => item != null && contains(item, focusedElement))
    ) {
      navigate(decrement ? maxIndex : minIndex, event);

      // The boundary item may already be highlighted, so `activeIndex` won't change and the
      // effect that moves focus to the highlighted item won't run.
      if (activeIndex === currentIndex) {
        focusItem();
      }

      return;
    }

    const { index, wrapped } = getNextListIndex(list, startIndex, {
      decrement,
      loopFocus,
      allowEscape,
      disabledIndices,
      minIndex,
      maxIndex,
    });

    if (wrapped) {
      // Give time for virtualizers to update the listRef.
      forceSyncFocus = false;
    }

    navigate(index, event);
  }

  function syncCurrentTarget(event: ListNavigationItemEvent) {
    const { listRef, activeIndex } = getProps();
    const index = listRef.current.indexOf(event.currentTarget);

    if (isOpen && index !== -1 && (currentIndex !== index || activeIndex !== index)) {
      navigate(index, event);
    }
  }

  function checkVirtualMouse(event: React.MouseEvent) {
    const { focusItemOnOpen = 'auto', virtual } = getProps();

    if (focusItemOnOpen === 'auto' && isVirtualClick(event.nativeEvent)) {
      focusOnOpen = !virtual;
    }
  }

  function checkVirtualPointer(event: React.PointerEvent) {
    const { focusItemOnOpen = 'auto' } = getProps();

    // `pointerdown` fires first, so it resets the state too.
    focusOnOpen =
      (focusItemOnOpen === 'auto' && isVirtualPointerEvent(event.nativeEvent)) || focusItemOnOpen;
  }

  const props: ElementProps = {
    reference: {
      onKeyDown(event) {
        const {
          listRef,
          selectedIndex,
          disabledIndices,
          orientation,
          triggerOrientation = orientation,
          parentOrientation,
          nested,
          rtl = false,
          virtual,
          openOnArrowKeyDown = true,
        } = getProps();
        const { key } = event;
        const open = store.select('open');

        isPointerModality = false;

        if (virtual && open && (!nested || isTypeableElement(event.currentTarget))) {
          handleListKeyDown(event);
          return;
        }

        const isOpenKey =
          (open || openOnArrowKeyDown) &&
          (nested
            ? isCrossOrientationOpenKey(key, parentOrientation, rtl)
            : isMainOrientationKey(key, open ? orientation : triggerOrientation));

        if (isOpenKey || key === 'Enter' || key.trim() === '') {
          openKey = key;
        }

        if (!isOpenKey) {
          return;
        }

        if (!nested) {
          currentIndex = selectedIndex ?? currentIndex;

          if (open) {
            handleListKeyDown(event);
            return;
          }
        }

        stopEvent(event);

        if (!open) {
          store.setOpen(
            true,
            createChangeEventDetails(
              REASONS.listNavigation,
              event.nativeEvent,
              event.currentTarget as HTMLElement,
            ),
          );
          return;
        }

        navigate(getMinListIndex(listRef, disabledIndices), event);

        if (virtual) {
          getFocusElement()?.focus();
        }
      },

      onFocus(event) {
        // Under virtual focus the trigger can be focused while the popup is open, such as before a
        // pointer press closes it in Safari, which must not clear the highlight.
        if (event.target === event.currentTarget && store.select('open') && !getProps().virtual) {
          navigate(-1, event);
        }
      },

      onPointerDown: checkVirtualPointer,
      onPointerEnter: checkVirtualPointer,
      onMouseDown: checkVirtualMouse,
      onClick: checkVirtualMouse,
    },

    floating: {
      onKeyDown(event) {
        if (isEventFromNestedPopup(event)) {
          return;
        }

        const { virtual, closeOnTab } = getProps();
        if (event.key !== 'Tab' || !(event.shiftKey || closeOnTab) || virtual || !isOpen) {
          handleListKeyDown(event);
          return;
        }

        // A submenu's keys bubble here through the React tree, but it handles Tab itself.
        if (contains(getFocusElement(), getTarget(event.nativeEvent) as Element | null)) {
          stopEvent(event);
          close(event, REASONS.focusOut);
        }
      },

      onPointerMove(event) {
        if (!isStationaryWebKitPointer(event)) {
          isPointerModality = true;
        }
      },
    },

    item: {
      onFocus(event) {
        forceSyncFocus = true;
        syncCurrentTarget(event);
      },

      onMouseMove(event) {
        if (isStationaryWebKitPointer(event)) {
          return;
        }

        forceSyncFocus = true;
        forceScrollIntoView = false;

        if (getProps().focusItemOnHover !== false) {
          syncCurrentTarget(event);
        }
      },

      onPointerLeave(event) {
        const {
          listRef,
          virtual,
          focusItemOnHover = true,
          resetOnPointerLeave = true,
        } = getProps();

        if (!isOpen || !isPointerModality || event.pointerType === 'touch') {
          return;
        }

        forceSyncFocus = true;

        const relatedTarget = isElement(event.relatedTarget) ? event.relatedTarget : null;

        if (
          !resetOnPointerLeave ||
          !focusItemOnHover ||
          listRef.current.some((item) => contains(item, relatedTarget))
        ) {
          return;
        }

        cancelQueuedFocus?.();
        cancelQueuedFocus = undefined;
        navigate(-1, event);

        if (!virtual) {
          const focusElement = getFocusElement();

          if (contains(focusElement, activeElement(ownerDocument(focusElement)))) {
            focusElement?.focus({ preventScroll: true });
          }
        }
      },
    },
  };

  return [
    props,

    function syncOpen(open: boolean, focusItemOnOpen: boolean | 'auto') {
      // An explicit `focusItemOnOpen` can change one render before `open` does, which must not
      // discard the key the trigger just recorded.
      if (isOpen && !open) {
        openKey = null;
      }

      isOpen = open;

      // Explicit values can change with the opening interaction. Keep an inferred 'auto' value
      // from the trigger event, but apply a boolean before the initial highlight is synchronized.
      if (!open || focusItemOnOpen !== 'auto') {
        focusOnOpen = focusItemOnOpen;
      }
    },

    // Highlights the selected item on open, and resets the highlight on close.
    function syncSelectedIndex(open: boolean, selectedIndex: number | null) {
      if (open) {
        currentIndex = selectedIndex ?? -1;

        if (focusOnOpen && selectedIndex != null) {
          // Regardless of the pointer modality, the selected item comes into view on open.
          forceScrollIntoView = true;
          navigate(selectedIndex);
        }
      } else if (previousMounted) {
        navigate(-1);
      }
    },

    // Focuses the highlighted item while open.
    function syncActiveIndex(open: boolean, mounted: boolean, activeIndex: number | null) {
      const { listRef, selectedIndex, triggerOrientation, orientation, rtl, nested } = getProps();

      if (!open) {
        forceSyncFocus = false;
        return;
      }

      if (!mounted) {
        return;
      }

      if (activeIndex != null) {
        if (!isIndexOutOfListBounds(listRef.current, activeIndex)) {
          currentIndex = activeIndex;
          focusItem();
          forceScrollIntoView = false;
        }

        return;
      }

      forceSyncFocus = false;

      if (selectedIndex != null) {
        return;
      }

      // Reset while open, such as when the list changed.
      if (previousMounted) {
        currentIndex = -1;
        focusItem();
      }

      if (
        (previousOpen && previousMounted) ||
        !focusOnOpen ||
        (openKey == null && focusOnOpen !== true)
      ) {
        return;
      }

      let runs = 0;

      function highlightEdge() {
        if (listRef.current[0] == null) {
          // Avoid letting the browser paint if possible on the first try, otherwise use rAF.
          // Don't try more than twice, since something is wrong otherwise.
          if (runs === 0) {
            queueMicrotask(highlightEdge);
          } else if (runs === 1) {
            populateFrame.request(highlightEdge);
          }

          runs += 1;
          return;
        }

        // The key came from the trigger, so it is read on the trigger's orientation.
        const fromStart =
          nested ||
          openKey == null ||
          isMainOrientationToEndKey(openKey, triggerOrientation ?? orientation, !!rtl);

        openKey = null;

        // `disabledIndices` is deliberately not forwarded as is, so attribute-disabled items are
        // skipped on open even when the consumer passes an empty array (#2604). It is still
        // consulted alongside the DOM state, because an item that a virtualized list leaves
        // unmounted is otherwise indistinguishable from an enabled one.
        const isDisabled = (index: number) =>
          isExplicitlyDisabledIndex(index, getProps().disabledIndices) ||
          Boolean(isListIndexDisabled(listRef.current, index));

        navigate(
          fromStart ? getMinListIndex(listRef, isDisabled) : getMaxListIndex(listRef, isDisabled),
        );
      }

      highlightEdge();
    },

    function commit(open: boolean, mounted: boolean, enabled: boolean) {
      // Ensure the parent popup has focus when a nested one unmounts, to allow arrow key
      // navigation to work after the pointer leaves the child.
      if (enabled && previousMounted && !mounted && isPointerModality && !getProps().virtual) {
        const tree = store.select('popupTree');
        const parent = tree?.getNode(store.select('popupParentNodeId'))?.context?.elements.floating;
        const focusedElement = activeElement(ownerDocument(parent ?? null));

        if (
          parent &&
          !tree!.nodes.some((node) => contains(node.context?.elements.floating, focusedElement))
        ) {
          parent.focus({ preventScroll: true });
        }
      }

      previousOpen = open;
      previousMounted = mounted;
    },
  ] as const;
}

/**
 * Adds arrow key-based navigation of a list of items, either using real DOM
 * focus or virtual focus.
 * @see https://floating-ui.com/docs/useListNavigation
 */
export function useListNavigation(
  store: PopupInteractionStore,
  props: UseListNavigationProps,
): ElementProps {
  const { activeIndex, selectedIndex = null, focusItemOnOpen = 'auto', enabled = true } = props;

  const open = store.useState('open');
  const positionerElement = store.useState('positionerElement');
  const mounted = positionerElement != null;

  const focusFrame = useAnimationFrame();
  const populateFrame = useAnimationFrame();
  const getProps = useStableCallback(() => props);

  const [elementProps, syncOpen, syncSelectedIndex, syncActiveIndex, commit] = React.useMemo(
    () => createListNavigation(store, getProps, focusFrame, populateFrame),
    [store, getProps, focusFrame, populateFrame],
  );

  useIsoLayoutEffect(() => syncOpen(open, focusItemOnOpen), [syncOpen, open, focusItemOnOpen]);

  useIsoLayoutEffect(() => {
    if (enabled) {
      syncSelectedIndex(open && positionerElement != null, selectedIndex);
    }
  }, [syncSelectedIndex, enabled, open, positionerElement, selectedIndex]);

  useIsoLayoutEffect(() => {
    if (enabled) {
      syncActiveIndex(open, positionerElement != null, activeIndex);
    }
  }, [syncActiveIndex, enabled, open, positionerElement, activeIndex]);

  useIsoLayoutEffect(() => commit(open, mounted, enabled));

  return enabled ? elementProps : EMPTY_OBJECT;
}
