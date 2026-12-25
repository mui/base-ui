import type { ToastManagerAddOptions } from '../useToastManager';

export function resolvePromiseOptions<T, Data extends object>(
  options:
    string | ToastManagerAddOptions<Data> | ((result: T) => string | ToastManagerAddOptions<Data>),
  result?: T,
): ToastManagerAddOptions<Data> {
  const resolvedOptions = typeof options === 'function' ? options(result as T) : options;
  return typeof resolvedOptions === 'string' ? { description: resolvedOptions } : resolvedOptions;
}
