'use client';
import * as React from 'react';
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
import { isElementVisible, isMarkedDisabled } from '../listIndex';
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
  const activeItemRef = React.useRef<HTMLElement | null | undefined>(undefined);
  const highlightedElementRef = React.useRef<HTMLElement | null>(null);

  function setTabStop(index: number) {
    highlightedElementRef.current = elementsRef.current[index] ?? null;
    setHighlightedIndex(index);
  }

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
    setTabStop(index);
  });

  // Resolve once the list has settled. A replacement becomes the new tab stop. Re-enabling
  // the previous item alone shouldn't move it back.
  const resolveTabStop = useStableCallback(() => {
    const elements = elementsRef.current;
    if (elements.length === 0) {
      return;
    }

    const activeIndex = elements.findIndex((item) => item?.hasAttribute(ACTIVE_COMPOSITE_ITEM));
    const activeItem = elements[activeIndex] ?? null;
    const enabledActiveItem = activeItem && !isElementDisabled(activeItem) ? activeItem : null;
    const previousActiveItem = activeItemRef.current;
    const isInitial = previousActiveItem === undefined;
    activeItemRef.current = enabledActiveItem;

    const root = rootRef.current;
    const focusedIndex = getElementIndex(elements, root && activeElement(root));
    let nextIndex = focusedIndex;
    if (focusedIndex === -1 || isListIndexDisabled(elements, focusedIndex, isDisabled, true)) {
      // When the entire group is hidden, use the items' disabled states for re-entry.
      // We don't track CSS visibility changes while the group is hidden.
      const isHidden = !elements.some((item) => isElementVisible(item));
      const isAvailable = (index: number) =>
        elements[index] != null && !isListIndexDisabled(elements, index, isDisabled, isHidden);

      const currentIndex = getElementIndex(elements, highlightedElementRef.current);
      nextIndex = currentIndex === -1 ? highlightedIndex : currentIndex;

      // Follow the active item only when it changes, so arrowing to another tab is remembered.
      // A disabled tab can receive focus, but selecting one later shouldn't move the tab stop to it.
      if (isInitial ? activeItem : enabledActiveItem && enabledActiveItem !== previousActiveItem) {
        nextIndex = activeIndex;
      }

      if (!isAvailable(nextIndex)) {
        const availableIndex =
          enabledActiveItem && isAvailable(activeIndex)
            ? activeIndex
            : elements.findIndex((_, index) => isAvailable(index));
        if (availableIndex !== -1) {
          nextIndex = availableIndex;
        } else if (!elements[nextIndex]) {
          nextIndex = 0;
        }
      }
    }

    // The default tab stop belongs to the first position, so reordering can give it to another item.
    if (!isInitial || activeItem || nextIndex !== highlightedIndex) {
      setTabStop(nextIndex);
    }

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
  const onKeyDown = useStableCallback((event: React.KeyboardEvent, trigger?: Element | null) => {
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

    // A disabled item can keep focus, or its menu open, after the tab stop moves on.
    const itemIndex = getElementIndex(elementsRef.current, trigger ?? target);
    const currentIndex = itemIndex === -1 ? highlightedIndex : itemIndex;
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
      const focusedIndex = getElementIndex(elementsRef.current, target);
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

function getElementIndex(elements: Array<HTMLElement | null>, element: EventTarget | null) {
  // The list can have empty slots, which are not a match for a missing element.
  return element ? elements.indexOf(element as HTMLElement) : -1;
}

function isModifierKeySet(event: React.KeyboardEvent, ignoredModifierKeys: ModifierKey[]) {
  return MODIFIER_KEYS.some(
    (key) => !ignoredModifierKeys.includes(key) && event.getModifierState(key),
  );
}
