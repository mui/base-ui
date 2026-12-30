'use client';
import * as React from 'react';
import { useToastProviderContext } from './provider/ToastProviderContext';
import type { ToastPositionerProps } from './positioner/ToastPositioner';

/**
 * Returns the array of toasts and methods to manage them.
 */
export function useToastManager<Data extends object = any>(): UseToastManagerReturnValue<Data> {
  const store = useToastProviderContext();

  const toasts = store.useField('toasts');

  return React.useMemo(
    () => ({
      toasts,
      add: store.addToast,
      close: store.closeToast,
      update: store.updateToast,
      promise: store.promiseToast,
    }),
    [toasts, store],
  );
}

export interface ToastObject<Data extends object> {
  /**
   * The unique identifier for the toast.
   */
  id: string;
  /**
   * The ref for the toast.
   */
  ref?: React.RefObject<HTMLElement | null> | undefined;
  /**
   * The title of the toast.
   * `<Toast.Title>` shows it unless it has children of its own.
   */
  title?: React.ReactNode;
  /**
   * The type of the toast, such as `'success'` or `'error'`.
   * Use it to style the toast with the `[data-type]` selector, or to render different content for each type.
   * Toasts of type `'loading'` don't close on their own.
   */
  type?: string | undefined;
  /**
   * The description of the toast.
   * `<Toast.Description>` shows it unless it has children of its own.
   */
  description?: React.ReactNode;
  /**
   * How long to wait before the toast closes on its own.
   * Specified in milliseconds.
   * Set it to `0` to keep the toast open until it's closed.
   * Defaults to the `timeout` prop of `<Toast.Provider>`.
   */
  timeout?: number | undefined;
  /**
   * How urgently screen readers announce the toast.
   * - `'low'`: screen readers announce the toast once they finish what they're reading.
   * - `'high'`: screen readers interrupt what they're reading to announce the toast.
   *
   * Screen readers announce a high-priority toast from its `title` and `description` only.
   * They read the rest of the toast when users move focus into the viewport.
   * @default 'low'
   */
  priority?: 'low' | 'high' | undefined;
  /**
   * The transition status of the toast.
   */
  transitionStatus?: 'starting' | 'ending' | undefined;
  /**
   * A counter that increments each time the toast is updated, including when `add()` receives its `id` again.
   */
  updateKey?: number | undefined;
  /**
   * Whether the toast is beyond the `limit` of `<Toast.Provider>`.
   */
  limited?: boolean | undefined;
  /**
   * The height of the toast.
   */
  height?: number | undefined;
  /**
   * Event handler called when the toast is closed.
   */
  onClose?: (() => void) | undefined;
  /**
   * Event handler called when the toast is removed from the list, after any animations complete.
   */
  onRemove?: (() => void) | undefined;
  /**
   * The props of `<Toast.Action>`, such as its `children` and `onClick`.
   */
  actionProps?: React.ComponentPropsWithoutRef<'button'> | undefined;
  /**
   * The props of `<Toast.Positioner>` for an anchored toast, such as its `anchor`.
   */
  positionerProps?: ToastManagerPositionerProps | undefined;
  /**
   * Custom data for the toast.
   */
  data?: Data | undefined;
}

export interface ToastManagerPositionerProps extends Omit<
  ToastPositionerProps,
  'anchor' | 'toast'
> {
  /**
   * An element to position the toast against.
   */
  anchor?: Element | null | undefined;
}

export interface UseToastManagerReturnValue<Data extends object = any> {
  /**
   * The toasts to render, newest first.
   */
  toasts: ToastObject<Data>[];
  /**
   * Adds a toast and returns its ID.
   * When a toast with the same `id` exists, updates it instead.
   */
  add: <T extends Data = Data>(options: ToastManagerAddOptions<T>) => string;
  /**
   * Closes the toast with the given ID, or every toast when called without an ID.
   */
  close: (toastId?: string) => void;
  /**
   * Updates the toast with the given ID.
   * Accepts the new options, or a function that receives the current toast and returns them.
   */
  update: <T extends Data = Data>(
    toastId: string,
    options:
      ToastManagerUpdateOptions<T> | ((prevToast: ToastObject<T>) => ToastManagerUpdateOptions<T>),
  ) => void;
  /**
   * Adds a toast that follows a promise, from its `loading` state to its `success` or `error` state.
   * Returns a promise that settles like the given one.
   */
  promise: <Value, T extends Data = Data>(
    promise: Promise<Value>,
    options: ToastManagerPromiseOptions<Value, T>,
  ) => Promise<Value>;
}

export interface ToastManagerAddOptions<Data extends object> extends Omit<
  ToastObject<Data>,
  'id' | 'transitionStatus' | 'height' | 'ref' | 'limited' | 'updateKey'
> {
  /**
   * The unique identifier for the toast. Adding a toast with an existing ID
   * updates it in place and refreshes its auto-dismiss timer.
   */
  id?: string | undefined;
}

export interface ToastManagerUpdateOptions<Data extends object> extends Partial<
  Omit<ToastObject<Data>, 'id' | 'ref' | 'height' | 'transitionStatus' | 'limited' | 'updateKey'>
> {}

export interface ToastManagerPromiseOptions<Value, Data extends object> {
  /**
   * The toast shown while the promise is pending: a `description` string, or the options of `add()`.
   */
  loading: string | ToastManagerAddOptions<Data>;
  /**
   * The toast shown when the promise resolves: a `description` string, the options of `update()`, or a function that receives the result and returns either.
   */
  success:
    | string
    | ToastManagerUpdateOptions<Data>
    | ((result: Value) => string | ToastManagerUpdateOptions<Data>);
  /**
   * The toast shown when the promise rejects: a `description` string, the options of `update()`, or a function that receives the error and returns either.
   */
  error:
    | string
    | ToastManagerUpdateOptions<Data>
    | ((error: any) => string | ToastManagerUpdateOptions<Data>);
}
