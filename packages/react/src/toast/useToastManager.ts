'use client';
import * as React from 'react';
import { useToastProviderContext } from './provider/ToastProviderContext';
import type { ToastPositionerProps } from './positioner/ToastPositioner';

/**
 * Returns the array of toasts and methods to manage them.
 * Call it inside `<Toast.Provider>`.
 */
export function useToastManager<Data extends object = any>(): UseToastManagerReturnValue<Data> {
  const store = useToastProviderContext();

  const toasts = store.useState('toasts');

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

/**
 * A toast in the list that `useToastManager()` returns, which `<Toast.Root>` renders.
 */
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
   */
  title?: React.ReactNode;
  /**
   * The type of the toast. Used to conditionally style the toast,
   * including conditionally rendering elements based on the type.
   */
  type?: string | undefined;
  /**
   * The description of the toast.
   */
  description?: React.ReactNode;
  /**
   * How long to wait before closing the toast automatically. Specified in milliseconds.
   * A value of `0` keeps the toast open until it's closed by the user or by your code.
   * When it isn't set, the toast uses the `timeout` prop of `<Toast.Provider>`.
   */
  timeout?: number | undefined;
  /**
   * The priority of the toast.
   * - `'low'`: screen readers announce the toast without interrupting the user.
   * - `'high'`: screen readers announce the toast right away, interrupting the user. They announce its `title` and `description` options, not the content that `<Toast.Root>` renders.
   * @default 'low'
   */
  priority?: 'low' | 'high' | undefined;
  /**
   * The transition status of the toast.
   */
  transitionStatus?: 'starting' | 'ending' | undefined;
  /**
   * A counter that increments each time the toast is updated, including when `add()` is called with its `id`.
   */
  updateKey?: number | undefined;
  /**
   * Whether the toast was limited because the toast limit was exceeded.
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
   * The props of `<Toast.Positioner>`, such as the `anchor` to position the toast against.
   */
  positionerProps?: ToastManagerPositionerProps | undefined;
  /**
   * Custom data for the toast.
   */
  data?: Data | undefined;
}

/**
 * The props that the `positionerProps` option passes to `<Toast.Positioner>`.
 */
export interface ToastManagerPositionerProps extends Omit<
  ToastPositionerProps,
  'anchor' | 'toast'
> {
  /**
   * An element to position the toast against.
   */
  anchor?: Element | null | undefined;
}

/**
 * The toasts and the methods that manage them, as returned by `useToastManager()`.
 */
export interface UseToastManagerReturnValue<Data extends object = any> {
  /**
   * The toasts to render, newest first.
   */
  toasts: ToastObject<Data>[];
  /**
   * Adds a toast and returns its ID.
   * Adding a toast with the ID of an existing toast updates that toast instead.
   */
  add: <T extends Data = Data>(options: ToastManagerAddOptions<T>) => string;
  /**
   * Closes the toast with the given ID, or every toast when no ID is passed.
   */
  close: (toastId?: string) => void;
  /**
   * Updates the toast with the given ID.
   * Accepts the options to change, or a function that receives the current toast and returns them.
   */
  update: <T extends Data = Data>(
    toastId: string,
    options:
      ToastManagerUpdateOptions<T> | ((prevToast: ToastObject<T>) => ToastManagerUpdateOptions<T>),
  ) => void;
  /**
   * Adds a toast that shows the state of a promise: `loading` while it's pending, then `success` or `error`.
   * Returns the promise.
   */
  promise: <Value, T extends Data = Data>(
    promise: Promise<Value>,
    options: ToastManagerPromiseOptions<Value, T>,
  ) => Promise<Value>;
}

/**
 * The options of a toast added with `add()`.
 */
export interface ToastManagerAddOptions<Data extends object> extends Omit<
  ToastObject<Data>,
  'id' | 'animation' | 'height' | 'ref' | 'limited' | 'updateKey'
> {
  /**
   * The unique identifier for the toast. Adding a toast with an existing ID
   * updates it in place and refreshes its auto-dismiss timer.
   */
  id?: string | undefined;
}

/**
 * The options of a toast changed with `update()`.
 */
export interface ToastManagerUpdateOptions<Data extends object> extends Partial<
  Omit<ToastObject<Data>, 'id' | 'ref' | 'height' | 'transitionStatus' | 'limited' | 'updateKey'>
> {}

/**
 * The toasts that `promise()` shows while the promise is pending, after it resolves, and after it rejects.
 */
export interface ToastManagerPromiseOptions<Value, Data extends object> {
  /**
   * The toast to show while the promise is pending: its description, or the options of `add()`.
   */
  loading: string | ToastManagerAddOptions<Data>;
  /**
   * The toast to show when the promise resolves: its description, the options of `update()`, or a function that receives the result and returns either.
   */
  success:
    | string
    | ToastManagerUpdateOptions<Data>
    | ((result: Value) => string | ToastManagerUpdateOptions<Data>);
  /**
   * The toast to show when the promise rejects: its description, the options of `update()`, or a function that receives the error and returns either.
   */
  error:
    | string
    | ToastManagerUpdateOptions<Data>
    | ((error: any) => string | ToastManagerUpdateOptions<Data>);
}
