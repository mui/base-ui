'use client';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { warn } from '@base-ui/utils/warn';
import {
  useComboboxRootContext,
  useComboboxHasItemsContext,
  useComboboxDerivedItemsContext,
} from '../root/ComboboxRootContext';
import { useCompositeListItem } from '../../internals/composite/list/useCompositeListItem';
import type { BaseUIComponentProps, HTMLProps, NonNativeButtonProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { ComboboxItemContext } from './ComboboxItemContext';
import { useButton } from '../../internals/use-button';
import { useComboboxRowContext } from '../row/ComboboxRowContext';
import {
  compareItemEquality,
  findItemIndex,
  resolveSelectedIndex,
} from '../../internals/itemEquality';
import { useVirtualizerItem } from '../../virtualizer/host';
import type { VirtualizerItemMetadata } from '../../virtualizer/types';
import { useVirtualItemDiagnostics } from '../../internals/virtualization/useVirtualItemDiagnostics';

interface ComboboxItemInnerProps extends ComboboxItem.Props {
  /** The index of an externally virtualized item that doesn't provide one. */
  inferredIndex?: number | undefined;
  /** What the built-in virtualizer says about the item, when it renders it. */
  virtualItem?: VirtualizerItemMetadata | undefined;
}

const ComboboxItemInner = React.forwardRef(function ComboboxItemInner(
  componentProps: ComboboxItemInnerProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    value: itemValue = null,
    index: indexProp,
    inferredIndex,
    virtualItem,
    disabled: disabledProp = false,
    nativeButton = false,
    id: idProp,
    ...elementProps
  }: ComboboxItemInnerProps & { id?: string | undefined } = componentProps;

  const explicitIndex = virtualItem?.index ?? indexProp;
  const listItem = useCompositeListItem({
    guess: true,
    index: explicitIndex,
  });
  // Filtering changes an inferred index, and registering it with the list would then reattach the
  // item's refs.
  const ownIndex = explicitIndex ?? inferredIndex;
  const index = ownIndex ?? listItem.index;

  const store = useComboboxRootContext();
  const isRow = useComboboxRowContext();
  const hasItems = useComboboxHasItemsContext();
  const { componentName } = store.context;

  if (process.env.NODE_ENV !== 'production') {
    if (virtualItem && indexProp != null && indexProp !== virtualItem.index) {
      warn(
        `<${componentName}.Item> received an \`index\` prop that conflicts with the index ` +
          'provided by <Virtualizer>. Remove the `index` prop from virtualized items.',
      );
    }
  }

  const {
    props: itemProps,
    id: rootId,
    selectionMode,
    disabled: rootDisabled,
    readOnly,
    isItemEqualToValue,
  } = store.useField('itemRoot');
  const isValueDisabled = store.useField('isValueDisabled');

  const disabled = rootDisabled || disabledProp || isValueDisabled?.(itemValue) === true;
  const selectable = selectionMode !== 'none';
  const hasRegistered = index !== -1;

  const highlighted = store.useState('isActive', index);
  const matchesSelectedValue = store.useState('isSelected', itemValue);

  const itemRef = React.useRef<HTMLDivElement | null>(null);

  useVirtualItemDiagnostics({
    componentName,
    disabledProp,
    // Only Combobox accepts a `createItems()` collection, so there is nothing to advise elsewhere.
    hasDisabledAccessor: isValueDisabled != null || componentName !== 'Combobox',
    disabledAccessorAdvice:
      'Create the items with `Combobox.createItems()` and its `isDisabled` option',
    virtualItem,
  });

  const id = rootId != null && hasRegistered ? `${rootId}-${index}` : undefined;
  const selected = Boolean(matchesSelectedValue) && selectable;

  useIsoLayoutEffect(() => {
    // The composite list tracks the items without an explicit index.
    if (!hasRegistered || ownIndex == null) {
      return undefined;
    }

    const list = store.context.listRef.current;
    list[index] = itemRef.current;

    return () => {
      delete list[index];
    };
  }, [hasRegistered, index, ownIndex, store]);

  useIsoLayoutEffect(() => {
    if (!hasRegistered || hasItems) {
      return undefined;
    }

    const visibleValues = store.context.valuesRef.current;
    visibleValues[index] = itemValue;

    return () => {
      delete visibleValues[index];
    };
  }, [hasRegistered, hasItems, index, itemValue, store]);

  useIsoLayoutEffect(() => {
    if (!hasRegistered || hasItems) {
      return;
    }

    // Runs while closed as well (the list can stay mounted via `keepMounted` or a
    // force-mount) so the index tracks the item's composite position, keeping features
    // like closed-trigger typeahead in sync when the rendered order changes.
    const selectedValue = store.state.selectedValue;

    let nextIndex = store.state.selectedIndex;
    if (store.state.selectionMode === 'multiple' && Array.isArray(selectedValue)) {
      nextIndex = resolveSelectedIndex(
        index,
        itemValue,
        store.context.valuesRef.current,
        selectedValue,
        isItemEqualToValue,
        nextIndex,
      );
    } else if (compareItemEquality(itemValue, selectedValue, isItemEqualToValue)) {
      nextIndex = index;
    }
    store.set('selectedIndex', nextIndex);
  }, [hasRegistered, hasItems, store, index, itemValue, isItemEqualToValue]);

  const { getButtonProps, buttonRef } = useButton({
    disabled,
    focusableWhenDisabled: true,
    native: nativeButton,
    composite: true,
  });

  const state: ComboboxItemState = {
    disabled,
    selected,
    highlighted,
  };

  function commitSelection(nativeEvent: MouseEvent) {
    function selectItem() {
      store.context.handleSelection(nativeEvent, itemValue);
    }

    if (store.state.submitOnItemClick) {
      ReactDOM.flushSync(selectItem);
      store.context.requestSubmit();
    } else {
      selectItem();
    }
  }

  const defaultProps: HTMLProps = {
    id: idProp ?? id,
    role: isRow ? 'gridcell' : 'option',
    'aria-selected': selectable ? selected : undefined,
    // Focusable items steal focus from the input upon mouseup.
    // Warn if the user renders a natively focusable element like `<button>`,
    // as it should be a `<div>` instead.
    tabIndex: undefined,
    onPointerDownCapture(event) {
      // The compat `mouseup` only fires for the primary pointer, so a non-primary
      // touch must not overwrite the shared ref — a mismatch would make the primary
      // pointer's release read as a drag-select and commit a second time after `click`.
      if (event.isPrimary) {
        store.context.pointerDownItemRef.current = event.currentTarget;
      }
      event.preventDefault();
    },
    onMouseDown(event) {
      // iOS Safari can emit a synthetic mousedown for touch taps without a preceding
      // pointerdown. Prevent default here too so tapping an item does not blur the input.
      event.preventDefault();
    },
    onClick(event) {
      if (disabled || readOnly) {
        return;
      }

      commitSelection(event.nativeEvent);
    },
    onMouseUp(event) {
      const pointerStartedOnItem = store.context.pointerDownItemRef.current === event.currentTarget;
      store.context.pointerDownItemRef.current = null;

      if (disabled || readOnly || event.button !== 0 || pointerStartedOnItem || !highlighted) {
        return;
      }

      commitSelection(event.nativeEvent);
    },
  };

  const element = useRenderElement('div', elementProps, {
    ref: [buttonRef, forwardedRef, listItem.ref, itemRef],
    state,
    props: [itemProps, virtualItem?.props, defaultProps, elementProps, getButtonProps],
  });

  return <ComboboxItemContext.Provider value={selected}>{element}</ComboboxItemContext.Provider>;
});

/**
 * Finds the `index` of an externally virtualized item that doesn't provide one. Kept apart so that no other
 * item subscribes to the derived-items context, which changes on every keystroke.
 */
const ComboboxItemVirtualizedIndex = React.forwardRef(function ComboboxItemVirtualizedIndex(
  componentProps: ComboboxItem.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const store = useComboboxRootContext();
  const isItemEqualToValue = store.useField('isItemEqualToValue');
  const { flatFilteredValues } = useComboboxDerivedItemsContext();

  const inferredIndex = findItemIndex(
    flatFilteredValues,
    componentProps.value ?? null,
    isItemEqualToValue,
  );

  return <ComboboxItemInner {...componentProps} inferredIndex={inferredIndex} ref={forwardedRef} />;
});

/**
 * An individual item in the list.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Combobox](https://base-ui.com/react/components/combobox)
 */
export const ComboboxItem = React.memo(
  React.forwardRef(function ComboboxItem(
    componentProps: ComboboxItem.Props,
    forwardedRef: React.ForwardedRef<HTMLDivElement>,
  ) {
    const store = useComboboxRootContext();
    const externallyVirtualized = store.useField('externallyVirtualized');
    const virtualItem = useVirtualizerItem();

    if (externallyVirtualized && componentProps.index == null && virtualItem == null) {
      return <ComboboxItemVirtualizedIndex {...componentProps} ref={forwardedRef} />;
    }

    return <ComboboxItemInner {...componentProps} virtualItem={virtualItem} ref={forwardedRef} />;
  }),
);

export interface ComboboxItemState {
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

export interface ComboboxItemProps
  extends NonNativeButtonProps, Omit<BaseUIComponentProps<'div', ComboboxItemState>, 'id'> {
  children?: React.ReactNode;
  /**
   * An optional click handler for the item when selected.
   * It fires when clicking the item with the pointer, as well as when pressing `Enter` with the keyboard if the item is highlighted when the `Input` or `List` element has focus.
   */
  onClick?: BaseUIComponentProps<'div', ComboboxItemState>['onClick'] | undefined;
  /**
   * The index of the item in the filtered list. Improves performance when specified by avoiding
   * the need to calculate the index automatically from the DOM. It is supplied automatically by
   * the built-in `<Virtualizer>`; pass it only for static items or external virtualization.
   */
  index?: number | undefined;
  /**
   * A unique value that identifies this item.
   * @default null
   */
  value?: any;
  /**
   * Whether the component should ignore user interaction.
   * @default false
   */
  disabled?: boolean | undefined;
}

export namespace ComboboxItem {
  export type State = ComboboxItemState;
  export type Props = ComboboxItemProps;
}
