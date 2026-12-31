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
  if (!c && !d && !e && !a) {
    return copyProps(b);
  }

  // We need to mutably own `merged`.
  let merged = copyProps(a);

  if (b) {
    merged = mergePropsInto(merged, b);
  }
  if (c) {
    merged = mergePropsInto(merged, c);
  }
  if (d) {
    merged = mergePropsInto(merged, d);
  }
  if (e) {
    merged = mergePropsInto(merged, e);
  }

  return merged;
}
/* eslint-enable id-denylist */

/**
 * Merges an arbitrary number of React props using the same logic as {@link mergeProps}.
 * This function accepts an array of props instead of individual arguments.
 *
 * This has slightly lower performance than {@link mergeProps} due to accepting an array
 * instead of a fixed number of arguments. Prefer {@link mergeProps} when merging 5 or
 * fewer prop sets for better performance.
 *
 * @param props Array of props to merge.
 * @returns The merged props.
 * @see mergeProps
 * @public
 */
export function mergePropsN<T extends ElementType>(props: InputProps<T>[]): PropsOf<T> {
  // We need to mutably own `merged`.
  let merged = copyProps(props[0]);

  for (let i = 1; i < props.length; i += 1) {
    merged = mergePropsInto(merged, props[i]);
  }

  return merged as PropsOf<T>;
}

function copyProps<T extends ElementType>(inputProps: InputProps<T>): Record<string, any> {
  if (typeof inputProps === 'function') {
    // Getter-returned handlers intentionally keep their existing semantics.
    return { ...inputProps({} as PropsOf<T>) };
  }

  const copiedProps: Record<string, any> = { ...inputProps };

  // `copiedProps` is our fresh own-object copy, so iterating with `for...in` is safe here.
  // eslint-disable-next-line guard-for-in
  for (const propName in copiedProps) {
    const value = copiedProps[propName];
    if (isEventHandler(propName, value)) {
      copiedProps[propName] = wrapEventHandler(value);
    }
  }

  return copiedProps;
}

/**
 * Merges `inputProps` into `merged`, which is mutated. In case of conflicts, `inputProps` win.
 * With `isComponentProps`, the props that customize a part's element (`render`, `className` and
 * `style`) are left out.
 */
export function mergePropsInto<T extends ElementType>(
  merged: Record<string, any>,
  inputProps: InputProps<T>,
  isComponentProps?: boolean,
): Record<string, any> {
  if (typeof inputProps === 'function') {
    return inputProps(merged as PropsOf<T>);
  }

  for (const propName in inputProps) {
    if (
      isComponentProps &&
      (propName === 'render' || propName === 'className' || propName === 'style')
    ) {
      continue;
    }

    const value = (inputProps as Record<string, any>)[propName];

    switch (propName) {
      case 'style':
        merged.style = mergeObjects(merged.style, value);
        break;
      case 'className':
        merged.className = mergeClassNames(merged.className, value);
        break;
      default:
        merged[propName] = isEventHandler(propName, value)
          ? wrapEventHandler(value, merged[propName])
          : value;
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
