'use client';
import * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useFieldRootContext } from './field-root-context/FieldRootContext';
import { createChangeEventDetails } from './createBaseUIEventDetails';
import type { BaseUIChangeEventDetails } from './createBaseUIEventDetails';
import { REASONS } from './reasons';

export type FormResetEventDetails = BaseUIChangeEventDetails<typeof REASONS.formReset>;

/**
 * Returns a ref that lets a control restore the `value` it first rendered with when its form owner
 * is reset. Attach it, through `useMergedRefs` or `useRenderElement` (which run its cleanup), to
 * each input the control owns, such as every checkbox of a group: one reset runs `onReset` once.
 * Unless the restore is canceled, the surrounding field then returns to its pristine state.
 *
 * `onReset` runs before the browser restores the form's default values, and a trusted click on a
 * reset button lets React commit in between. A hidden input whose `checked` state React controls
 * must keep its `checked` attribute in sync with state so the native restore leaves it unchanged.
 * When uncontrolled, `onReset` returns whether an input is initially checked: reads right after
 * `form.reset()` then see the restored state before React commits.
 * Listeners that cancel the reset after the document has handled it aren't honored.
 */
export function useFormReset<Value>(
  value: Value,
  onReset: (
    initialValue: Value,
    eventDetails: FormResetEventDetails,
    input: HTMLInputElement,
  ) => void | false | ((input: HTMLInputElement) => boolean),
) {
  const { setResetting } = useFieldRootContext();
  const initialValueRef = React.useRef(value);
  const onResetStable = useStableCallback(onReset);

  return React.useMemo(() => {
    let handledEvent: Event | undefined;
    let isInitiallyChecked: ReturnType<typeof onReset>;
    // Listening on the root instead of the form lets React `onReset` handlers cancel the reset
    // first, and follows the input to whichever form owns it when the reset happens.
    return (input: HTMLInputElement) =>
      addEventListener(input.getRootNode(), 'reset', (event) => {
        if (event.defaultPrevented || event.target !== input.form) {
          return;
        }
        if (event !== handledEvent) {
          handledEvent = event;
          const eventDetails = createChangeEventDetails(REASONS.formReset, event);
          isInitiallyChecked = onResetStable(initialValueRef.current, eventDetails, input);
          if (eventDetails.isCanceled) {
            isInitiallyChecked = false;
          } else {
            setResetting(true);
          }
        }
        if (isInitiallyChecked) {
          input.defaultChecked = isInitiallyChecked(input);
        }
      });
  }, [onResetStable, setResetting]);
}
