'use client';
import * as React from 'react';
import { platform } from '@base-ui/utils/platform';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { error } from '@base-ui/utils/error';
import { warn } from '@base-ui/utils/warn';
import { contains } from '@base-ui/utils/shadowDom';
import type {
  BaseUIComponentProps,
  BaseUIEvent,
  HTMLProps,
  NonNativeButtonProps,
} from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useButton } from '../../internals/use-button';
import { useCompositeListItem } from '../../internals/composite/list/useCompositeListItem';
import { isEventFromCurrentTarget } from '../../utils/popups/element';
import { isMacToggleKey } from '../utils/listKeyCommand';
import { ListboxItemsContext } from '../root/ListboxItemsContext';
import { useListboxRootContext } from '../root/ListboxRootContext';
import { ListboxItemContext } from './ListboxItemContext';

/**
 * An individual option in the listbox.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Listbox](https://base-ui.com/react/components/listbox)
 */
export const ListboxItem = React.memo(
  React.forwardRef(function ListboxItem(
    componentProps: ListboxItem.Props,
    forwardedRef: React.ForwardedRef<HTMLElement>,
  ) {
    const {
      value: itemValue,
      label,
      disabled: disabledProp,
      nativeButton = false,
      ...elementProps
    } = componentProps;

    const store = useListboxRootContext();
    const items = React.useContext(ListboxItemsContext);

    // With `items`, the item's position comes from its value, since a virtualized list renders
    // only some of the items and their order in the DOM doesn't match their position.
    const indexFromItems = items ? items.indexOf(itemValue) : undefined;

    // Registered along with the item's position, so that the list reads the value, label and
    // disabled state of every rendered item at the moment their positions change.
    const ownDisabled = disabledProp ?? false;
    const metadata = useRefWithInit(() => ({
      value: itemValue,
      disabled: ownDisabled,
      label,
    })).current;

    const listItem = useCompositeListItem({
      guess: true,
      index: indexFromItems,
      metadata,
    });

    const rootDisabled = store.useField('disabled');
    const active = store.useState('isActive', itemValue);
    const highlighted = store.useState('isHighlighted', itemValue);
    const selected = store.useState('isSelected', itemValue);

    const index = listItem.index;
    const hasRegistered = index !== -1;
    // With `items`, the data decides whether an item is disabled, so the answer doesn't depend on
    // whether the item is rendered.
    const itemDisabled = items ? hasRegistered && items.isDisabled(index) : ownDisabled;
    const disabled = rootDisabled || itemDisabled;

    if (process.env.NODE_ENV !== 'production') {
      if (items && (disabledProp !== undefined || label !== undefined)) {
        warn(
          '<Listbox.Item> ignores the `disabled` and `label` props when <Listbox.Root> has `items`, ' +
            "because the list must know every item's state and label, including those that aren't " +
            'rendered. Set them in the data instead, with the `isDisabled` and `getLabel` options ' +
            'of `Listbox.createItems()`.',
        );
      }
      // eslint-disable-next-line react-hooks/rules-of-hooks
      React.useEffect(() => {
        if (indexFromItems === -1) {
          error(
            `A <Listbox.Item> has the value ${String(itemValue)}, which is not in the \`items\` passed to ` +
              "<Listbox.Root>, so it can't be highlighted or selected. Give each <Listbox.Item> " +
              'the value of its item in `items`: the item itself, or what `getValue` returns for it.',
          );
        }
      }, [indexFromItems, itemValue]);
    }

    const itemRef = React.useRef<HTMLDivElement | null>(null);
    // Read while rendering, since an item that changes in the same commit may take the value this
    // item had before the effect below runs.
    const wasActive = store.isActiveValue(metadata.value);
    useIsoLayoutEffect(() => {
      const affectsTabStop =
        !Object.is(metadata.value, itemValue) || metadata.disabled !== ownDisabled;
      if (!affectsTabStop && metadata.label === label) {
        return;
      }
      metadata.value = itemValue;
      metadata.disabled = ownDisabled;
      metadata.label = label;
      if (hasRegistered) {
        store.itemPropsChanged(index, metadata, wasActive, affectsTabStop);
      }
    }, [hasRegistered, index, itemValue, ownDisabled, label, metadata, store, wasActive]);

    // The list holds focus while it waits for this item to render, such as after an arrow key
    // moved past the rendered items of a virtualized list. Take focus from it.
    useIsoLayoutEffect(() => {
      if (hasRegistered) {
        store.itemMounted(itemRef.current, itemValue);
      }
    }, [hasRegistered, index, itemValue, store]);

    // The focused item stops rendering when a virtualized list scrolls it out of view, or when
    // it's removed. The list takes focus in its place, so the keyboard keeps working, and gives it
    // back once the item renders again, or to another item when it's gone.
    useIsoLayoutEffect(() => {
      const element = itemRef.current;
      return () => {
        // The item's value when it stops rendering, not when the effect ran.
        store.itemUnmounting(element, metadata.value);
      };
    }, [metadata, store]);

    const state: ListboxItemState = {
      disabled,
      selected,
      highlighted,
    };

    // Whether the key being held is a repeat of Space or Enter.
    const repeatedPressRef = React.useRef(false);

    const { getButtonProps, buttonRef } = useButton({
      disabled,
      focusableWhenDisabled: true,
      disabledKeys: 'activation',
      native: nativeButton,
      composite: true,
    });

    function handleItemKeyDown(event: BaseUIEvent<React.KeyboardEvent>) {
      // The item's button doesn't press it on Option+Space, so it's handled here.
      if (isMacToggleKey(event, { multiple: store.state.multiple, mac: platform.os.mac })) {
        event.preventDefault();
        event.preventBaseUIHandler();
        // Holding the key presses the item once, not on every repeat.
        if (!event.repeat) {
          store.pressItem(index, { shiftKey: event.shiftKey, ctrlKey: true }, event.nativeEvent);
        }
      }
    }

    const defaultProps: HTMLProps = {
      role: 'option',
      'aria-selected': selected,
      // With `items`, some items may not be rendered, so assistive technology can't count them.
      'aria-setsize': items && hasRegistered ? items.size : undefined,
      'aria-posinset': items && hasRegistered ? index + 1 : undefined,
      tabIndex: active && !rootDisabled ? 0 : -1,
      onFocus(event) {
        // Track DOM focus even while disabled, so the tab stop is correct on re-enable.
        if (isEventFromCurrentTarget(event)) {
          store.focusItem(itemValue, event.nativeEvent);
        }
      },
      onBlur(event) {
        if (!isEventFromCurrentTarget(event)) {
          return;
        }
        // The key's release goes to whatever has focus next, so the repeat ends here.
        repeatedPressRef.current = false;
        // Moving focus to another item keeps the highlight; it moves with focus instead. So does
        // moving it to the list, which holds focus for an item that isn't rendered yet, or passes
        // it back to this item. A disabled list keeps focus to itself.
        const listElement = store.state.listElement;
        const nextTarget = event.relatedTarget;
        if (
          contains(listElement, nextTarget) &&
          (nextTarget !== listElement || !store.state.disabled)
        ) {
          return;
        }
        store.unhighlightItem(event.nativeEvent);
      },
      onKeyDownCapture(event: BaseUIEvent<React.KeyboardEvent>) {
        if (!isEventFromCurrentTarget(event)) {
          return;
        }
        // A click that this key press causes isn't the one that follows a press on the toggle.
        store.painting.skipClick = false;
        // Holding Space or Enter presses the item once, not on every repeat of the key.
        repeatedPressRef.current =
          event.repeat && (event.key === ' ' || event.code === 'Space' || event.key === 'Enter');
        // A disabled item's button ignores key presses, so they're handled here.
        if (itemDisabled && !rootDisabled) {
          handleItemKeyDown(event);
        }
      },
      onKeyDown(event: BaseUIEvent<React.KeyboardEvent>) {
        if (isEventFromCurrentTarget(event)) {
          handleItemKeyDown(event);
        }
      },
      onKeyUp(event) {
        if (isEventFromCurrentTarget(event)) {
          repeatedPressRef.current = false;
        }
      },
      onPointerDownCapture() {
        store.painting.skipClick = false;
      },
      // Handled while capturing, since a disabled item's button ignores presses.
      onMouseDownCapture(event) {
        // A press with a modifier selects items, so it doesn't also select the text between them.
        // Preventing that also keeps the press from moving focus, so the item takes it.
        if (
          !rootDisabled &&
          event.button === 0 &&
          store.state.multiple !== false &&
          (event.shiftKey || event.ctrlKey || event.metaKey) &&
          isEventFromCurrentTarget(event)
        ) {
          event.preventDefault();
          itemRef.current?.focus({ preventScroll: true, focusVisible: false });
        }
      },
      onClick(event) {
        if (!isEventFromCurrentTarget(event)) {
          return;
        }
        if (repeatedPressRef.current) {
          return;
        }

        // The press on the selection toggle already changed the selection.
        if (store.painting.skipClick) {
          store.painting.skipClick = false;
          return;
        }

        store.pressItem(
          index,
          {
            shiftKey: event.shiftKey,
            ctrlKey: event.ctrlKey || event.metaKey,
          },
          event.nativeEvent,
        );
      },
    };

    const element = useRenderElement('div', elementProps, {
      ref: [buttonRef, forwardedRef, listItem.ref, itemRef],
      state,
      props: [
        defaultProps,
        elementProps,
        getButtonProps,
        (otherProps) => ({
          ...otherProps,
          onKeyDown(event: BaseUIEvent<React.KeyboardEvent<HTMLDivElement>>) {
            otherProps.onKeyDown?.(event);
            if (!rootDisabled && event.baseUIHandlerPrevented && isEventFromCurrentTarget(event)) {
              store.context.finishPreventedKeyDown();
            }
          },
        }),
      ],
    });

    const contextValue: ListboxItemContext = React.useMemo(
      () => ({ selected, disabled, index }),
      [selected, disabled, index],
    );

    return (
      <ListboxItemContext.Provider value={contextValue}>{element}</ListboxItemContext.Provider>
    );
  }),
);

export interface ListboxItemState {
  /**
   * Whether the item should ignore user interaction.
   */
  disabled: boolean;
  /**
   * Whether the item is selected.
   */
  selected: boolean;
  /**
   * Whether the item is highlighted.
   */
  highlighted: boolean;
}

export interface ListboxItemProps
  extends NonNativeButtonProps, Omit<BaseUIComponentProps<'div', ListboxItemState>, 'id'> {
  children?: React.ReactNode;
  /**
   * A unique value that identifies this listbox item.
   * Keep the value stable across renders. For objects, reuse the same reference or pass a unique ID.
   */
  value: any;
  /**
   * Whether the component should ignore user interaction.
   *
   * Ignored when the root has `items`. Use the `isDisabled` option of `Listbox.createItems()`
   * instead.
   * @default false
   */
  disabled?: boolean | undefined;
  /**
   * Specifies the text label to use when the item is matched during keyboard text navigation.
   *
   * Defaults to the item text content if not provided.
   *
   * Ignored when the root has `items`. Use the `getLabel` option of `Listbox.createItems()`
   * instead.
   */
  label?: string | undefined;
}

export namespace ListboxItem {
  export type State = ListboxItemState;
  export type Props = ListboxItemProps;
}
