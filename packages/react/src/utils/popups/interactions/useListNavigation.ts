'use client';
import * as React from 'react';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { ownerDocument } from '@base-ui/utils/owner';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { platform } from '@base-ui/utils/platform';
import { activeElement, contains, getTarget } from '@base-ui/utils/shadowDom';
import { isElement, isHTMLElement } from '@floating-ui/utils/dom';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import type { ElementProps, PopupInteractionStore } from '../types';
import {
  getMaxListIndex,
  getMinListIndex,
  getNextListIndex,
  isIndexOutOfListBounds,
} from '../../../internals/composite/listIndex';
import type { gridNavigation } from './gridNavigation';
import { ARROW_DOWN, ARROW_LEFT, ARROW_RIGHT, ARROW_UP } from '../constants';
import { getFloatingFocusElement, isTypeableCombobox, isTypeableElement } from '../element';
import { enqueueFocus } from '../focus/enqueueFocus';
import { isVirtualClick, isVirtualPointerEvent, stopEvent } from '../event';

// WebKit fires zero-delta `mousemove`/`pointermove` events when the list scrolls
// beneath a stationary pointer, moving the highlight during keyboard navigation.
// https://github.com/mui/base-ui/issues/4002
function isStationaryWebKitPointer(event: React.MouseEvent | React.PointerEvent) {
  return platform.engine.webkit && event.movementX === 0 && event.movementY === 0;
}

function doSwitch(
  orientation: UseListNavigationProps['orientation'],
  vertical: boolean,
  horizontal: boolean,
) {
  switch (orientation) {
    case 'vertical':
      return vertical;
    case 'horizontal':
      return horizontal;
    default:
      return vertical || horizontal;
  }
}

export function isMainOrientationKey(
  key: string,
  orientation: UseListNavigationProps['orientation'],
) {
  const vertical = key === ARROW_UP || key === ARROW_DOWN;
  const horizontal = key === ARROW_LEFT || key === ARROW_RIGHT;
  return doSwitch(orientation, vertical, horizontal);
}

export function isMainOrientationToEndKey(
  key: string,
  orientation: UseListNavigationProps['orientation'],
  rtl?: boolean,
) {
  const vertical = key === ARROW_DOWN;
  const horizontal = rtl ? key === ARROW_LEFT : key === ARROW_RIGHT;
  return (
    doSwitch(orientation, vertical, horizontal) || key === 'Enter' || key === ' ' || key === ''
  );
}

export function isCrossOrientationOpenKey(
  key: string,
  orientation: UseListNavigationProps['orientation'],
  rtl?: boolean,
) {
  const vertical = rtl ? key === ARROW_LEFT : key === ARROW_RIGHT;
  const horizontal = key === ARROW_DOWN;
  return doSwitch(orientation, vertical, horizontal);
}

export function isCrossOrientationCloseKey(
  key: string,
  orientation: UseListNavigationProps['orientation'],
  rtl?: boolean,
  grid?: boolean,
) {
  const vertical = rtl ? key === ARROW_RIGHT : key === ARROW_LEFT;
  const horizontal = key === ARROW_UP;
  if (orientation === 'both' || (orientation === 'horizontal' && grid)) {
    return key === 'Escape';
  }
  return doSwitch(orientation, vertical, horizontal);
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
   * This is useful when list navigation is used within a Composite,
   * as the hook can't determine the orientation of the parent list automatically.
   */
  parentOrientation?: UseListNavigationProps['orientation'] | undefined;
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
  orientation?: 'vertical' | 'horizontal' | 'both' | undefined;
  /**
   * The orientation used to open the list from its trigger.
   * @default orientation
   */
  triggerOrientation?: 'vertical' | 'horizontal' | 'both' | undefined;
  /**
   * The id of the root component.
   */
  id?: string | undefined;
  /**
   * Whether to clear the active index when the pointer leaves an item.
   * @default true
   */
  resetOnPointerLeave?: boolean | undefined;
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

type OpenTriggerHandler = (event: React.SyntheticEvent, isArrow?: boolean) => void;

interface ListNavigationOpening {
  focus: boolean | 'auto';
  key: string | null;
  pointer: boolean;
  onTrigger: OpenTriggerHandler | undefined;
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
  const triggerNavigation = useListNavigationTrigger(store, props, store.useState('open'));
  return useListNavigationPopup(store, props, triggerNavigation);
}

/** Keeps the opening key and pointer modality available before the popup mounts. */
export function useListNavigationTrigger(
  store: PopupInteractionStore,
  props: UseListNavigationProps,
  open: boolean,
) {
  const {
    enabled = true,
    nested,
    rtl,
    virtual,
    focusItemOnOpen = 'auto',
    openOnArrowKeyDown = true,
    orientation = 'vertical',
    triggerOrientation = orientation,
    parentOrientation,
  } = props;

  const opening = useRefWithInit<ListNavigationOpening>(() => ({
    focus: focusItemOnOpen,
    key: null,
    pointer: true,
    onTrigger: undefined,
  })).current;

  useIsoLayoutEffect(() => {
    if (!open) {
      opening.key = null;
    }
  }, [open, opening]);

  const trigger: ElementProps['trigger'] = React.useMemo(() => {
    function openOnNavigationKeyDown(event: React.KeyboardEvent) {
      store.setOpen(
        true,
        createChangeEventDetails(
          REASONS.listNavigation,
          event.nativeEvent,
          event.currentTarget as HTMLElement,
        ),
      );
    }

    function checkVirtualMouse(event: React.PointerEvent) {
      if (focusItemOnOpen === 'auto' && isVirtualClick(event.nativeEvent)) {
        opening.focus = !virtual;
      }
    }

    function checkVirtualPointer(event: React.PointerEvent) {
      // `pointerdown` fires first, reset the state then perform the checks.
      opening.focus = focusItemOnOpen;
      if (focusItemOnOpen === 'auto' && isVirtualPointerEvent(event.nativeEvent)) {
        opening.focus = true;
      }
    }

    return {
      onKeyDown(event) {
        // non-reactive open state (to prevent re-creation of the handler)
        const currentOpen = store.select('open');
        opening.pointer = false;

        if (virtual && currentOpen && (!nested || isTypeableElement(event.currentTarget))) {
          return opening.onTrigger?.(event);
        }
        if (!currentOpen && !openOnArrowKeyDown && event.key.startsWith('Arrow')) {
          return undefined;
        }
        const parentAxis = nested ? getParentOrientation(store, parentOrientation) : undefined;
        const isArrowKey = nested
          ? isCrossOrientationOpenKey(event.key, parentAxis, rtl)
          : isMainOrientationKey(event.key, currentOpen ? orientation : triggerOrientation);

        if (isArrowKey || event.key === 'Enter' || event.key.trim() === '') {
          opening.key = nested && isMainOrientationKey(event.key, parentAxis) ? null : event.key;
        }

        if (isArrowKey) {
          stopEvent(event);
          if (currentOpen) {
            opening.onTrigger?.(event, true);
          } else {
            openOnNavigationKeyDown(event);
          }
        }

        return undefined;
      },
      onFocus(event) {
        if (event.target === event.currentTarget && store.select('open') && !virtual) {
          opening.onTrigger?.(event);
        }
      },
      onPointerDown: checkVirtualPointer,
      onPointerEnter: checkVirtualPointer,
      onMouseDown: checkVirtualMouse,
      onClick: checkVirtualMouse,
    };
  }, [
    focusItemOnOpen,
    nested,
    store,
    openOnArrowKeyDown,
    orientation,
    triggerOrientation,
    parentOrientation,
    rtl,
    opening,
    virtual,
  ]);

  return { opening, open, trigger: enabled ? trigger : undefined };
}

function getParentOrientation(
  store: PopupInteractionStore,
  parentOrientation: UseListNavigationProps['orientation'],
) {
  return (
    parentOrientation ??
    store.select('popupTree')?.getNode(store.select('popupParentNodeId'))?.context?.rootStore
      .context.orientation
  );
}

/** Focus movement and item handlers are needed once the list is mounted. */
export function useListNavigationPopup(
  store: PopupInteractionStore,
  props: UseListNavigationProps,
  triggerNavigation: ReturnType<typeof useListNavigationTrigger>,
): ElementProps {
  const { opening, open, trigger } = triggerNavigation;
  const {
    listRef,
    activeIndex,
    onNavigate: onNavigateProp,
    enabled = true,
    selectedIndex = null,
    allowEscape = false,
    loopFocus = false,
    nested = false,
    rtl = false,
    virtual = false,
    focusItemOnOpen = 'auto',
    focusItemOnHover = true,
    disabledIndices,
    orientation = 'vertical',
    triggerOrientation = orientation,
    parentOrientation,
    id,
    resetOnPointerLeave = true,
    nestedReturnFocusRef,
    grid: navigateGrid,
    closeOnTab = false,
  } = props;

  const isGrid = navigateGrid != null;

  if (process.env.NODE_ENV !== 'production') {
    if (allowEscape) {
      if (!loopFocus) {
        console.warn('`useListNavigation` looping must be enabled to allow escaping.');
      }

      if (!virtual) {
        console.warn('`useListNavigation` must be virtual to allow escaping.');
      }
    }

    if (orientation === 'vertical' && isGrid) {
      console.warn(
        'In grid list navigation mode, the `orientation` should',
        'be either "horizontal" or "both".',
      );
    }
  }

  const positionerElement = store.useState('positionerElement');
  const anchorElement = store.useState('anchorElement');

  const storeContext = store.context;

  // Event handlers survive in the trigger's previous React render. Capture the mounted flag
  // and resolve focus targets from the store only when an event needs them.
  const hasPositioner = Boolean(positionerElement);
  // Replacing an open positioner resynchronizes the list. Once closed, its presence alone
  // matters, so the previous effect dependencies can release the exiting subtree.
  const openPositioner = open ? positionerElement : null;
  const typeableComboboxReference = isTypeableCombobox(anchorElement);

  const tree = store.useState('popupTree');

  const indexRef = React.useRef(selectedIndex ?? -1);

  const onNavigate = useStableCallback((event?: React.SyntheticEvent) => {
    onNavigateProp?.(indexRef.current === -1 ? null : indexRef.current, event);
  });

  const previousMountedRef = React.useRef(hasPositioner);
  const previousOpenRef = React.useRef(open);
  const forceSyncFocusRef = React.useRef(false);
  const forceScrollIntoViewRef = React.useRef(false);
  const cancelQueuedFocusRef = React.useRef<(() => void) | null>(null);

  const disabledIndicesRef = useValueAsRef(disabledIndices);
  const latestOpenRef = useValueAsRef(open);
  const selectedIndexRef = useValueAsRef(selectedIndex);
  const resetOnPointerLeaveRef = useValueAsRef(resetOnPointerLeave);

  const focusFrame = useAnimationFrame();
  const waitForListPopulatedFrame = useAnimationFrame();

  const focusItem = useStableCallback(() => {
    // Synchronous navigation must also supersede any deferred focus from an earlier update.
    focusFrame.cancel();

    function runFocus(item: HTMLElement) {
      if (!virtual) {
        cancelQueuedFocusRef.current = enqueueFocus(item, {
          sync: forceSyncFocusRef.current,
          preventScroll: true,
        });
      }
    }

    const initialItem = listRef.current[indexRef.current];
    const forceScrollIntoView = forceScrollIntoViewRef.current;

    if (initialItem) {
      runFocus(initialItem);
    }

    const focusWaitedItem = () => {
      const waitedItem = listRef.current[indexRef.current] || initialItem;

      if (!waitedItem) {
        return;
      }

      if (!initialItem) {
        runFocus(waitedItem);
      }

      if (forceScrollIntoView || !opening.pointer) {
        // JSDOM doesn't support `.scrollIntoView()` but it's widely supported
        // by all browsers.
        waitedItem.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }
    };

    if (forceSyncFocusRef.current) {
      focusWaitedItem();
    } else {
      focusFrame.request(focusWaitedItem);
    }
  });

  useIsoLayoutEffect(() => {
    storeContext.orientation = orientation;
  }, [storeContext, orientation]);

  useIsoLayoutEffect(() => {
    // Explicit values can change with the opening interaction. Keep an inferred 'auto' value
    // from the trigger event, but apply a boolean before the initial highlight is synchronized.
    if (!open || focusItemOnOpen !== 'auto') {
      opening.focus = focusItemOnOpen;
    }
  }, [open, focusItemOnOpen, opening]);

  // Sync `selectedIndex` to be the `activeIndex` upon opening the floating
  // element. Also, reset `activeIndex` upon closing the floating element.
  useIsoLayoutEffect(() => {
    if (!enabled) {
      return;
    }

    if (open && hasPositioner) {
      indexRef.current = selectedIndex ?? -1;
      if (opening.focus && selectedIndex != null) {
        // Regardless of the pointer modality, we want to ensure the selected
        // item comes into view when the floating element is opened.
        forceScrollIntoViewRef.current = true;
        onNavigate();
      }
    } else if (previousMountedRef.current) {
      // Reset the active index when the list is no longer open and mounted (closing or
      // unmounting). `onNavigate` is a stable callback that always forwards to the latest
      // `onNavigate` prop.
      indexRef.current = -1;
      onNavigate();
    }
  }, [enabled, open, hasPositioner, openPositioner, selectedIndex, onNavigate, opening]);

  // Sync `activeIndex` to be the focused item while the floating element is
  // open.
  useIsoLayoutEffect(() => {
    if (!enabled) {
      return;
    }
    if (!open) {
      forceSyncFocusRef.current = false;
      return;
    }
    if (!openPositioner) {
      return;
    }

    if (activeIndex == null) {
      forceSyncFocusRef.current = false;

      if (selectedIndexRef.current != null) {
        return;
      }

      // Reset while the floating element was open (e.g. the list changed).
      if (previousMountedRef.current) {
        indexRef.current = -1;
        focusItem();
      }

      // Initial sync.
      if (
        (!previousOpenRef.current || !previousMountedRef.current) &&
        opening.focus &&
        (opening.key != null || opening.focus === true)
      ) {
        let runs = 0;
        const waitForListPopulated = () => {
          if (listRef.current[0] == null) {
            // Avoid letting the browser paint if possible on the first try,
            // otherwise use rAF. Don't try more than twice, since something
            // is wrong otherwise.
            if (runs === 0) {
              queueMicrotask(waitForListPopulated);
            } else if (runs === 1) {
              waitForListPopulatedFrame.request(waitForListPopulated);
            }
            runs += 1;
          } else {
            // Initially focus the first non-disabled item. `disabledIndices` is deliberately
            // omitted here so attribute-disabled items (`disabled`/`aria-disabled`) are skipped
            // on open even when the consumer passes an empty `disabledIndices` array. Passing it
            // would regress that behavior (see mui/base-ui#2604).
            // The key came from the trigger, so it is read on the trigger's orientation.
            indexRef.current =
              opening.key == null ||
              isMainOrientationToEndKey(opening.key, triggerOrientation, rtl) ||
              nested
                ? getMinListIndex(listRef)
                : getMaxListIndex(listRef);
            opening.key = null;
            onNavigate();
          }
        };

        waitForListPopulated();
      }
    } else if (!isIndexOutOfListBounds(listRef.current, activeIndex)) {
      indexRef.current = activeIndex;
      focusItem();
      forceScrollIntoViewRef.current = false;
    }
  }, [
    enabled,
    open,
    openPositioner,
    activeIndex,
    selectedIndexRef,
    nested,
    listRef,
    triggerOrientation,
    rtl,
    onNavigate,
    focusItem,
    waitForListPopulatedFrame,
    opening,
  ]);

  // Ensure the parent floating element has focus when a nested child closes
  // to allow arrow key navigation to work after the pointer leaves the child.
  useIsoLayoutEffect(() => {
    if (!enabled || hasPositioner || !tree || virtual || !previousMountedRef.current) {
      return;
    }

    const parent = tree.getNode(store.select('popupParentNodeId'))?.context?.elements.floating;
    // `positionerElement` is null here (see the guard above), so resolve the owner document
    // from an in-DOM element for realm-safety (shadow DOM/iframes): the reference element, falling
    // back to the parent floating element when the reference is virtual (`anchorElement` is null).
    const activeEl = activeElement(ownerDocument(anchorElement ?? parent ?? null));
    const treeContainsActiveEl = tree.nodes.some((node) =>
      contains(node.context?.elements.floating, activeEl),
    );

    if (parent && !treeContainsActiveEl && opening.pointer) {
      parent.focus({ preventScroll: true });
    }
  }, [enabled, hasPositioner, anchorElement, tree, store, virtual, opening]);

  useIsoLayoutEffect(() => {
    previousOpenRef.current = open;
    previousMountedRef.current = hasPositioner;
  });

  const syncCurrentTarget = useStableCallback((event: React.SyntheticEvent<any>) => {
    if (!latestOpenRef.current) {
      return;
    }

    const index = listRef.current.indexOf(event.currentTarget);
    if (index !== -1 && (indexRef.current !== index || activeIndex !== index)) {
      indexRef.current = index;
      onNavigate(event);
    }
  });

  const commonOnKeyDown = useStableCallback((event: React.KeyboardEvent) => {
    opening.pointer = false;
    forceSyncFocusRef.current = true;

    // When composing a character, Chrome fires ArrowDown twice. Firefox/Safari
    // don't appear to suffer from this. `event.isComposing` is avoided due to
    // Safari not supporting it properly (although it's not needed in the first
    // place for Safari, just avoiding any possible issues).
    if (event.which === 229) {
      return;
    }

    // If the floating element is animating out, ignore navigation. Otherwise,
    // the `activeIndex` gets set to 0 despite not being open so the next time
    // the user ArrowDowns, the first item won't be focused.
    if (!latestOpenRef.current && event.currentTarget === getPopupFocusElement(store)) {
      return;
    }

    if (nested && isCrossOrientationCloseKey(event.key, orientation, rtl, isGrid)) {
      // If the nested list's close key is also the parent navigation key,
      // let the parent navigate. Otherwise, stop propagating the event.
      if (!isMainOrientationKey(event.key, getParentOrientation(store, parentOrientation))) {
        stopEvent(event);
      }

      store.setOpen(false, createChangeEventDetails(REASONS.listNavigation, event.nativeEvent));

      const returnElement = nestedReturnFocusRef?.current ?? anchorElement;
      if (isHTMLElement(returnElement)) {
        returnElement.focus();
      }

      return;
    }

    // The consumer owns `activeIndex` and may decline a navigation this hook proposed, such as a
    // virtual list keeping its highlight when the reference is refocused. Declining produces no
    // re-render, so reconcile here: otherwise the cursor drifts from the rendered highlight and
    // this key moves from the wrong position.
    if (
      activeIndex != null &&
      activeIndex !== indexRef.current &&
      !isIndexOutOfListBounds(listRef.current, activeIndex)
    ) {
      indexRef.current = activeIndex;
    }

    const currentIndex = indexRef.current;
    const minIndex = getMinListIndex(listRef, disabledIndices);
    const maxIndex = getMaxListIndex(listRef, disabledIndices);

    if (!typeableComboboxReference) {
      if (event.key === 'Home') {
        stopEvent(event);
        indexRef.current = minIndex;
        onNavigate(event);
      }

      if (event.key === 'End') {
        stopEvent(event);
        indexRef.current = maxIndex;
        onNavigate(event);
      }
    }

    // Grid navigation is injected by grid-capable consumers so non-grid
    // consumers (menu, select) tree-shake the grid helpers out.
    if (navigateGrid != null) {
      const index = navigateGrid(
        event,
        indexRef.current,
        listRef,
        orientation,
        loopFocus,
        rtl,
        disabledIndices,
        minIndex,
        maxIndex,
      );

      // The grid navigator returns the unchanged index for keys it does not handle, and
      // reporting that as a navigation would re-emit the current highlight on every keydown.
      if (index != null && index !== indexRef.current) {
        indexRef.current = index;
        onNavigate(event);
      }

      if (orientation === 'both') {
        return;
      }
    }

    if (isMainOrientationKey(event.key, orientation)) {
      stopEvent(event);

      // Reset the index if no item is focused. Focus can also rest on a container inside the
      // popup, such as a list that holds the `menu` role. Keys bubbling from a portaled nested
      // popup are not in this popup's DOM, so they navigate from the current index.
      const focusedElement = activeElement(event.currentTarget.ownerDocument);
      if (
        open &&
        !virtual &&
        contains(event.currentTarget, focusedElement) &&
        // Focus normally follows the highlighted item, even near the end of a long list.
        !contains(listRef.current[currentIndex], focusedElement) &&
        !listRef.current.some((item) => contains(item, focusedElement))
      ) {
        indexRef.current = isMainOrientationToEndKey(event.key, orientation, rtl)
          ? minIndex
          : maxIndex;
        onNavigate(event);
        // The boundary item may already be highlighted, so `activeIndex` won't change and the
        // effect that moves focus to the highlighted item won't run.
        if (activeIndex === indexRef.current) {
          focusItem();
        }
        return;
      }

      const { index, wrapped } = getNextListIndex(listRef.current, currentIndex, {
        decrement: !isMainOrientationToEndKey(event.key, orientation, rtl),
        loopFocus,
        allowEscape,
        disabledIndices,
        minIndex,
        maxIndex,
      });
      if (wrapped) {
        // Give time for virtualizers to update the listRef.
        forceSyncFocusRef.current = false;
      }
      indexRef.current = index;

      onNavigate(event);
    }
  });

  const handleOpenTrigger = useStableCallback<OpenTriggerHandler>((event, isArrow) => {
    if (!isArrow && event.type !== 'focus') {
      commonOnKeyDown(event as React.KeyboardEvent);
      return;
    }
    if (!isArrow) {
      indexRef.current = -1;
    } else if (nested) {
      indexRef.current = getMinListIndex(listRef, disabledIndicesRef.current);
    } else {
      if (selectedIndexRef.current != null) {
        indexRef.current = selectedIndexRef.current;
      }
      commonOnKeyDown(event as React.KeyboardEvent);
    }
    onNavigate(event);
    if (isArrow && nested && virtual) {
      getPopupFocusElement(store)?.focus();
    }
  });

  // A child's layout effect can focus the trigger before this hook's layout effect runs.
  opening.onTrigger = handleOpenTrigger;
  useIsoLayoutEffect(() => {
    opening.onTrigger = handleOpenTrigger;
    return () => {
      opening.onTrigger = undefined;
    };
  }, [opening, handleOpenTrigger]);

  const item = React.useMemo(() => {
    const itemProps: ElementProps['item'] = {
      onFocus(event) {
        forceSyncFocusRef.current = true;
        syncCurrentTarget(event);
      },
      onMouseMove(event) {
        if (isStationaryWebKitPointer(event)) {
          return;
        }
        forceSyncFocusRef.current = true;
        forceScrollIntoViewRef.current = false;
        if (focusItemOnHover) {
          syncCurrentTarget(event);
        }
      },
      onPointerLeave(event) {
        if (!latestOpenRef.current || !opening.pointer || event.pointerType === 'touch') {
          return;
        }

        forceSyncFocusRef.current = true;

        if (!resetOnPointerLeaveRef.current) {
          return;
        }

        const relatedTarget = isElement(event.relatedTarget) ? event.relatedTarget : null;
        if (!focusItemOnHover || listRef.current.some((item) => contains(item, relatedTarget))) {
          return;
        }

        cancelQueuedFocusRef.current?.();
        cancelQueuedFocusRef.current = null;

        indexRef.current = -1;
        onNavigate(event);

        if (!virtual) {
          const floatingFocusEl = getPopupFocusElement(store);
          const activeEl = activeElement(ownerDocument(floatingFocusEl));
          if (floatingFocusEl && contains(floatingFocusEl, activeEl)) {
            floatingFocusEl.focus({ preventScroll: true });
          }
        }
      },
    };

    return itemProps;
  }, [
    syncCurrentTarget,
    store,
    latestOpenRef,
    opening,
    focusItemOnHover,
    listRef,
    onNavigate,
    resetOnPointerLeaveRef,
    virtual,
  ]);

  const ariaActiveDescendantProp = React.useMemo(
    () =>
      virtual &&
      open &&
      activeIndex != null && {
        'aria-activedescendant': `${id}-${activeIndex}`,
      },
    [virtual, open, id, activeIndex],
  );

  const floating: ElementProps['floating'] = React.useMemo(() => {
    return {
      ...(!typeableComboboxReference ? ariaActiveDescendantProp : {}),
      onKeyDown(event: React.KeyboardEvent) {
        // Close on Shift+Tab, and on Tab when `closeOnTab` is set.
        if (event.key === 'Tab' && (event.shiftKey || closeOnTab) && open && !virtual) {
          // If the event originated from within a nested element (e.g., a Dialog opened from
          // within the menu), don't close the menu. The nested element has its own focus
          // management and should handle the Tab key.
          const target = getTarget(event.nativeEvent) as Element | null;
          if (target && !contains(getPopupFocusElement(store), target)) {
            return;
          }

          stopEvent(event);
          const details = createChangeEventDetails(REASONS.focusOut, event.nativeEvent);
          store.setOpen(false, details);

          const returnElement = nestedReturnFocusRef?.current ?? store.select('anchorElement');
          if (!details.isCanceled && isHTMLElement(returnElement)) {
            returnElement.focus();
          }

          return;
        }

        commonOnKeyDown(event);
      },
      onPointerMove(event) {
        if (isStationaryWebKitPointer(event)) {
          return;
        }
        opening.pointer = true;
      },
    };
  }, [
    ariaActiveDescendantProp,
    commonOnKeyDown,
    typeableComboboxReference,
    store,
    open,
    virtual,
    nestedReturnFocusRef,
    closeOnTab,
    opening,
  ]);

  const reference: ElementProps['reference'] = React.useMemo(
    () => (ariaActiveDescendantProp ? { ...ariaActiveDescendantProp, ...trigger } : trigger),
    [ariaActiveDescendantProp, trigger],
  );

  return React.useMemo(
    () => (enabled ? { reference, floating, item, trigger } : {}),
    [enabled, reference, floating, trigger, item],
  );
}

function getPopupFocusElement(store: PopupInteractionStore) {
  return getFloatingFocusElement(store.select('positionerElement'));
}
