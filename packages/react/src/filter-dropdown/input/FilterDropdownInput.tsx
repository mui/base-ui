'use client';
import * as React from 'react';
import { platform } from '@base-ui/utils/platform';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement, closest } from '@base-ui/utils/shadowDom';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import type { BaseUIComponentProps, HTMLProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useBaseUiId } from '../../internals/useBaseUiId';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import {
  useFilterDropdownItemContext,
  useFilterDropdownRootContext,
  useFilterDropdownValueContext,
} from '../root/FilterDropdownRootContext';
import { refocusOwner, isRefocusingOwner } from '../utils/refocusOwner';
import { getNavigationKey } from '../../utils/popups/event';

const NO_FORM_ID = 'base-ui-filter-input-no-form';

/**
 * @internal
 */
export const FilterDropdownInput = React.forwardRef(function FilterDropdownInput(
  componentProps: FilterDropdownInputHostProps,
  forwardedRef: React.ForwardedRef<HTMLInputElement>,
) {
  const {
    render,
    className,
    style,
    id: idProp,
    disabled,
    activeItemId,
    navigationProps,
    ...elementProps
  } = componentProps;

  // Browsers flag a form field with neither an id nor a name.
  const id = useBaseUiId(idProp);

  const context = useFilterDropdownRootContext();
  const { listRef } = useFilterDropdownItemContext();
  const value = useFilterDropdownValueContext();

  // IME text isn't committed until the composition ends, so filtering waits for it.
  const [composingValue, setComposingValue] = React.useState<string | null>(null);
  const isComposingRef = React.useRef(false);

  const arrowKeyPressedRef = React.useRef(false);
  const previousActiveItemIdRef = React.useRef(activeItemId);

  // An arrow key that steps off the list back to the input only removes `aria-activedescendant`,
  // which Safari VoiceOver doesn't follow: its cursor stays on the option. Focus passing through
  // the popup, whose focus handler hands it straight back, moves the cursor to the input.
  useIsoLayoutEffect(() => {
    const previousActiveItemId = previousActiveItemIdRef.current;
    previousActiveItemIdRef.current = activeItemId;
    const arrowKeyPressed = arrowKeyPressedRef.current;
    arrowKeyPressedRef.current = false;

    const input = context.focusOwnerRef.current;
    if (
      !platform.engine.webkit ||
      !arrowKeyPressed ||
      previousActiveItemId == null ||
      activeItemId != null ||
      input == null ||
      activeElement(ownerDocument(input)) !== input
    ) {
      return;
    }
    closest<HTMLElement>(input.parentNode, '[role="dialog"]')?.focus({ preventScroll: true });
    refocusOwner(input);
  }, [activeItemId, context.focusOwnerRef]);

  function commitValue(nextValue: string, nativeEvent: Event) {
    // The input keeps focus until the popup unmounts. The query is held in place while it
    // animates out, so an edit made then would change the committed value behind it.
    if (!context.open) {
      return;
    }
    const reason = nextValue === '' ? REASONS.inputClear : REASONS.inputChange;
    context.onValueChange(nextValue, createChangeEventDetails(reason, nativeEvent));
  }

  const state: FilterDropdownInputState = {
    highlighted: context.inputFocusVisible && (!context.keyboardModality || activeItemId == null),
  };

  return useRenderElement('input', componentProps, {
    state,
    ref: [forwardedRef, context.focusOwnerRef],
    props: [
      navigationProps,
      {
        id,
        type: 'text',
        disabled: context.disabled || disabled,
        'aria-activedescendant': activeItemId,
        role: 'searchbox',
        inputMode: 'search',
        autoComplete: 'off',
        spellCheck: 'false',
        autoCorrect: 'off',
        autoCapitalize: 'none',
        // The aria-autocomplete 'list' value is only valid with `aria-haspopup` so we depend
        // on the searchbox role to communicate affordance, with an input label as fallback
        // https://w3c.github.io/aria/#aria-autocomplete
        'aria-autocomplete': undefined,
        'aria-controls': context.listId,
        value: composingValue ?? value,
        onCompositionStart(event) {
          // Some Android keyboards treat all typing as one composition.
          if (platform.os.android) {
            return;
          }
          isComposingRef.current = true;
          setComposingValue(event.currentTarget.value);
        },
        onCompositionEnd(event) {
          if (!isComposingRef.current) {
            return;
          }
          isComposingRef.current = false;
          setComposingValue(null);
          commitValue(event.currentTarget.value, event.nativeEvent);
        },
        onChange(event) {
          if (isComposingRef.current) {
            setComposingValue(event.currentTarget.value);
            return;
          }
          commitValue(event.currentTarget.value, event.nativeEvent);
        },
        onKeyDown(event) {
          context.setKeyboardModality(true);
          arrowKeyPressedRef.current = getNavigationKey(event).startsWith('Arrow');
        },
        onPointerDown() {
          context.setKeyboardModality(false);
        },
        onMouseEnter(event) {
          context.setKeyboardModality(false);
          // Take focus so typing filters immediately.
          if (context.open) {
            refocusOwner(event.currentTarget);
          }
        },
        onFocus(event) {
          context.setInputFocusVisible(true);

          // A screen reader that followed `aria-activedescendant` put real focus on the item, so
          // focus returning from an item means the user moved back to the input on purpose and
          // the highlight no longer reflects where they are. The list's own key replay and
          // pointer refocus also pass through here and keep it.
          if (context.autoHighlight === 'always' || isRefocusingOwner()) {
            return;
          }
          const from = event.relatedTarget as HTMLElement | null;
          if (from !== null && listRef.current.includes(from)) {
            context.setActiveIndex(null);
          }
        },
        onBlur() {
          context.setInputFocusVisible(false);
        },
      },
      elementProps,
      {
        // Safari ignores `autocomplete="off"` for contacts AutoFill and guesses from the page whether
        // this is a contact field. A "search" token in the name is the one signal it respects, and it
        // decides when the input first gets focus, so the name is set from the first render.
        name: 'search',
        // The query is UI state, not a form value. A `form` that names no element takes the input
        // out of any surrounding form, so it's never submitted and Enter never submits that form.
        form: NO_FORM_ID,
      },
    ],
  });
});

export interface FilterDropdownInputState {
  /**
   * Whether the input shows its focus ring.
   * Cleared when keyboard navigation highlights an item.
   */
  highlighted: boolean;
}

// The input always renders its own `name` and `form`.
export interface FilterDropdownInputProps extends Omit<
  BaseUIComponentProps<'input', FilterDropdownInputState>,
  'name' | 'form'
> {}

interface FilterDropdownInputHostProps extends FilterDropdownInputProps {
  /**
   * The id of the item the host highlights, which the input points at while it holds focus.
   */
  activeItemId?: string | undefined;
  /**
   * The host's list navigation props. The host routes key presses itself, so these exclude a
   * key handler.
   */
  navigationProps?: HTMLProps | undefined;
}

export namespace FilterDropdownInput {
  export type Props = FilterDropdownInputProps;
  export type State = FilterDropdownInputState;
}
