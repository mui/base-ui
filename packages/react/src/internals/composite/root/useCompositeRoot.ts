'use client';
import * as React from 'react';
import {
  getComputedStyle,
  getParentNode,
  isElement,
  isLastTraversableNode,
} from '@floating-ui/utils/dom';
import { isElementDisabled } from '@base-ui/utils/isElementDisabled';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { activeElement, closest, contains, getTarget } from '@base-ui/utils/shadowDom';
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
import { isElementVisible, isHiddenByStyles, isMarkedDisabled } from '../listIndex';
import type { DisabledIndices } from '../listIndex';
import { ACTIVE_COMPOSITE_ITEM, COMPOSITE_ROOT_ATTRIBUTE } from '../constants';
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
   * The item indices to be considered disabled, or a function that returns whether one is.
   * Used for composite items that are focusable when disabled.
   */
  disabledIndices?: DisabledIndices | undefined;
  /**
   * Array of [modifier key values](https://developer.mozilla.org/en-US/docs/Web/API/UI_Events/Keyboard_event_key_values#modifier_keys) that should allow normal keyboard actions
   * when pressed. By default, all modifier keys prevent normal actions.
   * @default []
   */
  modifierKeys?: ModifierKey[] | undefined;
}

interface TabStop {
  /** The item that should hold the tab stop, even while it is unavailable. */
  element: HTMLElement | null;
  index: number;
  /** The last active item that the tab stop followed, or `undefined` before the first flush. */
  activeItem: HTMLElement | null | undefined;
}

export function useCompositeRoot(params: UseCompositeRootParameters) {
  const {
    loopFocus = true,
    orientation = 'both',
    grid,
    onLoop,
    direction,
    rootRef: externalRef,
    enableHomeAndEndKeys,
    stopEventPropagation,
    disabledIndices,
    modifierKeys = EMPTY_ARRAY,
  } = params;

  const [highlightedIndex, setHighlightedIndex] = React.useState(0);

  const rootRef = React.useRef<HTMLElement | null>(null);
  const mergedRef = useMergedRefs(rootRef, externalRef);

  const elementsRef = React.useRef<Array<HTMLElement | null>>([]);
  const tabStopRef = React.useRef<TabStop>({ element: null, index: 0, activeItem: undefined });

  // Navigation, focus events and tab stop recovery must agree on which items participate.
  // An inert or hidden ancestor outside the composite can hide the entire group until it opens.
  function isDisabled(index: number) {
    const item = elementsRef.current[index];
    if (!item || isMarkedDisabled(item, index, disabledIndices)) {
      return true;
    }
    const unavailable = closest(item, '[inert], [hidden]');
    return unavailable !== rootRef.current && contains(rootRef.current, unavailable);
  }

  const onHighlightedIndexChange = useStableCallback((index: number) => {
    // A label can focus an aria-disabled input even when it is excluded from roving focus.
    if (isListIndexDisabled(elementsRef.current, index, isDisabled, true)) {
      return;
    }
    tabStopRef.current.element = elementsRef.current[index];
    tabStopRef.current.index = index;
    setHighlightedIndex(index);
  });

  // Runs after every list flush, when the items and their order are settled. `tabStopRef` keeps the
  // item that should hold the tab stop, and another one only stands in while it is unavailable.
  const resolveTabStop = useStableCallback(() => {
    const elements = elementsRef.current;
    if (elements.length === 0) {
      return;
    }

    const tabStop = tabStopRef.current;
    const isInitial = tabStop.activeItem === undefined;
    const root = rootRef.current;
    const focusedElement = root ? activeElement(root) : null;
    const focusedIndex = focusedElement ? elements.indexOf(focusedElement as HTMLElement) : -1;
    const activeIndex = elements.findIndex((item) => item?.hasAttribute(ACTIVE_COMPOSITE_ITEM));
    const activeItem = elements[activeIndex] ?? null;
    const followsActiveItem = !activeItem || !isElementDisabled(activeItem);

    function isAvailable(itemIndex: number, whileHidden = false) {
      const item = elements[itemIndex];
      return (
        !!item &&
        !isListIndexDisabled(elements, itemIndex, isDisabled, whileHidden) &&
        (!whileHidden || isVisibleWithinRoot(item, root))
      );
    }

    let index = elements.indexOf(tabStop.element);
    if (focusedIndex !== -1) {
      index = focusedIndex;
    } else if (
      activeItem &&
      activeItem !== tabStop.activeItem &&
      // Disabled tabs can receive focus, but selecting one shouldn't move the tab stop to it.
      (isInitial || followsActiveItem || !disabledIndices)
    ) {
      index = activeIndex;
    } else if (index === -1) {
      // A replacement can inherit a removed item's position only if it can take focus.
      index = !tabStop.element || isAvailable(tabStop.index) ? tabStop.index : activeIndex;
    }

    function findAvailableIndex(whileHidden = false) {
      if (isAvailable(index, whileHidden)) {
        return index;
      }
      if (followsActiveItem && isAvailable(activeIndex, whileHidden)) {
        return activeIndex;
      }
      return elements.findIndex((_, itemIndex) => isAvailable(itemIndex, whileHidden));
    }

    let availableIndex = focusedIndex;
    // Native buttons can stay focused until the browser blurs them. An aria-disabled
    // toolbar input may keep focus indefinitely even when excluded from roving focus.
    if (focusedIndex === -1 || isListIndexDisabled(elements, focusedIndex, isDisabled, true)) {
      availableIndex = findAvailableIndex();
      // No item is available while an ancestor hides the composite, so choose the one it needs
      // once shown.
      if (availableIndex === -1 && !isElementVisible(root)) {
        // A cleared selection no longer has a preferred item to restore when shown.
        if (!activeItem && tabStop.activeItem === tabStop.element && tabStop.element) {
          index = -1;
        }
        availableIndex = findAvailableIndex(true);
      }
    }

    // When the checked radio takes over, re-enabling an unchecked radio shouldn't steal it back.
    if (index === -1 || (availableIndex !== -1 && availableIndex === activeIndex)) {
      index = Math.max(availableIndex, 0);
    }

    setHighlightedIndex(availableIndex === -1 ? index : availableIndex);

    // Before interaction the default stop follows position. Remember the first visible
    // position while we can still distinguish it from items inheriting visibility: hidden.
    const isDefault = isInitial && focusedIndex === -1 && !activeItem;
    if (
      isDefault &&
      availableIndex > 0 &&
      !isListIndexDisabled(elements, index, isDisabled, true)
    ) {
      index = availableIndex;
    }

    tabStopRef.current = {
      element: isDefault ? null : (elements[index] ?? null),
      index,
      activeItem: followsActiveItem ? activeItem : null,
    };

    if (isInitial) {
      scrollIntoViewIfNeeded(
        rootRef.current,
        elements[focusedIndex] ?? activeItem,
        direction,
        orientation,
      );
    }
  });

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

    // A disabled item can retain focus while another holds the tab stop. Keys relayed
    // from a popup have no matching item, so they still start at the trigger.
    const targetIndex = elementsRef.current.indexOf(target as HTMLElement);
    const currentIndex = targetIndex === -1 ? tabStopRef.current.index : targetIndex;
    let nextIndex = currentIndex;
    const minIndex = getMinListIndex(elementsRef, isDisabled);
    const maxIndex = getMaxListIndex(elementsRef, isDisabled);

    if (grid) {
      nextIndex = grid({
        disabledIndices: isDisabled,
        elementsRef,
        event,
        highlightedIndex: currentIndex,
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

    if (nextIndex === currentIndex && (isForwardKey || isBackwardKey)) {
      if (loopFocus && (isForwardKey ? currentIndex >= maxIndex : currentIndex <= minIndex)) {
        nextIndex = isForwardKey ? minIndex : maxIndex;
        if (onLoop) {
          nextIndex = onLoop(event, currentIndex, nextIndex, elementsRef);
        }
      } else {
        nextIndex = findNonDisabledListIndex(elementsRef.current, {
          startingIndex: nextIndex,
          decrement: isBackwardKey,
          disabledIndices: isDisabled,
        });
      }
    }

    if (nextIndex !== currentIndex && !isIndexOutOfListBounds(elementsRef.current, nextIndex)) {
      if (stopEventPropagation) {
        event.stopPropagation();
      }

      if (grid || isHomeOrEnd || isForwardKey || isBackwardKey) {
        event.preventDefault();
      }
      // Let the focus event move the tab stop only if the destination accepts focus.
      scrollIntoViewIfNeeded(
        rootRef.current,
        elementsRef.current[nextIndex],
        direction,
        orientation,
      );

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
    resolveTabStop,
    relayKeyboardEvent: onKeyDown,
  };
}

// checkVisibility cannot distinguish a hidden composite from a hidden item inside it.
function isVisibleWithinRoot(item: HTMLElement, root: HTMLElement | null) {
  const styles = getComputedStyle(item);
  if (
    styles.display === 'contents' ||
    (isHiddenByStyles(styles) && root && !isHiddenByStyles(getComputedStyle(root)))
  ) {
    return false;
  }
  let node: Node = item;
  while (node !== root && isElement(node) && !isLastTraversableNode(node)) {
    const style = node === item ? styles : getComputedStyle(node);
    if (style.display === 'none' || (node !== item && style.contentVisibility === 'hidden')) {
      return false;
    }
    node = getParentNode(node);
  }
  return true;
}

function isModifierKeySet(event: React.KeyboardEvent, ignoredModifierKeys: ModifierKey[]) {
  return MODIFIER_KEYS.some(
    (key) => !ignoredModifierKeys.includes(key) && event.getModifierState(key),
  );
}
