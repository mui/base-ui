'use client';
import * as React from 'react';
import { error } from '@base-ui/utils/error';
import { platform } from '@base-ui/utils/platform';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement, contains, getTarget } from '@base-ui/utils/shadowDom';
import type { BaseUIComponentProps, BaseUIEvent, HTMLProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useDirection } from '../../internals/direction-context';
import { TYPEAHEAD_RESET_MS } from '../../internals/constants';
import { CompositeList } from '../../internals/composite/list/CompositeList';
import { isStationaryWebKitPointer, stopEvent } from '../../utils/popups/event';
import { useTypeahead } from '../../utils/popups/interactions/useTypeahead';
import { useListboxRootContext } from '../root/ListboxRootContext';
import { getHighlightedIndex } from '../store';
import { isEventFromCurrentTarget } from '../../utils/popups/element';
import {
  isMacToggleKey,
  resolveItemKeyPress,
  resolveListKeyCommand,
} from '../utils/listKeyCommand';
import type { RenderedItem } from '../utils/renderedItems';

const KEYS_THAT_KEEP_HOVER = new Set(['Shift', 'Control', 'Meta', 'Alt', 'AltGraph', 'Tab']);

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
  const items = store.useState('items');
  // With `items`, the list knows every item, including those that aren't rendered.
  const itemCount = items?.size;
  const activeItemRendered = store.useState('activeItemRendered');
  const direction = useDirection();
  const { elementsRef } = store.context;
  // Whether a typeahead search is in progress, in which Space continues it.
  const typingRef = React.useRef(false);
  // The item the search in progress matched last.
  const matchedIndexRef = React.useRef<number | null>(null);

  // Whether a pointer is pressed in the list, which tells a press on the list from focus that
  // arrives another way.
  const pointerPressedRef = React.useRef(false);

  // Typeahead, like Select and Menu: keys typed in quick succession build one search, which resets
  // after a pause, and typing the same letter again cycles through the items that start with it.
  const typeahead = useTypeahead({
    getLabel: (index) => store.getLabelAt(index),
    getCount: () => store.getCount(),
    elementsRef,
    getActiveIndex: () => store.state.activeIndex,
    resetMs: TYPEAHEAD_RESET_MS,
    onTyping(isTyping) {
      typingRef.current = isTyping;
    },
    onMatch(index, event) {
      // The key did something, so it doesn't also trigger a shortcut outside the list.
      stopEvent(event);
      matchedIndexRef.current = index;
      store.navigateToItem(index, event.nativeEvent);
    },
  });

  // A disabled list has no highlighted item, including one that had focus when it was disabled.
  useIsoLayoutEffect(() => {
    if (disabled) {
      store.unhighlightItem();
    }
  }, [disabled, store]);

  const setListElement = store.useStateSetter('listElement');

  // In a virtualized list, the item that holds the tab stop may not be rendered, so the list takes
  // its place in the tab order until it renders.
  let tabIndex: number | undefined = -1;
  if (disabled) {
    tabIndex = undefined;
  } else if (itemCount != null && itemCount > 0 && !activeItemRendered) {
    tabIndex = 0;
  }

  const state: ListboxListState = {
    disabled,
    orientation,
  };

  const defaultProps: HTMLProps = {
    id: id ? `${id}-list` : undefined,
    role: 'listbox',
    'aria-labelledby': labelId,
    'aria-multiselectable': multiple ? true : undefined,
    'aria-disabled': disabled || undefined,
    'aria-orientation': orientation,
    tabIndex,
    onFocus(event) {
      if (event.target === event.currentTarget) {
        store.focusList(event.nativeEvent, pointerPressedRef.current);
      }
      // Focus that moves to another item ends the search, even when it comes back to the match.
      if (
        typingRef.current &&
        isEventFromCurrentTarget(event) &&
        store.state.activeIndex !== matchedIndexRef.current
      ) {
        typeahead.endSession();
      }
    },
    onBlur(event) {
      if (!isEventFromCurrentTarget(event) || contains(event.currentTarget, event.relatedTarget)) {
        return;
      }
      pointerPressedRef.current = false;
      typeahead.endSession();
      store.leaveList(
        {
          // Focus left while the list held it for an item that isn't rendered.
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
        typeahead.endSession();
      }
    },
    onPointerDown(event) {
      if (isEventFromCurrentTarget(event)) {
        pointerPressedRef.current = true;
      }
    },
    onPointerUp(event) {
      if (isEventFromCurrentTarget(event)) {
        pointerPressedRef.current = false;
      }
    },
    onPointerCancel(event) {
      if (isEventFromCurrentTarget(event)) {
        pointerPressedRef.current = false;
      }
    },
    onKeyDownCapture(event: React.KeyboardEvent) {
      if (!typingRef.current || disabled || !isEventFromCurrentTarget(event)) {
        return;
      }
      // A search continues only while focus stays on the item it matched. Once an arrow key or
      // the pointer moves focus to another item, keys act on that item and start a new search.
      if (store.state.activeIndex !== matchedIndexRef.current) {
        typeahead.endSession();
        return;
      }
      // While a search is in progress, Space continues it instead of selecting the focused item,
      // so it's handled before the item's own handler. Ctrl+Space, Shift+Space with multiple
      // selection, and Option+Space on macOS select items, so they never type.
      const modifiedSpace =
        event.ctrlKey ||
        event.metaKey ||
        (event.shiftKey && multiple !== false) ||
        isMacToggleKey(event, { multiple, mac: platform.os.mac });
      if (event.key === ' ' && !modifiedSpace) {
        typeahead.onKeyDown(event);
      }
    },
    onKeyDown(event: React.KeyboardEvent) {
      if (disabled || !isEventFromCurrentTarget(event)) {
        return;
      }

      pointerPressedRef.current = false;

      // A handler passed to an item or the list can call `preventBaseUIHandler()` to use a key
      // for something else. An item's own button does the same for Enter and Space.
      const prevented = (event as BaseUIEvent<React.KeyboardEvent>).baseUIHandlerPrevented === true;

      // The list holds focus for an item that isn't rendered, so it takes the item's key presses.
      if (event.target === event.currentTarget && store.isHoldingFocus()) {
        const modifiers = resolveItemKeyPress(event, { multiple, mac: platform.os.mac });
        if (modifiers) {
          event.preventDefault();
          // Holding the key presses the item once, not on every repeat.
          if (!prevented && !event.repeat) {
            typeahead.endSession();
            store.pressHeldItem(modifiers, event.nativeEvent);
          }
          return;
        }
      }

      // Typeahead runs after those handlers. A key that matches no item carries on to handlers
      // outside the list. A key that pressed an item, or that an item's handler used for something
      // else, ends the search.
      if (prevented) {
        typeahead.endSession();
      } else if (event.key !== ' ') {
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          typingRef.current = true;
        }
        typeahead.onKeyDown(event);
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
    },
  };

  // Keeps the tab stop on an item that exists. Runs when the selection, the rendered items or
  // `items` change.
  const value = store.useState('value');
  const syncActiveItem = useStableCallback(
    (map?: Map<Element, RenderedItem & { index: number }>) => {
      store.syncRenderedItems(map);
    },
  );
  useIsoLayoutEffect(() => {
    syncActiveItem();
  }, [value, items, syncActiveItem]);

  const hasFunctionChild = typeof children === 'function';
  if (process.env.NODE_ENV !== 'production') {
    // The build-time environment never changes during a component's lifetime.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    React.useEffect(() => {
      if (hasFunctionChild && items == null) {
        error(
          'A function child of <Listbox.List> renders the `items` of <Listbox.Root>, which has ' +
            'none, so nothing is rendered. Pass `items` to <Listbox.Root>.',
        );
      }
    }, [hasFunctionChild, items]);
  }

  // A function child renders each of the root's `items`.
  const resolvedChildren = React.useMemo(
    () =>
      typeof children === 'function'
        ? (items?.groups ?? items?.list ?? []).map(children)
        : children,
    [children, items],
  );

  const element = useRenderElement('div', componentProps, {
    ref: [forwardedRef, setListElement],
    state,
    props: [defaultProps, { children: resolvedChildren }, elementProps],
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

export interface ListboxListProps extends Omit<
  BaseUIComponentProps<'div', ListboxListState>,
  'children'
> {
  /**
   * The items of the list. A function renders each of the root's `items`: it receives an item and
   * its index. When the items are grouped with `getGroup`, it receives each group as an object
   * with `group`, what `getGroup` returned, and `items`, the items of the group.
   */
  children?: React.ReactNode | ((item: any, index: number) => React.ReactNode);
}

export namespace ListboxList {
  export type Props = ListboxListProps;
  export type State = ListboxListState;
}
