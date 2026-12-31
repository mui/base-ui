'use client';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useFieldRootContext } from './field-root-context/FieldRootContext';
import { createChangeEventDetails } from './createBaseUIEventDetails';
import type { BaseUIChangeEventDetails } from './createBaseUIEventDetails';
import { NOOP } from './noop';
import { REASONS } from './reasons';

export type FormResetEventDetails = BaseUIChangeEventDetails<typeof REASONS.formReset>;

/**
 * Makes an input follow resets of its form owner. The second argument is the item's own value,
 * passed back to the function `onReset` returns.
 */
export type SubscribeFormReset = (
  inputRef: React.RefObject<HTMLInputElement | null>,
  itemValue?: unknown,
) => () => void;

type OnFormReset = (
  eventDetails: FormResetEventDetails,
  input: HTMLInputElement,
) => void | false | ((input: HTMLInputElement, itemValue: unknown) => boolean);

/**
 * Lets an uncontrolled control restore its default value when its form owner is reset. As in React,
 * the owner of a controlled value decides what a reset does to it. Unless the restore is canceled,
 * the surrounding field then returns to its pristine state.
 *
 * Pass the control's input, or for a group, pass the result to `useFormResetInput` for each of its
 * inputs: one reset runs `onReset` once.
 *
 * `onReset` runs before the browser restores the form's default values, and a trusted click on a
 * reset button lets React commit in between. A hidden input whose `checked` state React controls
 * must keep its `checked` attribute in sync with state so the native restore leaves it unchanged.
 * When it restores a value, `onReset` returns whether an input is checked by default: reads right
 * after `form.reset()` then see the restored state before React commits.
 * Listeners that cancel the reset after the document has handled it aren't honored.
 */
export function useFormReset(
  onReset: OnFormReset,
  inputRef: React.RefObject<HTMLInputElement | null> | false,
): void;
export function useFormReset(onReset: OnFormReset): SubscribeFormReset;
export function useFormReset(
  onReset: OnFormReset,
  inputRef?: React.RefObject<HTMLInputElement | null> | false,
): SubscribeFormReset | void {
  const { resetField } = useFieldRootContext();
  const onResetStable = useStableCallback(onReset);

  const subscribe = React.useMemo<SubscribeFormReset>(() => {
    let handledEvent: Event | undefined;
    let isCheckedByDefault: ReturnType<OnFormReset>;
    // Listening on the root instead of the form lets React `onReset` handlers cancel the reset
    // first, and follows the input to whichever form owns it when the reset happens.
    return (ref, itemValue) => {
      const initialInput = ref.current!;
      return addEventListener(initialInput.getRootNode(), 'reset', (event) => {
        // The ref can be detached, see `useFormResetInput`.
        const input = ref.current || initialInput;
        if (event.defaultPrevented || event.target !== input.form) {
          return;
        }
        if (event !== handledEvent) {
          handledEvent = event;
          const eventDetails = createChangeEventDetails(REASONS.formReset, event);
          // React 17 would otherwise commit the restored value before the field is resetting.
          ReactDOM.unstable_batchedUpdates(() => {
            isCheckedByDefault = onResetStable(eventDetails, input);
            if (eventDetails.isCanceled) {
              isCheckedByDefault = false;
            } else {
              resetField();
            }
          });
        }
        if (isCheckedByDefault) {
          input.defaultChecked = isCheckedByDefault(input, itemValue);
        }
      });
    };
  }, [onResetStable, resetField]);

  useFormResetInput(subscribe, inputRef);
  return subscribe;
}

/**
 * Makes the input follow form resets, either on its own or as part of a group.
 */
export function useFormResetInput(
  subscribe: SubscribeFormReset | false | undefined,
  inputRef: React.RefObject<HTMLInputElement | null> | false | undefined,
  itemValue?: unknown,
) {
  // Subscribing from a ref instead would miss the reset React runs after an action: refs that
  // changed in that commit, such as inline ones, are detached at that point.
  React.useEffect(
    () => (subscribe && inputRef && inputRef.current ? subscribe(inputRef, itemValue) : undefined),
    [subscribe, inputRef, itemValue],
  );
}

/**
 * Same as `useFormResetInput`, for an input that a custom render element can mount later.
 */
export function useFormResetRef(
  subscribe: SubscribeFormReset | false,
  // Keeps the last input, see `useFormResetInput`.
  inputRef: React.RefObject<HTMLInputElement | null>,
) {
  const unsubscribeRef = React.useRef(NOOP);

  const connect = useStableCallback((connected: boolean) => {
    unsubscribeRef.current();
    unsubscribeRef.current =
      connected && subscribe && inputRef.current ? subscribe(inputRef) : NOOP;
  });

  React.useEffect(() => {
    connect(true);
    return () => connect(false);
  }, [subscribe, connect]);

  return React.useCallback(
    (input: HTMLInputElement | null) => {
      if (input && input !== inputRef.current) {
        inputRef.current = input;
        connect(true);
      }
    },
    [inputRef, connect],
  );
}
