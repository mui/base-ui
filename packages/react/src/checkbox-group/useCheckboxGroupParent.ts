'use client';
import * as React from 'react';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import type { BaseUIChangeEventDetails } from '../internals/createBaseUIEventDetails';
import type { BaseUIEventReasons } from '../internals/reasons';

function hasSameValues(a: readonly string[], b: readonly string[]) {
  return a === b || (a.length === b.length && a.every((v) => b.includes(v)));
}

export function useCheckboxGroupParent(
  params: UseCheckboxGroupParentParameters,
): UseCheckboxGroupParentReturnValue {
  const { allValues = EMPTY_ARRAY, value, onValueChange } = params;

  // The last proposed value and the mixed selection the parent returns to, which the cycle
  // advances from.
  const lastChangeRef = React.useRef<LastChange | null>(null);
  const [changeCommit, forceRender] = React.useState({});

  // How many disabled checkboxes each value has, which the parent leaves unchanged. Children
  // count themselves in a passive effect, which stays connected while Suspense hides them.
  const disabledCountsRef = React.useRef(new Map<string, number>());

  // The ids each value's checkboxes reported, so the parent can name them in `aria-controls`.
  // A `Map` rather than an object: checkbox values are consumer data, and a value like
  // `constructor` would otherwise read straight off `Object.prototype`.
  // Replace only the wrapper to rerender without cloning the growing registry.
  const [childIdsState, setChildIdsState] = React.useState(() => ({
    registry: new Map<string, readonly string[]>(),
  }));

  const checked = value.length === allValues.length;
  const indeterminate = !checked && value.length > 0;

  useIsoLayoutEffect(() => {
    const lastChange = lastChangeRef.current;
    if (lastChange) {
      lastChange.stored ??= value;
    }
  }, [value, changeCommit]);

  const changeValue = useStableCallback(
    (
      nextValue: string[],
      mixed: string[],
      eventDetails: BaseUIChangeEventDetails<BaseUIEventReasons['none' | 'formReset']>,
      from?: string[],
    ) => {
      onValueChange?.(nextValue, eventDetails);

      // Without `allValues` there is no parent cycle to remember a mixed selection for.
      if (!eventDetails.isCanceled && params.allValues !== undefined) {
        lastChangeRef.current = {
          proposed: nextValue,
          // A full selection isn't a mixed one to return to, even once `allValues` grows.
          mixed: mixed.length < allValues.length ? mixed : [],
          from,
        };
        // Commits even when the handler ignores the change, so a later `value` isn't read back
        // as what it stored.
        forceRender({});
      }
    },
  );

  const registerChildId = useStableCallback((childValue: string, childId: string) => {
    const childIds = childIdsState.registry;
    childIds.set(childValue, (childIds.get(childValue) ?? EMPTY_ARRAY).concat(childId));
    setChildIdsState({ registry: childIds });

    return () => {
      const nextIds = (childIds.get(childValue) ?? EMPTY_ARRAY).filter((id) => id !== childId);
      if (nextIds.length === 0) {
        childIds.delete(childValue);
      } else {
        childIds.set(childValue, nextIds);
      }
      setChildIdsState({ registry: childIds });
    };
  });

  const onChildCheckedChange = useStableCallback(
    (
      childValue: string,
      nextChecked: boolean,
      eventDetails: BaseUIChangeEventDetails<BaseUIEventReasons['none' | 'formReset']>,
    ) => {
      const nextValue = nextChecked
        ? [...value, childValue]
        : value.filter((item) => item !== childValue);

      changeValue(nextValue, nextValue, eventDetails);
    },
  );

  const getParentProps: UseCheckboxGroupParentReturnValue['getParentProps'] = React.useCallback(
    (indeterminateProp) => ({
      indeterminate,
      checked,
      // Children report their own rendered id, so a custom `id` survives and no unmounted
      // element is named.
      'aria-controls':
        allValues.flatMap((v) => childIdsState.registry.get(v) ?? EMPTY_ARRAY).join(' ') ||
        undefined,
      onCheckedChange(_, eventDetails) {
        // Restart the cycle from a value set from outside, or from a partial selection only the
        // parent's `indeterminate` prop knows about, as with a nested group.
        let lastChange = lastChangeRef.current;
        if (
          (indeterminateProp && !indeterminate) ||
          !lastChange?.stored ||
          (!hasSameValues(value, lastChange.stored) && !hasSameValues(value, lastChange.proposed))
        ) {
          lastChange = null;
        }
        const mixed = lastChange?.mixed ?? value;
        // Retry a parent change if the handler kept the same selection, even in a new array.
        const proposed =
          lastChange && (!lastChange.from || !hasSameValues(value, lastChange.from))
            ? lastChange.proposed
            : value;

        // Disabled children keep their current state while enabled children cycle through all,
        // none, and the remembered mixed selection.
        const isDisabled = (v: string) => Boolean(disabledCountsRef.current.get(v));
        const proposedSet = new Set(proposed);
        const mixedSet = new Set(mixed);
        const isProposed = (v: string) => proposedSet.has(v);
        const isMixed = (v: string) => mixedSet.has(v);
        const enabled = allValues.filter((v) => !isDisabled(v));

        const allChecked = enabled.every(isProposed);
        const restoreMixed = !allChecked && !enabled.some(isProposed) && enabled.some(isMixed);

        const next = allValues.filter((v) =>
          isDisabled(v) ? value.includes(v) : !allChecked && (!restoreMixed || isMixed(v)),
        );
        // The mixed selection keeps its own order, which a form may compare with the initial value.
        const nextValue = next.length === mixed.length && next.every(isMixed) ? mixed : next;

        changeValue(nextValue, mixed, eventDetails, value);
      },
    }),
    [allValues, changeValue, checked, childIdsState, indeterminate, value],
  );

  return React.useMemo(
    () => ({
      getParentProps,
      onChildCheckedChange,
      registerChildId,
      disabledCountsRef,
      lastChangeRef,
    }),
    [getParentProps, onChildCheckedChange, registerChildId],
  );
}

interface LastChange {
  proposed: string[];
  mixed: string[];
  // The value a parent change was made from.
  from?: string[] | undefined;
  // The value in the commit the change rendered in, which the handler may have transformed.
  stored?: string[] | undefined;
}

export interface UseCheckboxGroupParentParameters {
  allValues?: string[] | undefined;
  value: string[];
  onValueChange?:
    | ((
        value: string[],
        eventDetails: BaseUIChangeEventDetails<BaseUIEventReasons['none' | 'formReset']>,
      ) => void)
    | undefined;
}

export interface UseCheckboxGroupParentReturnValue {
  disabledCountsRef: React.RefObject<Map<string, number>>;
  /**
   * What the parent cycle remembers. Set to `null` to restart the cycle.
   */
  lastChangeRef: React.RefObject<LastChange | null>;
  /**
   * Reports the `id` of the element a child checkbox exposes.
   */
  registerChildId: (value: string, id: string) => () => void;
  /**
   * Reports that a child checkbox was ticked or unticked.
   */
  onChildCheckedChange: (
    value: string,
    checked: boolean,
    eventDetails: BaseUIChangeEventDetails<BaseUIEventReasons['none' | 'formReset']>,
  ) => void;
  getParentProps: (indeterminate: boolean) => {
    indeterminate: boolean;
    checked: boolean;
    'aria-controls': string | undefined;
    onCheckedChange: (
      checked: boolean,
      eventDetails: BaseUIChangeEventDetails<BaseUIEventReasons['none' | 'formReset']>,
    ) => void;
  };
}
