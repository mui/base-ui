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
import { isElementVisible, isHiddenByStyles } from '../listIndex';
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
  // Keep the selected item only if it lost the tab stop because it was unavailable.
  const displacedSelectionRef = React.useRef<HTMLElement | null>(null);
  // If the group is hidden, a visible item can take over. If even the hidden group
  // has no usable item, accept any item that will be focusable when it opens.
  const recoveryRef = React.useRef<'visible' | 'any' | null>(null);

  const highlightedIndex = externalHighlightedIndex ?? internalHighlightedIndex;
  const onHighlightedIndexChange = useStableCallback((index, shouldScrollIntoView?: boolean) => {
    highlightedElementRef.current = elementsRef.current[index] ?? null;
    (externalSetHighlightedIndex ?? internalSetHighlightedIndex)(index);
    if (shouldScrollIntoView) {
      const newActiveItem = elementsRef.current[index];
      scrollIntoViewIfNeeded(rootRef.current, newActiveItem, direction, orientation);
    }
  });

  // A closed popup can hide the whole composite. In that case (and in browsers
  // without checkVisibility) check for hidden wrappers up to the root.
  function isVisibleInRoot(element: HTMLElement, ignoreRootVisibility = false) {
    const root = rootRef.current;
    const styles = getComputedStyle(element);
    if (
      styles.display === 'contents' ||
      (isHiddenByStyles(styles) &&
        !(ignoreRootVisibility && root && isHiddenByStyles(getComputedStyle(root))))
    ) {
      return false;
    }
    if (typeof element.checkVisibility === 'function') {
      if (element.checkVisibility()) {
        return true;
      }
      // A boxless root fails checkVisibility even when its children are visible.
      // Only ignore that failure after checking every item for actual visibility.
      if (
        !root ||
        root.checkVisibility() ||
        (!ignoreRootVisibility && getComputedStyle(root).display === 'contents')
      ) {
        return false;
      }
    }
    let node: Node = element;
    while (isElement(node) && node !== root && !isLastTraversableNode(node)) {
      if (getComputedStyle(node).display === 'none') {
        return false;
      }
      node = getParentNode(node);
    }
    return true;
  }

  function isVisibleWhenShown(item: HTMLElement) {
    return isVisibleInRoot(item, true);
  }

  function isUnavailable(index: number, visible = isVisibleInRoot) {
    return isListIndexDisabled(elementsRef.current, index, disabledIndices, visible);
  }

  // Prefer the requested item, falling back to the first eligible one.
  function findAvailable(index: number, visible = isVisibleInRoot) {
    const elements = elementsRef.current;
    if (elements[index] && !isUnavailable(index, visible)) {
      return index;
    }
    return elements.findIndex((item, i) => item && i !== index && !isUnavailable(i, visible));
  }

  function getFocusedIndex() {
    const elements = elementsRef.current;
    const focused = activeElement(ownerDocument(rootRef.current));
    // Empty list slots don't count as focus. A browser can still report focus on
    // an item that just became hidden or natively disabled.
    const index = focused ? elements.indexOf(focused as HTMLElement) : -1;
    return index === -1 || isListIndexDisabled(elements, index, disabledIndices ?? EMPTY_ARRAY)
      ? -1
      : index;
  }

  const syncTabStop = useStableCallback((itemIndex?: number) => {
    const elements = elementsRef.current;
    if (!elements.length || elements[highlightedIndex]?.isConnected === false) {
      return null;
    }

    // Item renders should leave a usable tab stop alone. A selection change or
    // registration calls this without an index to explicitly sync the tab stop.
    if (itemIndex != null) {
      const item = elements[itemIndex];
      const recovery = recoveryRef.current;
      const restore = item === displacedSelectionRef.current;
      if (!item || disabledIndices?.length === elements.length) {
        return null;
      }
      if (item === (highlightedElementRef.current ?? elements[highlightedIndex])) {
        if (!isUnavailable(itemIndex)) {
          recoveryRef.current = null;
          return null;
        }
        // While the group stays hidden, let each item report when it becomes visible.
        if (recovery === 'visible' && !isUnavailable(itemIndex, isVisibleWhenShown)) {
          return null;
        }
        // Toolbar publishes its new disabled indices after the item effects.
        if (
          disabledIndices?.some(
            (i) => !isElementDisabled(elements[i]) || elements[i]?.hasAttribute('data-focusable'),
          )
        ) {
          return null;
        }
      } else if (
        (!recovery && !restore) ||
        isUnavailable(itemIndex, recovery === 'any' ? isVisibleWhenShown : isVisibleInRoot) ||
        (!restore && !isUnavailable(highlightedIndex))
      ) {
        return null;
      }
    }

    const focusedIndex = getFocusedIndex();
    const activeIndex =
      focusedIndex !== -1
        ? focusedIndex
        : elements.findIndex((element) => element?.hasAttribute(ACTIVE_COMPOSITE_ITEM));
    const active = elements[activeIndex] ?? null;
    const preferred = active ? activeIndex : highlightedIndex;
    let index = focusedIndex !== -1 ? focusedIndex : findAvailable(preferred);

    if (index !== -1) {
      recoveryRef.current = null;
      displacedSelectionRef.current = index === preferred ? null : active;
    } else {
      // Hiding the whole group preserves manual navigation. An individually hidden
      // selection still needs to reclaim the tab stop when it reappears.
      if (active && isUnavailable(activeIndex, isVisibleWhenShown)) {
        displacedSelectionRef.current = active;
      }
      if (!isElementVisible(rootRef.current)) {
        index = findAvailable(itemIndex ?? preferred, isVisibleWhenShown);
      }
      recoveryRef.current = index === -1 ? 'any' : 'visible';
      if (index === -1) {
        index = elements[preferred] ? preferred : 0;
      }
    }

    if (active || index !== highlightedIndex) {
      onHighlightedIndexChange(index);
    }
    return active;
  });

  const onMapChange = useStableCallback((map: Map<Element, CompositeMetadata<any>>) => {
    if (map.size === 0) {
      return;
    }

    if (!hasSetDefaultIndexRef.current) {
      hasSetDefaultIndexRef.current = true;
      scrollIntoViewIfNeeded(rootRef.current, syncTabStop(), direction, orientation);
      return;
    }

    // A newly mounted item can take focus before it registers (e.g. autoFocus).
    const focusedIndex = getFocusedIndex();
    if (focusedIndex !== -1) {
      onHighlightedIndexChange(focusedIndex);
      return;
    }

    // Keep the highlighted element across reorders. A replacement at the same
    // index must be eligible before it can inherit the tab stop.
    const nextIndex = elementsRef.current.indexOf(highlightedElementRef.current);
    if (nextIndex !== -1) {
      onHighlightedIndexChange(nextIndex);
      // Toolbar publishes disabled indices after the map changes.
      if (!disabledIndices) {
        syncTabStop(nextIndex);
      }
    } else if (elementsRef.current[highlightedIndex] && !isUnavailable(highlightedIndex)) {
      onHighlightedIndexChange(highlightedIndex);
    } else {
      highlightedElementRef.current = null;
      syncTabStop();
    }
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
  };
}

function isModifierKeySet(event: React.KeyboardEvent, ignoredModifierKeys: ModifierKey[]) {
  return MODIFIER_KEYS.some(
    (key) => !ignoredModifierKeys.includes(key) && event.getModifierState(key),
  );
}
