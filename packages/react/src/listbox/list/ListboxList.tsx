'use client';
import * as React from 'react';
import { useForcedRerendering } from '@base-ui/utils/useForcedRerendering';
import { platform } from '@base-ui/utils/platform';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement, contains, getTarget } from '@base-ui/utils/shadowDom';
import type { BaseUIComponentProps, BaseUIEvent, HTMLProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { makeEventPreventable } from '../../merge-props';
import { useDirection } from '../../internals/direction-context';
import { TYPEAHEAD_RESET_MS } from '../../internals/constants';
import { CompositeList } from '../../internals/composite/list/CompositeList';
import { isStationaryWebKitPointer } from '../../utils/popups/event';
import { useTypeahead } from '../../utils/popups/interactions/useTypeahead';
import { useListboxRootContext } from '../root/ListboxRootContext';
import { getHighlightedIndex } from '../store';
import { isEventFromCurrentTarget } from '../../utils/popups/element';
import { resolveListKeyCommand } from '../utils/listKeyCommand';
import type { RenderedItem } from '../utils/renderedItems';

const KEYS_THAT_KEEP_HOVER = new Set(['Shift', 'Control', 'Meta', 'Alt', 'AltGraph', 'Tab']);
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
  const { className, render, style, children, ...elementProps } = componentProps;

  const store = useListboxRootContext();

  const id = store.useState('id');
  const labelId = store.useState('labelId');
  const orientation = store.useState('orientation');
  const disabled = store.useState('disabled');
  const multiple = store.useState('multiple');
  const direction = useDirection();
  const { elementsRef } = store.context;
  const matchedItemRef = React.useRef<HTMLElement | null>(null);

  // Typeahead, like Select and Menu: keys typed in quick succession build one search, which resets
  // after a pause, and typing the same letter again cycles through the items that start with it.
  const {
    onKeyDown: handleTypeahead,
    isTyping,
    endSession,
  } = useTypeahead({
    getLabel: (index) => store.getLabelAt(index),
    getCount: () => store.getCount(),
    elementsRef,
    getActiveIndex: () => store.state.activeIndex,
    resetMs: TYPEAHEAD_RESET_MS,
    onMatch(index, event) {
      event.preventDefault();
      matchedItemRef.current = elementsRef.current[index];
      const details = store.navigateToItem(index, event.nativeEvent);
      matchedItemRef.current = null;
      if (!details?.isPropagationAllowed) {
        event.stopPropagation();
      }
    },
  });

  // DOM focus can remain on an item while the list is disabled. Discard only the hover.
  useIsoLayoutEffect(() => {
    if (disabled) {
      store.clearHover();
      endSession();
    }
  }, [disabled, store, endSession]);

  const setListElement = store.useStateSetter('listElement');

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
      (event.key !== ' ' || (!event.shiftKey && isTyping()))
    );
  }

  const defaultProps: HTMLProps = {
    id: id ? `${id}-list` : undefined,
    role: 'listbox',
    'aria-labelledby': labelId,
    'aria-multiselectable': multiple ? true : undefined,
    'aria-disabled': disabled || undefined,
    'aria-orientation': orientation,
    // Takes focus from a label press or a press between items, to pass it on to an item.
    tabIndex: disabled ? undefined : -1,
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
      }
      // Focus that moves to another item ends the search, even when it comes back to the match.
      if (event.target !== matchedItemRef.current && isEventFromCurrentTarget(event)) {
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
          resetTabStop: !contains(
            event.currentTarget,
            activeElement(ownerDocument(event.currentTarget)),
          ),
        },
        event.nativeEvent,
      );
    },
    onMouseMove(event) {
      if (
        !store.state.highlightItemOnHover ||
        disabled ||
        // The list scrolled under a resting pointer, such as during keyboard navigation.
        isStationaryWebKitPointer(event) ||
        !isEventFromCurrentTarget(event)
      ) {
        return;
      }
      // The pointer is over content of the list that isn't an item, such as a group label or a
      // gap between items, so no item is highlighted. An item under the pointer has already
      // taken the highlight, since its own handler runs first.
      const highlightedIndex = getHighlightedIndex(store.state);
      if (
        highlightedIndex !== null &&
        !contains(
          elementsRef.current[highlightedIndex],
          getTarget(event.nativeEvent) as Element | null,
        )
      ) {
        store.hoverNoItem(event.nativeEvent);
      }
    },
    onMouseLeave(event) {
      if (!store.state.highlightItemOnHover || disabled || !isEventFromCurrentTarget(event)) {
        return;
      }
      // The highlight follows the pointer, so it doesn't stay behind on the focused item.
      store.hoverNoItem(event.nativeEvent);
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

  const finishPreventedKeyDown = useStableCallback((event: KeyboardEvent) => {
    store.context.pointerPressed = false;
    endSession();
    if (!KEYS_THAT_KEEP_HOVER.has(event.key)) {
      store.clearHover(event);
    }
  });
  store.useContextCallback('finishPreventedKeyDown', finishPreventedKeyDown);

  function handleKeyDown(event: React.KeyboardEvent) {
    if (disabled || !isEventFromCurrentTarget(event)) {
      return;
    }

    store.context.pointerPressed = false;

    // A handler passed to an item or the list can call `preventBaseUIHandler()` to use a key
    // for something else. An item's own button does the same for Enter and Space.
    const prevented = (event as BaseUIEvent<React.KeyboardEvent>).baseUIHandlerPrevented === true;

    if (!prevented && isTypeaheadKey(event)) {
      handleTypeahead(event);
    } else if (prevented || !KEYS_THAT_KEEP_TYPING.has(event.key)) {
      endSession();
    }

    const command = resolveListKeyCommand(event, {
      orientation,
      rtl: direction === 'rtl',
      currentIndex: store.state.activeIndex,
      count: store.getCount(),
      multiple,
      mac: platform.os.mac,
    });
    if (command && !prevented) {
      event.preventDefault();
      store.runKeyCommand(command, event.nativeEvent);
    }

    // The keyboard takes over from the pointer, so the highlight returns to the focused item
    // until the pointer moves again. A modifier held for a click leaves the highlight under the
    // pointer, and so does Tab, which moves focus out of the list.
    if (!KEYS_THAT_KEEP_HOVER.has(event.key)) {
      store.clearHover(event.nativeEvent);
    }
  }

  // Keeps the tab stop on an item that exists. Runs when the selection or the rendered items
  // change.
  const value = store.useState('value');
  const requestItemSync = useForcedRerendering();
  store.useContextCallback('requestItemSync', requestItemSync);
  const syncActiveItem = useStableCallback(
    (map?: Map<Element, RenderedItem & { index: number }>) => {
      store.syncRenderedItems(map);
    },
  );
  useIsoLayoutEffect(() => {
    syncActiveItem();
  }, [value, syncActiveItem]);

  useIsoLayoutEffect(() => {
    store.flushItemChanges();
  });

  const element = useRenderElement('div', componentProps, {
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
      {element}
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
