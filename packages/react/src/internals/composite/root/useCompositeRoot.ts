'use client';
import * as React from 'react';
import { getComputedStyle } from '@floating-ui/utils/dom';
import { isElementDisabled } from '@base-ui/utils/isElementDisabled';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { activeElement, contains, getTarget } from '@base-ui/utils/shadowDom';
import { ownerDocument } from '@base-ui/utils/owner';
import type { TextDirection } from '../../direction-context/DirectionContext';
import {
  COMPOSITE_KEYS,
  ARROW_DOWN,
  ARROW_LEFT,
  ARROW_RIGHT,
  ARROW_UP,
  END,
  HOME,
  MODIFIER_KEYS,
  findNonDisabledListIndex,
  getMaxListIndex,
  getMinListIndex,
  isListIndexDisabled,
  isIndexOutOfListBounds,
  isNativeInput,
  scrollIntoViewIfNeeded,
} from '../composite';
import type { ModifierKey } from '../composite';
import { isHiddenByStyles } from '../listIndex';
import { ACTIVE_COMPOSITE_ITEM, COMPOSITE_ROOT_ATTRIBUTE } from '../constants';
import type { CompositeMetadata } from '../list/CompositeList';
import type { HTMLProps } from '../../types';
import type { CompositeGridNavigator } from './gridNavigation';

export interface UseCompositeRootParameters {
  orientation?: 'horizontal' | 'vertical' | 'both' | undefined;
  grid?: CompositeGridNavigator | undefined;
  loopFocus?: boolean | undefined;
  onLoop?:
    | ((
        event: React.KeyboardEvent,
        prevIndex: number,
        nextIndex: number,
        elementsRef: React.RefObject<Array<HTMLElement | null>>,
      ) => number)
    | undefined;
  highlightedIndex?: number | undefined;
  onHighlightedIndexChange?: ((index: number) => void) | undefined;
  direction: TextDirection;
  rootRef?: React.Ref<Element> | undefined;
  /**
   * When `true`, pressing the Home key moves focus to the first item,
   * and pressing the End key moves focus to the last item.
   * @default false
   */
  enableHomeAndEndKeys?: boolean | undefined;
  /**
   * When `true`, keypress events on Composite's navigation keys
   * be stopped with event.stopPropagation().
   * @default false
   */
  stopEventPropagation?: boolean | undefined;
  /**
   * Array of item indices to be considered disabled.
   * Used for composite items that are focusable when disabled.
   */
  disabledIndices?: number[] | undefined;
  /**
   * Array of [modifier key values](https://developer.mozilla.org/en-US/docs/Web/API/UI_Events/Keyboard_event_key_values#modifier_keys) that should allow normal keyboard actions
   * when pressed. By default, all modifier keys prevent normal actions.
   * @default []
   */
  modifierKeys?: ModifierKey[] | undefined;
}

export function useCompositeRoot(params: UseCompositeRootParameters) {
  const {
    loopFocus = true,
    orientation = 'both',
    grid,
    onLoop,
    direction,
    highlightedIndex: externalHighlightedIndex,
    onHighlightedIndexChange: externalSetHighlightedIndex,
    rootRef: externalRef,
    enableHomeAndEndKeys,
    stopEventPropagation,
    disabledIndices,
    modifierKeys = EMPTY_ARRAY,
  } = params;

  const [internalHighlightedIndex, internalSetHighlightedIndex] = React.useState(0);

  const rootRef = React.useRef<HTMLElement | null>(null);
  const mergedRef = useMergedRefs(rootRef, externalRef);

  const elementsRef = React.useRef<Array<HTMLElement | null>>([]);
  const hasSetDefaultIndexRef = React.useRef(false);
  const highlightedElementRef = React.useRef<HTMLElement | null>(null);
  // The item that should hold the tab stop but can't take focus.
  const displacedElementRef = React.useRef<HTMLElement | null>(null);
  // Whether no item could take focus, so the first one that can takes the tab stop.
  const isTabStopLostRef = React.useRef(false);

  const highlightedIndex = externalHighlightedIndex ?? internalHighlightedIndex;
  const onHighlightedIndexChange = useStableCallback((index, shouldScrollIntoView?: boolean) => {
    highlightedElementRef.current = elementsRef.current[index] ?? null;
    (externalSetHighlightedIndex ?? internalSetHighlightedIndex)(index);
    if (shouldScrollIntoView) {
      const newActiveItem = elementsRef.current[index];
      scrollIntoViewIfNeeded(rootRef.current, newActiveItem, direction, orientation);
    }
  });

  // Moves the tab stop to the item that should hold it: the focused item, otherwise the active
  // item, otherwise the one that last gave it up, otherwise the highlighted one.
  const syncTabStop = useStableCallback(() => {
    const elements = elementsRef.current;

    // An item removed in this commit stays listed until the list flushes. When it held the tab
    // stop, the flush decides where the tab stop goes. The list is empty until the flush when a
    // suspended composite is shown again.
    if (elements.length === 0 || elements[highlightedIndex]?.isConnected === false) {
      return null;
    }

    const focusedElement = activeElement(ownerDocument(rootRef.current));
    const focusedIndex = getElementIndex(elements, focusedElement);
    // Browsers blur a natively disabled or hidden element only after this commit. `aria-disabled`
    // items keep focus, and the tab stop unless `disabledIndices` lists them.
    const isFocused =
      focusedIndex !== -1 &&
      !isListIndexDisabled(elements, focusedIndex, disabledIndices ?? EMPTY_ARRAY);
    const activeIndex = isFocused
      ? focusedIndex
      : elements.findIndex((element) => element?.hasAttribute(ACTIVE_COMPOSITE_ITEM));

    let nextIndex = activeIndex;
    if (nextIndex === -1) {
      nextIndex = getElementIndex(elements, displacedElementRef.current);
    }
    if (nextIndex === -1) {
      nextIndex = highlightedIndex;
    }

    // A disabled item should not hold the single roving tab stop: a natively disabled
    // element is removed from the tab order, and an aria-disabled one should not be the
    // entry point. Move the tab stop to an enabled item. If every item is disabled, keep
    // it where it is.
    let displacedElement: HTMLElement | null = null;
    let isTabStopLost = false;
    if (!isFocused && isListIndexDisabled(elements, nextIndex, disabledIndices)) {
      displacedElement = elements[nextIndex];
      let fallbackIndex = getElementIndex(elements, highlightedElementRef.current);
      if (fallbackIndex === -1 || isListIndexDisabled(elements, fallbackIndex, disabledIndices)) {
        fallbackIndex = getFallbackIndex(elements, disabledIndices, -1);
      }
      isTabStopLost = fallbackIndex === -1;
      if (!isTabStopLost) {
        nextIndex = fallbackIndex;
      } else if (isListIndexDisabled(elements, nextIndex, disabledIndices, isVisibleItself)) {
        // No item can take focus, for example while an ancestor hides the composite, so choose the
        // tab stop it needs once shown.
        nextIndex = getFallbackIndex(elements, disabledIndices, nextIndex, isVisibleItself);
      }
    }

    if (activeIndex !== -1 || nextIndex !== highlightedIndex) {
      onHighlightedIndexChange(nextIndex);
    }
    displacedElementRef.current = displacedElement;
    isTabStopLostRef.current = isTabStopLost;

    return elements[activeIndex] ?? null;
  });

  // Called by each item when it renders. Syncs the tab stop when its holder can no longer take
  // focus, or when an item that should hold it can again.
  const revalidateTabStop = useStableCallback((element: HTMLElement | null, index: number) => {
    const elements = elementsRef.current;
    // The ref is current as soon as the tab stop moves. The index is from the last render, so with it
    // alone, every later item in the same commit could run a full sync.
    const highlightedElement = highlightedElementRef.current ?? elements[highlightedIndex];
    const isHighlighted = element === highlightedElement;

    if (!isHighlighted && element !== displacedElementRef.current && !isTabStopLostRef.current) {
      return;
    }

    // While an ancestor hides the composite, every item can reach this check. Only search
    // the list if a reorder has made the rendered index stale.
    const itemIndex = getElementIndex(elements, element, index);

    // Showing a hidden ancestor doesn't render the items, so an enabled item can take the tab stop
    // while hidden, unless the highlighted item is enabled too and only needs to be shown. Without
    // that exception, every item in a hidden composite would run a full sync on each render.
    if (
      isHighlighted
        ? isListIndexDisabled(elements, itemIndex, disabledIndices)
        : !isListIndexDisabled(elements, itemIndex, disabledIndices, isVisibleItself) &&
          (element === displacedElementRef.current ||
            isListIndexDisabled(
              elements,
              getElementIndex(elements, highlightedElement, highlightedIndex),
              disabledIndices,
              isVisibleItself,
            ) ||
            !isListIndexDisabled(elements, itemIndex, disabledIndices))
    ) {
      syncTabStop();
    }
  });

  const onMapChange = useStableCallback((map: Map<Element, CompositeMetadata<any>>) => {
    if (map.size === 0) {
      return;
    }

    // An item can take focus before it registers, for example with `autoFocus`. Its focus handler
    // reports index -1 then, so the tab stop moves to it here once the list resolves.
    const focusedElement = activeElement(ownerDocument(rootRef.current));

    if (hasSetDefaultIndexRef.current) {
      const elements = elementsRef.current;
      // Items added or removed around the highlighted one shift its index, so the tab stop would
      // otherwise move to a different item and navigation would resume from the wrong position.
      // Always set, as an item can move the tab stop earlier in this commit using an old index.
      const nextIndex = elements.indexOf(highlightedElementRef.current);
      const focusedIndex = getElementIndex(elements, focusedElement);

      if (nextIndex === -1 && focusedIndex !== -1) {
        onHighlightedIndexChange(focusedIndex);
      } else if (nextIndex === -1) {
        // A replacement at the same index can keep the tab stop. Otherwise move it to an
        // eligible item so a missing, hidden, or disabled replacement does not take the
        // composite out of the tab order.
        const replacement = elements[highlightedIndex];
        onHighlightedIndexChange(
          !replacement || isListIndexDisabled(elements, highlightedIndex, disabledIndices)
            ? getFallbackIndex(elements, disabledIndices)
            : highlightedIndex,
        );
      } else {
        onHighlightedIndexChange(nextIndex);
        // The item can't check itself while the list is empty. `disabledIndices` can be outdated
        // here, and has its own effect below.
        if (!disabledIndices && isListIndexDisabled(elements, nextIndex)) {
          syncTabStop();
        }
      }
      return;
    }

    hasSetDefaultIndexRef.current = true;

    scrollIntoViewIfNeeded(rootRef.current, syncTabStop(), direction, orientation);
  });

  useIsoLayoutEffect(() => {
    // `disabledIndices` resolves a render after the items change (Toolbar derives it from item
    // metadata through a state update), so the checks the items made can be outdated.
    if (disabledIndices) {
      syncTabStop();
    }
  }, [disabledIndices, syncTabStop]);

  // Stable so that `relayKeyboardEvent` does not invalidate identity-sensitive
  // consumers (the `CompositeRootContext` value and trigger data forwarding).
  const onKeyDown = useStableCallback((event: React.KeyboardEvent) => {
    const isHomeOrEnd = event.key === HOME || event.key === END;
    if (!COMPOSITE_KEYS.has(event.key) || (!enableHomeAndEndKeys && isHomeOrEnd)) {
      return;
    }

    if (!rootRef.current || isModifierKeySet(event, modifierKeys)) {
      return;
    }

    const isRtl = direction === 'rtl';

    const horizontalForwardKey = isRtl ? ARROW_LEFT : ARROW_RIGHT;
    const horizontalBackwardKey = isRtl ? ARROW_RIGHT : ARROW_LEFT;
    const forwardKey = orientation === 'vertical' ? ARROW_DOWN : horizontalForwardKey;
    const backwardKey = orientation === 'vertical' ? ARROW_UP : horizontalBackwardKey;

    const target = getTarget(event.nativeEvent);
    if (target != null && isNativeInput(target) && !isElementDisabled(target)) {
      const selectionStart = target.selectionStart;
      const selectionEnd = target.selectionEnd;
      const textContent = target.value;
      // return to native textbox behavior when
      // 1 - Shift is held to make a text selection, or if there already is a text selection
      if (selectionStart == null || event.shiftKey || selectionStart !== selectionEnd) {
        return;
      }
      // 2 - arrow-ing forward and not in the last position of the text
      if (event.key !== backwardKey && selectionStart < textContent.length) {
        return;
      }
      // 3 -arrow-ing backward and not in the first position of the text
      if (event.key !== forwardKey && selectionStart > 0) {
        return;
      }
    }

    let nextIndex = highlightedIndex;
    const minIndex = getMinListIndex(elementsRef, disabledIndices);
    const maxIndex = getMaxListIndex(elementsRef, disabledIndices);

    if (grid) {
      nextIndex = grid({
        disabledIndices,
        elementsRef,
        event,
        highlightedIndex,
        loopFocus,
        maxIndex,
        minIndex,
        onLoop:
          onLoop &&
          ((loopEvent, prevIndex, loopIndex) =>
            onLoop(loopEvent, prevIndex, loopIndex, elementsRef)),
        orientation,
        rtl: isRtl,
      });
    }

    const isForwardKey =
      event.key === forwardKey || (orientation === 'both' && event.key === ARROW_DOWN);
    const isBackwardKey =
      event.key === backwardKey || (orientation === 'both' && event.key === ARROW_UP);

    if (isHomeOrEnd) {
      nextIndex = event.key === HOME ? minIndex : maxIndex;
    }

    if (nextIndex === highlightedIndex && (isForwardKey || isBackwardKey)) {
      if (loopFocus && nextIndex === (isForwardKey ? maxIndex : minIndex)) {
        nextIndex = isForwardKey ? minIndex : maxIndex;
        if (onLoop) {
          nextIndex = onLoop(event, highlightedIndex, nextIndex, elementsRef);
        }
      } else {
        nextIndex = findNonDisabledListIndex(elementsRef.current, {
          startingIndex: nextIndex,
          decrement: isBackwardKey,
          disabledIndices,
        });
      }
    }

    if (nextIndex !== highlightedIndex && !isIndexOutOfListBounds(elementsRef.current, nextIndex)) {
      if (stopEventPropagation) {
        event.stopPropagation();
      }

      if (grid || isHomeOrEnd || isForwardKey || isBackwardKey) {
        event.preventDefault();
      }
      onHighlightedIndexChange(nextIndex, true);

      // Wait for FocusManager `returnFocus` to execute.
      queueMicrotask(() => {
        elementsRef.current[nextIndex]?.focus();
      });
    }
  });

  // Portaled children such as popups still bubble React events up to the root, but they aren't
  // part of the composite. Like other React handlers, this reads React's `event.target` (#4516).
  function isFromOutsideRoot(event: React.SyntheticEvent) {
    return !contains(rootRef.current, event.target as Element);
  }

  const props: HTMLProps & Record<typeof COMPOSITE_ROOT_ATTRIBUTE, string> = {
    [COMPOSITE_ROOT_ATTRIBUTE]: '',
    ref: mergedRef,
    onFocus(event) {
      if (isFromOutsideRoot(event)) {
        return;
      }
      const target = getTarget(event.nativeEvent);
      // A focused item reports its own index, but until it re-renders with the index its list
      // delivered, that index is -1, for example when the item is focused in a mount effect. The
      // tab stop would then be on no item, so the item is resolved from the list instead.
      const focusedIndex = elementsRef.current.indexOf(target as HTMLElement | null);
      if (focusedIndex !== -1) {
        onHighlightedIndexChange(focusedIndex);
        displacedElementRef.current = null;
      }

      if (target == null || !isNativeInput(target)) {
        return;
      }
      target.setSelectionRange(0, target.value.length);
    },
    onKeyDown(event) {
      if (isFromOutsideRoot(event)) {
        return;
      }
      onKeyDown(event);
    },
  };

  return {
    props,
    highlightedIndex,
    onHighlightedIndexChange,
    elementsRef,
    onMapChange,
    relayKeyboardEvent: onKeyDown,
    syncTabStop,
    revalidateTabStop,
  };
}

function getElementIndex(elements: Array<HTMLElement | null>, element: Element | null, index = -1) {
  // The list can have empty slots, which are not a match for a missing element.
  if (!element) {
    return -1;
  }
  return elements[index] === element ? index : elements.indexOf(element as HTMLElement);
}

// Whether the element is visible apart from what its ancestors hide.
function isVisibleItself(element: HTMLElement) {
  const styles = getComputedStyle(element);
  const parent = element.parentElement;
  // `visibility` is inherited, so it's the element's own only when its parent is visible.
  return (
    styles.display !== 'none' &&
    (!isHiddenByStyles(styles) || (parent != null && isHiddenByStyles(getComputedStyle(parent))))
  );
}

// Resolves the item that should hold the tab stop: the active item when it can take focus,
// otherwise the first item that can. Falls back to index 0 by default so an all-disabled composite
// keeps the index in range and regains a tab stop as soon as one of its items becomes focusable.
function getFallbackIndex(
  elements: Array<HTMLElement | null>,
  disabledIndices?: number[],
  defaultIndex = 0,
  isVisible?: typeof isVisibleItself,
) {
  let fallbackIndex = -1;

  for (let index = 0; index < elements.length; index += 1) {
    const element = elements[index];

    if (!element || isListIndexDisabled(elements, index, disabledIndices, isVisible)) {
      continue;
    }

    if (element.hasAttribute(ACTIVE_COMPOSITE_ITEM)) {
      return index;
    }

    if (fallbackIndex === -1) {
      fallbackIndex = index;
    }
  }

  return fallbackIndex === -1 ? defaultIndex : fallbackIndex;
}

function isModifierKeySet(event: React.KeyboardEvent, ignoredModifierKeys: ModifierKey[]) {
  return MODIFIER_KEYS.some(
    (key) => !ignoredModifierKeys.includes(key) && event.getModifierState(key),
  );
}
