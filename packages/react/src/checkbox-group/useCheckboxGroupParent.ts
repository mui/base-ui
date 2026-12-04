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

// The last change, unless `value` was set from outside since: it is neither what the handler
// stored for that change nor its proposal, which may still land.
function getLastChange(lastChange: LastChange | null, value: string[]) {
  return lastChange?.stored &&
    (hasSameValues(value, lastChange.stored) || hasSameValues(value, lastChange.proposed))
    ? lastChange
    : null;
}

/**
 * The value a parent click leads to. Disabled children keep their state, and the enabled ones
 * cycle from the last proposal: all on -> all off -> mixed selection -> all on.
 */
function getNextParentValue(
  allValues: readonly string[],
  value: readonly string[],
  proposed: readonly string[],
  mixed: string[],
  disabledStates: Map<string, boolean>,
) {
  const proposedSet = new Set(proposed);
  const mixedSet = new Set(mixed);
  const isProposed = (v: string) => proposedSet.has(v);
  const isMixed = (v: string) => mixedSet.has(v);
  const enabled = allValues.filter((v) => !disabledStates.get(v));

  let isNextChecked = (_: string) => true;
  if (enabled.every(isProposed)) {
    isNextChecked = () => false;
  } else if (!enabled.some(isProposed) && enabled.some(isMixed)) {
    isNextChecked = isMixed;
  }

  const next = allValues.filter((v) =>
    disabledStates.get(v) ? value.includes(v) : isNextChecked(v),
  );
  // The mixed selection keeps its own order, which a form may compare with the initial value.
  return next.length === mixed.length && next.every(isMixed) ? mixed : next;
}

export function useCheckboxGroupParent(
  params: UseCheckboxGroupParentParameters,
): UseCheckboxGroupParentReturnValue {
  const { allValues = EMPTY_ARRAY, value, onValueChange } = params;

  // The last proposed value and the mixed selection the parent returns to, which the cycle
  // advances from.
  const lastChangeRef = React.useRef<LastChange | null>(null);
  const [changeCommit, forceRender] = React.useState({});
  const disabledStatesRef = React.useRef(new Map<string, boolean>());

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
      eventDetails: BaseUIChangeEventDetails<BaseUIEventReasons['none']>,
      from?: string[],
    ) => {
      onValueChange?.(nextValue, eventDetails);

      if (!eventDetails.isCanceled) {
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
        const lastChange =
          indeterminateProp && !indeterminate ? null : getLastChange(lastChangeRef.current, value);
        const mixed = lastChange?.mixed ?? value;
        // Retry a parent change if the handler kept the same selection, even in a new array.
        const proposed =
          lastChange && (!lastChange.from || !hasSameValues(value, lastChange.from))
            ? lastChange.proposed
            : value;

        changeValue(
          getNextParentValue(allValues, value, proposed, mixed, disabledStatesRef.current),
          mixed,
          eventDetails,
          value,
        );
      },
    }),
    [allValues, changeValue, checked, childIdsState, indeterminate, value],
  );

  const getChildProps: UseCheckboxGroupParentReturnValue['getChildProps'] = React.useCallback(
    (childValue: string) => ({
      checked: value.includes(childValue),
      onCheckedChange(nextChecked, eventDetails) {
        const newValue = value.slice();
        if (nextChecked) {
          newValue.push(childValue);
        } else {
          newValue.splice(newValue.indexOf(childValue), 1);
        }

        changeValue(newValue, newValue, eventDetails);
      },
    }),
    [changeValue, value],
  );

  return React.useMemo(
    () => ({
      getParentProps,
      getChildProps,
      registerChildId,
      disabledStatesRef,
    }),
    [getParentProps, getChildProps, registerChildId],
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
        eventDetails: BaseUIChangeEventDetails<BaseUIEventReasons['none']>,
      ) => void)
    | undefined;
}

export interface UseCheckboxGroupParentReturnValue {
  disabledStatesRef: React.RefObject<Map<string, boolean>>;
  /**
   * Reports the `id` of the element a child checkbox exposes.
   */
  registerChildId: (value: string, id: string) => () => void;
  getParentProps: (indeterminate: boolean) => {
    indeterminate: boolean;
    checked: boolean;
    'aria-controls': string | undefined;
    onCheckedChange: (
      checked: boolean,
      eventDetails: BaseUIChangeEventDetails<BaseUIEventReasons['none']>,
    ) => void;
  };
  getChildProps: (value: string) => {
    checked: boolean;
    onCheckedChange: (
      checked: boolean,
      eventDetails: BaseUIChangeEventDetails<BaseUIEventReasons['none']>,
    ) => void;
  };
}
