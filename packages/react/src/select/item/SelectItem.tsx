'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { warn } from '@base-ui/utils/warn';
import { useSelectRootContext } from '../root/SelectRootContext';
import { useCompositeListItem } from '../../internals/composite/list/useCompositeListItem';
import type { BaseUIComponentProps, HTMLProps, NonNativeButtonProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { SelectItemContext } from './SelectItemContext';
import { useButton } from '../../internals/use-button';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { removeItem } from '../../internals/itemEquality';
import { isEventFromNestedPopup } from '../../utils/popups/element';
import { isVirtualClick } from '../../utils/popups/event';
import { dispatchClickWithModifiers } from '../../utils/dispatchClickWithModifiers';
import { useSelectFilterImpl } from '../filter-root/SelectFilterContext';
import { useVirtualizerItem } from '../../virtualizer/host';
import { useVirtualItemDiagnostics } from '../../internals/virtualization/useVirtualItemDiagnostics';
import type { SelectItemMetadata } from '../store';

interface SelectItemPlainProps extends SelectItemProps {
  /** Set by the filter, which points the input's `aria-activedescendant` at the option. */
  id?: string | undefined;
}

export const SelectItemPlain = React.forwardRef(function SelectItem(
  componentProps: SelectItemPlainProps,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) {
  const {
    value: itemValue = null,
    label,
    disabled: disabledProp = false,
    nativeButton = false,
    ...elementProps
  } = componentProps;

  const textRef = React.useRef<HTMLElement | null>(null);
  // The list publishes each item's value and text element in list order, from which the select
  // derives the selected index and the element the aligned popup measures. The list republishes
  // when the metadata object changes, so it is kept until the value changes.
  const metadata = React.useMemo(
    (): SelectItemMetadata => ({ value: itemValue, textRef }),
    [itemValue],
  );
  const virtualItem = useVirtualizerItem();
  const virtualized = virtualItem !== undefined;
  const listItem = useCompositeListItem({
    guess: true,
    index: virtualItem?.index,
    label,
    textRef,
    metadata,
  });

  const store = useSelectRootContext();
  const {
    props: itemProps,
    multiple,
    disabled: selectDisabled,
    readOnly,
    isItemEqualToValue,
    isItemDisabled,
  } = store.useField('itemRoot');
  const disabled =
    selectDisabled ||
    disabledProp ||
    (listItem.index >= 0 && isItemDisabled?.(itemValue, listItem.index) === true);
  const activity = store.useState('itemActivity', listItem.index);
  const highlighted = activity !== undefined;
  const selected = store.useState('isSelected', itemValue);

  const index = listItem.index;

  const itemRef = React.useRef<HTMLDivElement | null>(null);

  if (process.env.NODE_ENV !== 'production') {
    // The build-time environment never changes during a component's lifetime.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    React.useEffect(() => {
      if (virtualized && label != null) {
        warn(
          'A virtualized <Select.Item> received a `label` prop, which is ignored: typeahead ' +
            'matches labels derived from the `items` prop on <Select.Root>. ' +
            'Pass `itemToStringLabel` there instead.',
        );
      }
    }, [label, virtualized]);
  }

  useVirtualItemDiagnostics({
    componentName: 'Select',
    disabledProp,
    hasDisabledAccessor: isItemDisabled !== undefined,
    disabledAccessorAdvice: 'Pass `isItemDisabled` to <Select.Root>',
    virtualItem,
  });

  // The list registers an item that mounts on its own only in a follow-up render. List navigation
  // focuses the item in the commit that renders it for the highlight, so it needs the element now.
  useIsoLayoutEffect(() => {
    const element = itemRef.current;
    if (!virtualized || element === null) {
      return undefined;
    }
    const list = store.context.listRef.current;
    list[index] = element;
    return () => {
      if (list[index] === element) {
        list[index] = null;
      }
    };
  }, [index, store, virtualized]);

  const pointerTypeRef = React.useRef<'mouse' | 'touch' | 'pen'>('mouse');
  const allowMouseSelectionRef = React.useRef(false);

  const { getButtonProps, buttonRef } = useButton({
    disabled,
    focusableWhenDisabled: true,
    native: nativeButton,
    composite: true,
  });

  const state: SelectItemState = {
    disabled,
    selected,
    highlighted,
  };

  function commitSelection(event: MouseEvent | KeyboardEvent | PointerEvent) {
    // A forced-open select (`open`/`defaultOpen`) can still receive item activations even
    // when the root is disabled or read-only, so guard the commit here too.
    if (selectDisabled || readOnly) {
      return;
    }

    const selectedValue = store.state.selectedValue;
    if (multiple) {
      const currentValue = Array.isArray(selectedValue) ? selectedValue : [];
      const nextValue = selected
        ? removeItem(currentValue, itemValue, isItemEqualToValue)
        : [...currentValue, itemValue];
      store.context.setValue(nextValue, createChangeEventDetails(REASONS.itemPress, event), {
        value: itemValue,
      });
    } else {
      store.context.setValue(itemValue, createChangeEventDetails(REASONS.itemPress, event));
      store.setOpen(false, createChangeEventDetails(REASONS.itemPress, event));
    }
  }

  function resetDragMovement() {
    store.context.selectionRef.current.dragY = 0;
  }

  const defaultProps: HTMLProps = {
    role: 'option',
    'aria-selected': selected,
    tabIndex: activity === 'open' ? 0 : -1,
    onKeyDown(event) {
      if (!isEventFromNestedPopup(event)) {
        store.setActiveIndex(index, REASONS.keyboard);
      }
    },
    onClick(event) {
      const isMouseClick = pointerTypeRef.current !== 'touch';
      const clickPointerType = (event.nativeEvent as PointerEvent).pointerType;
      const isVirtualMouseClick =
        isMouseClick &&
        isVirtualClick(event.nativeEvent) &&
        // Generic no-pointer `detail === 0` clicks stay tied to highlight state. Virtual
        // clicks that carry browser pointer data, including an empty string from assistive
        // technology, can activate unhighlighted items.
        (clickPointerType !== undefined || highlighted);
      // With alignItemWithTrigger, opening can place an item under the cursor. Real mouse
      // clicks must start on the item, while virtual clicks represent explicit keyboard or
      // assistive technology activation. A filterable popup never covers the trigger, and a
      // screen reader cursor (Safari VoiceOver) presses options without highlighting them.
      const isInvalidMouseClick =
        !store.context.filterable &&
        isMouseClick &&
        !isVirtualMouseClick &&
        !allowMouseSelectionRef.current;

      allowMouseSelectionRef.current = false;

      if (disabled || isInvalidMouseClick) {
        return;
      }

      commitSelection(event.nativeEvent);
    },
    onPointerEnter(event) {
      pointerTypeRef.current = event.pointerType;
    },
    onPointerMove(event) {
      if (event.pointerType === 'mouse' && event.buttons === 1) {
        const selection = store.context.selectionRef.current;
        selection.dragY += event.movementY;

        if (selection.dragY ** 2 >= 64) {
          selection.allowUnselectedMouseUp = true;
        }
      }
    },
    onPointerDown(event) {
      pointerTypeRef.current = event.pointerType;
      allowMouseSelectionRef.current = true;
      resetDragMovement();
    },
    onMouseUp(event) {
      resetDragMovement();

      if (disabled || pointerTypeRef.current === 'touch') {
        return;
      }

      // Regular clicks are committed by the click event.
      if (allowMouseSelectionRef.current) {
        return;
      }

      const selection = store.context.selectionRef.current;
      if (!(selected ? selection.allowSelectedMouseUp : selection.allowUnselectedMouseUp)) {
        return;
      }

      allowMouseSelectionRef.current = true;
      // Drag selection has no mousedown on the item. Focus it before the synthetic click so
      // arrow-key navigation continues from the selected item.
      if (!store.context.filterable) {
        itemRef.current?.focus({ preventScroll: true });
      }
      // `detail: 1` and `pointerType: 'mouse'` mark this as a mouse-gesture click, so the
      // close isn't treated as a keyboard activation.
      if (itemRef.current) {
        dispatchClickWithModifiers(itemRef.current, event, { detail: 1, pointerType: 'mouse' });
      }
      allowMouseSelectionRef.current = false;
    },
  };

  const element = useRenderElement('div', elementProps, {
    ref: [buttonRef, forwardedRef, listItem.ref, itemRef],
    state,
    props: [itemProps, virtualItem?.props, defaultProps, elementProps, getButtonProps],
  });

  const contextValue: SelectItemContext = React.useMemo(
    () => ({
      selected,
      textRef,
    }),
    [selected, textRef],
  );

  return <SelectItemContext.Provider value={contextValue}>{element}</SelectItemContext.Provider>;
});

/**
 * An individual option in the select popup.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Select](https://base-ui.com/react/components/select)
 */
export const SelectItem = React.memo(
  React.forwardRef(function SelectItem(
    props: SelectItem.Props,
    forwardedRef: React.ForwardedRef<HTMLElement>,
  ) {
    const Item = useSelectFilterImpl()?.Item ?? SelectItemPlain;
    return <Item {...props} ref={forwardedRef} />;
  }),
);

export interface SelectItemState {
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

export interface SelectItemProps
  extends NonNativeButtonProps, Omit<BaseUIComponentProps<'div', SelectItemState>, 'id'> {
  children?: React.ReactNode;
  /**
   * A unique value that identifies this select item.
   * @default null
   */
  value?: any;
  /**
   * Whether the component should ignore user interaction.
   * @default false
   */
  disabled?: boolean | undefined;
  /**
   * Overrides the text used for keyboard text navigation and filtering inside `Select.FilterProvider`.
   *
   * Defaults to the item text content if not provided.
   */
  label?: string | undefined;
}

export namespace SelectItem {
  export type State = SelectItemState;
  export type Props = SelectItemProps;
}
