import type * as React from 'react';
import { mergeObjects } from '@base-ui/utils/mergeObjects';
import type { BaseUIEvent, WithBaseUIEvent } from '../internals/types';

type ElementType = React.ElementType;
type PropsOf<T extends React.ElementType> = WithBaseUIEvent<React.ComponentPropsWithRef<T>>;
type InputProps<T extends React.ElementType> =
  PropsOf<T> | ((otherProps: PropsOf<T>) => PropsOf<T>) | undefined;

/* eslint-disable id-denylist */
/**
 * Merges multiple sets of React props. It follows the Object.assign pattern where the rightmost object's fields overwrite
 * the conflicting ones from others. This doesn't apply to event handlers, `className` and `style` props.
 *
 * Event handlers are merged and called in right-to-left order (rightmost handler executes first, leftmost last).
 * For React synthetic events, the rightmost handler can prevent prior (left-positioned) handlers from executing
 * by calling `event.preventBaseUIHandler()`. For non-synthetic events (custom events with primitive/object values),
 * all handlers always execute without prevention capability.
 *
 * The `className` prop is merged by concatenating classes in right-to-left order (rightmost class appears first in the string).
 * The `style` prop is merged with rightmost styles overwriting the prior ones.
 *
 * Props can either be provided as objects or as functions that take the previous props as an argument.
 * The function will receive the merged props up to that point (going from left to right):
 * so in the case of `(obj1, obj2, fn, obj3)`, `fn` will receive the merged props of `obj1` and `obj2`.
 * The function is responsible for chaining event handlers if needed (that is, we don't run the merge logic).
 *
 * Event handlers returned by the functions are not automatically prevented when `preventBaseUIHandler` is called.
 * They must check `event.baseUIHandlerPrevented` themselves and bail out if it's true.
 *
 * @important **`ref` is not merged.**
 * @param a Props object to merge.
 * @param b Props object to merge. The function will overwrite conflicting props from `a`.
 * @param c Props object to merge. The function will overwrite conflicting props from previous parameters.
 * @param d Props object to merge. The function will overwrite conflicting props from previous parameters.
 * @param e Props object to merge. The function will overwrite conflicting props from previous parameters.
 * @returns The merged props.
 * @public
 */
export function mergeProps<T extends ElementType>(
  a: InputProps<T>,
  b: InputProps<T>,
  c: InputProps<T>,
  d: InputProps<T>,
  e: InputProps<T>,
): PropsOf<T>;
export function mergeProps<T extends ElementType>(
  a: InputProps<T>,
  b: InputProps<T>,
  c: InputProps<T>,
  d: InputProps<T>,
): PropsOf<T>;
export function mergeProps<T extends ElementType>(
  a: InputProps<T>,
  b: InputProps<T>,
  c: InputProps<T>,
): PropsOf<T>;
export function mergeProps<T extends ElementType>(a: InputProps<T>, b: InputProps<T>): PropsOf<T>;
export function mergeProps(a: any, b: any, c?: any, d?: any, e?: any) {
  return mergePropsN([a, b, c, d, e]);
}
/* eslint-enable id-denylist */

/**
 * Merges an arbitrary number of React props using the same logic as {@link mergeProps}.
 * This function accepts an array of props instead of individual arguments.
 *
 * @param props Array of props to merge.
 * @returns The merged props.
 * @see mergeProps
 * @public
 */
export function mergePropsN<T extends ElementType>(props: InputProps<T>[]): PropsOf<T> {
  let merged: Record<string, any> | undefined;

  for (let i = 0; i < props.length; i += 1) {
    const inputProps = props[i];
    if (typeof inputProps === 'function') {
      // Getter-returned handlers intentionally keep their existing semantics.
      merged = merged ? inputProps(merged as PropsOf<T>) : { ...inputProps({} as PropsOf<T>) };
    } else if (inputProps) {
      merged = mergeInto(merged, inputProps);
    }
  }

  return (merged ?? {}) as PropsOf<T>;
}

/**
 * Merges `props` into `previous`, which is mutated, or into a new object when there is none.
 */
function mergeInto(previous: Record<string, any> | undefined, props: Record<string, any>) {
  // Copying the first props at once is much faster than adding them one by one.
  const merged = previous ?? { ...props };

  // eslint-disable-next-line guard-for-in
  for (const propName in props) {
    const value = props[propName];

    if (isEventHandler(propName, value)) {
      merged[propName] = wrapEventHandler(value, previous?.[propName]);
    } else if (previous) {
      if (propName === 'style') {
        merged.style = mergeObjects(previous.style, value);
      } else if (propName === 'className') {
        merged.className = mergeClassNames(previous.className, value);
      } else {
        merged[propName] = value;
      }
    }
  }

  return merged;
}

function isEventHandler(key: string, value: unknown) {
  // Only event props (on followed by an uppercase ASCII letter) need a wrapper.
  if (!key.startsWith('on')) {
    return false;
  }

  const code = key.charCodeAt(2);
  return (
    code >= 65 /* A */ &&
    code <= 90 /* Z */ &&
    (typeof value === 'function' || typeof value === 'undefined')
  );
}

function wrapEventHandler(handler: Function | undefined, previousHandler?: Function) {
  if (!handler) {
    return previousHandler;
  }

  return (...args: unknown[]) => {
    const event = args[0];
    const baseUIEvent = isSyntheticEvent(event)
      ? makeEventPreventable(event as BaseUIEvent<typeof event>)
      : null;

    const result = handler(...args);
    if (previousHandler && !baseUIEvent?.baseUIHandlerPrevented) {
      previousHandler(...args);
    }
    return result;
  };
}

export function makeEventPreventable<T extends React.SyntheticEvent>(event: BaseUIEvent<T>) {
  event.preventBaseUIHandler = () => {
    (event.baseUIHandlerPrevented as boolean) = true;
  };

  return event;
}

export function mergeClassNames(
  ourClassName: string | undefined,
  theirClassName: string | undefined,
) {
  if (theirClassName) {
    if (ourClassName) {
      // eslint-disable-next-line prefer-template
      return theirClassName + ' ' + ourClassName;
    }

    return theirClassName;
  }

  return ourClassName;
}

function isSyntheticEvent(event: unknown): event is React.SyntheticEvent {
  return event != null && typeof event === 'object' && 'nativeEvent' in event;
}
