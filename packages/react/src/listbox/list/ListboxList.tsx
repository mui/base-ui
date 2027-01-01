'use client';
import * as React from 'react';
import { useContextCallback } from '@base-ui/utils/store';
import { useForcedRerendering } from '@base-ui/utils/useForcedRerendering';
import { platform } from '@base-ui/utils/platform';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import type { BaseUIComponentProps, BaseUIEvent, HTMLProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { makeEventPreventable } from '../../merge-props';
import { useDirection } from '../../internals/direction-context';
import { CompositeList } from '../../internals/composite/list/CompositeList';
import { useTypeahead } from '../../utils/popups/interactions/useTypeahead';
import { ListboxItemsContext } from '../root/ListboxItemsContext';
import { useListboxRootContext } from '../root/ListboxRootContext';
import { isEventFromCurrentTarget } from '../../utils/popups/element';
import { resolveItemKeyPress, resolveListKeyCommand } from '../utils/listKeyCommand';
import type { RenderedItem } from '../utils/renderedItems';
import { ListboxVirtualizerHost } from './ListboxVirtualizerHost';

const KEYS_THAT_KEEP_TYPING = new Set(['Shift', 'CapsLock', 'AltGraph', 'Dead']);

/**
 * A container for the listbox items.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Listbox](https://base-ui.com/react/components/listbox)
 */
export const ListboxList = React.forwardRef(function ListboxList(
  componentProps: ListboxList.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { children, ...elementProps } = componentProps;

  const store = useListboxRootContext();

  const id = store.useField('id');
  const labelId = store.useField('labelId');
  const orientation = store.useField('orientation');
  const disabled = store.useField('disabled');
  const multiple = store.useField('multiple');
  const items = React.useContext(ListboxItemsContext);
  // With `items`, the list knows every item, including those that aren't rendered.
  const itemCount = items?.size;
  const activeItemRendered = store.useField('activeItemRendered');
  const direction = useDirection();
  const { elementsRef } = store.context;
  const matchedItemRef = React.useRef<HTMLElement | null>(null);
  // A match that wasn't rendered. The list holds focus for it, and it takes focus once it renders.
  const unrenderedMatchRef = React.useRef<{ value: any } | null>(null);

  // Typeahead, like Select and Menu: keys typed in quick succession build one search, which resets
  // after a pause, and typing the same letter again cycles through the items that start with it.
  const {
    onKeyDown: handleTypeahead,
    isSearchSpace,
    endSession,
  } = useTypeahead({
    getLabel: (index) => store.getLabelAt(index),
    getCount: () => store.getCount(),
    elementsRef,
    getActiveIndex: () => store.getActiveIndex(),
    onMatch(index, event) {
      event.preventDefault();
      matchedItemRef.current = elementsRef.current[index];
      unrenderedMatchRef.current = matchedItemRef.current
        ? null
        : { value: store.getValueAt(index) };
      const details = store.navigateToItem(index, event.nativeEvent);
      matchedItemRef.current = null;
      if (!details?.isPropagationAllowed) {
        event.stopPropagation();
      }
    },
  });

  useIsoLayoutEffect(() => {
    if (disabled) {
      endSession();
    }
  }, [disabled, endSession]);

  const setListElement = store.useStateSetter('listElement');

  // In a virtualized list, the item that holds the tab stop may not be rendered, so the list takes
  // its place in the tab order until it renders. It's set even when disabled, since browsers can
  // make a scrollable list a tab stop.
  const tabIndex = !disabled && itemCount != null && itemCount > 0 && !activeItemRendered ? 0 : -1;

  const state: ListboxListState = {
    disabled,
    orientation,
  };

  function isTypeaheadKey(event: React.KeyboardEvent) {
    return (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      (event.key !== ' ' || (!event.shiftKey && isSearchSpace(event)))
    );
  }

  /**
   * Whether focus moves between the list and a match that wasn't rendered: to the list that holds
   * focus for it, or to the match once it renders.
   */
  function isFocusOnUnrenderedMatch(event: React.FocusEvent) {
    const match = unrenderedMatchRef.current;
    if (!match || !store.isActiveValue(match.value)) {
      unrenderedMatchRef.current = null;
      return false;
    }
    // An item that takes focus becomes the active one, so an item that has focus is the match.
    return event.target !== event.currentTarget || store.isHoldingFocus();
  }

  const defaultProps: HTMLProps = {
    id: id ? `${id}-list` : undefined,
    role: 'listbox',
    'aria-labelledby': labelId,
    'aria-multiselectable': multiple ? true : undefined,
    'aria-disabled': disabled || undefined,
    'aria-orientation': orientation,
    tabIndex,
    onKeyDownCapture(event) {
      // Suppress the item's Space activation before useButton runs. The search itself
      // stays in the bubble phase so item and list handlers can prevent it.
      if (
        !disabled &&
        event.key === ' ' &&
        isTypeaheadKey(event) &&
        isEventFromCurrentTarget(event)
      ) {
        event.preventDefault();
      }
    },
    onFocus(event) {
      if (event.target === event.currentTarget) {
        store.focusList();
      } else if (store.isScrollElement(event.target)) {
        // A press between the items, such as on a group's label, focuses the virtualizer's scroll
        // container instead of the list, which passes focus on to an item.
        event.currentTarget.focus({ preventScroll: true });
      }
      // Focus that moves to another item ends the search, even when it comes back to the match.
      if (
        event.target !== matchedItemRef.current &&
        !isFocusOnUnrenderedMatch(event) &&
        isEventFromCurrentTarget(event)
      ) {
        endSession();
      }
    },
    onBlur(event) {
      if (!isEventFromCurrentTarget(event) || contains(event.currentTarget, event.relatedTarget)) {
        return;
      }
      store.context.pointerPressed = false;
      endSession();
      store.leaveList(
        {
          // Focus left the list itself, which no item took it from.
          unhighlight: event.target === event.currentTarget,
          // When the window loses focus, the document keeps its focused element, which gets focus
          // back with the window, so the tab stop stays where it is.
          resetTabStop: !contains(event.currentTarget, activeElement(event.currentTarget)),
        },
        event.nativeEvent,
      );
    },
    onClick(event) {
      // A click in the list ends the search, so the next key starts a new one and Space presses
      // the focused item.
      if (isEventFromCurrentTarget(event)) {
        endSession();
      }
    },
    onPointerDown(event) {
      if (isEventFromCurrentTarget(event)) {
        store.context.pointerPressed = true;
      }
    },
    onPointerUp(event) {
      if (isEventFromCurrentTarget(event)) {
        store.context.pointerPressed = false;
      }
    },
    onPointerCancel(event) {
      if (isEventFromCurrentTarget(event)) {
        store.context.pointerPressed = false;
      }
    },
  };

  const finishPreventedKeyDown = useStableCallback(() => {
    store.context.pointerPressed = false;
    endSession();
  });
  useContextCallback(store.context, 'finishPreventedKeyDown', finishPreventedKeyDown);

  function handleKeyDown(event: React.KeyboardEvent) {
    if (disabled || !isEventFromCurrentTarget(event)) {
      return;
    }

    store.context.pointerPressed = false;

    // A handler passed to an item or the list can call `preventBaseUIHandler()` to use a key
    // for something else. An item's own button does the same for Enter and Space.
    const prevented = (event as BaseUIEvent<React.KeyboardEvent>).baseUIHandlerPrevented === true;

    // The list holds focus for an item that isn't rendered, so it takes the item's key presses.
    if (event.target === event.currentTarget && store.isHoldingFocus()) {
      const modifiers = resolveItemKeyPress(event, { multiple, mac: platform.os.mac });
      if (modifiers && !(event.key === ' ' && isTypeaheadKey(event))) {
        // Like an item's own button, ignore a press that a handler canceled.
        if (prevented || event.defaultPrevented) {
          endSession();
          return;
        }
        event.preventDefault();
        // Holding the key presses the item once, not on every repeat.
        if (!event.repeat) {
          endSession();
          store.pressHeldItem(modifiers, event.nativeEvent);
        }
        return;
      }
    }

    if (!prevented && isTypeaheadKey(event)) {
      handleTypeahead(event);
    } else if (prevented || !KEYS_THAT_KEEP_TYPING.has(event.key)) {
      endSession();
    }

    const command = resolveListKeyCommand(event, {
      orientation,
      rtl: direction === 'rtl',
      currentIndex: store.getActiveIndex(),
      listFocused: event.target === event.currentTarget,
      scrolledAway: store.isScrolledAway(store.getActiveIndex()),
      count: store.getCount(),
      multiple,
      activateOnFocus: store.state.activateOnFocus,
      mac: platform.os.mac,
    });
    if (command && !prevented) {
      event.preventDefault();
      store.runKeyCommand(command, event.nativeEvent);
    }
  }

  // Keeps the tab stop on an item that exists. Runs when the selection, the rendered items or
  // `items` change.
  const value = store.useField('value');
  const requestItemSync = useForcedRerendering();
  useContextCallback(store.context, 'requestItemSync', requestItemSync);
  const syncActiveItem = useStableCallback(
    (map?: Map<Element, RenderedItem & { index: number }>) => {
      store.syncRenderedItems(map);
    },
  );
  useIsoLayoutEffect(() => {
    syncActiveItem();
  }, [value, items, syncActiveItem]);

  useIsoLayoutEffect(() => {
    store.flushItemChanges();
  });

  const element = useRenderElement('div', elementProps, {
    ref: [forwardedRef, setListElement],
    state,
    props: [
      defaultProps,
      { children },
      elementProps,
      (otherProps) => ({
        ...otherProps,
        onKeyDown(event: BaseUIEvent<React.KeyboardEvent<HTMLDivElement>>) {
          makeEventPreventable(event);
          otherProps.onKeyDown?.(event);
          handleKeyDown(event);
        },
      }),
    ],
  });

  return (
    <CompositeList elementsRef={elementsRef} onMapChange={syncActiveItem}>
      <ListboxVirtualizerHost>{element}</ListboxVirtualizerHost>
    </CompositeList>
  );
});

export interface ListboxListState {
  /**
   * Whether the listbox is disabled.
   */
  disabled: boolean;
  /**
   * The orientation of the listbox.
   */
  orientation: 'vertical' | 'horizontal';
}

export interface ListboxListProps extends BaseUIComponentProps<'div', ListboxListState> {}

export namespace ListboxList {
  export type Props = ListboxListProps;
  export type State = ListboxListState;
}
