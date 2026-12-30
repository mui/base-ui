'use client';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { useRenderElement } from '../../internals/useRenderElement';
import type { BaseUIComponentProps } from '../../internals/types';
import { useComboboxChipsContext } from '../chips/ComboboxChipsContext';
import { useComboboxRootContext } from '../root/ComboboxRootContext';
import { useCompositeListItem } from '../../internals/composite/list/useCompositeListItem';
import { ComboboxChipContext } from './ComboboxChipContext';
import { getNavigationKey, stopEvent } from '../../utils/popups/event';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { useDirection } from '../../internals/direction-context/DirectionContext';
import { getChipNavigationKeys, getIndexAfterChipRemoval } from '../utils/parts';

/**
 * An individual chip that represents a value in a multiselectable input.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Combobox](https://base-ui.com/react/components/combobox)
 */
export const ComboboxChip = React.forwardRef(function ComboboxChip(
  componentProps: ComboboxChip.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const store = useComboboxRootContext();
  const chipsRef = useComboboxChipsContext()!;
  const direction = useDirection();

  const disabled = store.useField('disabled');
  const readOnly = store.useField('readOnly');
  const selectedValue = store.useField('selectedValue');

  const { ref, index } = useCompositeListItem();

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    let nextIndex: number | undefined = index;
    const [previousChipKey, nextChipKey] = getChipNavigationKeys(direction);
    const navigationKey = getNavigationKey(event);

    if (event.key === previousChipKey) {
      event.preventDefault();
      nextIndex = index > 0 ? index - 1 : undefined;
    } else if (event.key === nextChipKey) {
      event.preventDefault();
      nextIndex = index < chipsRef.current.length - 1 ? index + 1 : undefined;
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      nextIndex = event.key === 'Home' ? 0 : chipsRef.current.length - 1;
    } else if (event.key === 'Backspace' || event.key === 'Delete') {
      nextIndex = getIndexAfterChipRemoval(index, selectedValue.length);

      stopEvent(event);

      // Commit the removal before focusing so `chipsRef` reflects the remaining chips.
      ReactDOM.flushSync(() => {
        store.context.setIndices({
          activeIndex: null,
          selectedIndex: null,
          type: REASONS.keyboard,
          event: event.nativeEvent,
        });
        store.context.setSelectedValue(
          selectedValue.filter((_: any, i: number) => i !== index),
          createChangeEventDetails(REASONS.none, event.nativeEvent),
        );
      });
    } else if (event.key === 'Enter' || event.key === ' ') {
      stopEvent(event);
      nextIndex = undefined;
    } else if (navigationKey === 'ArrowDown' || navigationKey === 'ArrowUp') {
      stopEvent(event);
      // The input may mount when opening.
      ReactDOM.flushSync(() => {
        store.setOpen(true, createChangeEventDetails(REASONS.listNavigation, event.nativeEvent));
      });
      nextIndex = undefined;
    } else if (
      // Check for printable characters (letters, numbers, symbols)
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      nextIndex = undefined;
    }

    return nextIndex;
  }

  const state: ComboboxChipState = {
    disabled,
    readOnly,
  };

  const element = useRenderElement('div', componentProps, {
    ref: [forwardedRef, ref],
    state,
    props: [
      {
        tabIndex: -1,
        'aria-disabled': disabled || undefined,
        onKeyDown(event) {
          if (disabled || readOnly) {
            return;
          }

          const nextIndex = handleKeyDown(event);

          if (nextIndex === undefined) {
            store.context.inputRef.current?.focus();
          } else {
            chipsRef.current[nextIndex]?.focus();
          }
        },
      },
      componentProps,
    ],
  });

  return <ComboboxChipContext.Provider value={index}>{element}</ComboboxChipContext.Provider>;
});

export interface ComboboxChipState {
  /**
   * Whether the component should ignore user interaction.
   */
  disabled: boolean;
  /**
   * Whether the user should be unable to remove the chip.
   */
  readOnly: boolean;
}

export interface ComboboxChipProps extends BaseUIComponentProps<'div', ComboboxChipState> {}

export namespace ComboboxChip {
  export type State = ComboboxChipState;
  export type Props = ComboboxChipProps;
}
