import { SelectorStore } from '@base-ui/utils/store';
import { generateId } from '@base-ui/utils/generateId';
import { ownerDocument } from '@base-ui/utils/owner';
import { Timeout } from '@base-ui/utils/useTimeout';
import { activeElement, contains, getTarget } from '@base-ui/utils/shadowDom';
import type {
  ToastManagerAddOptions,
  ToastManagerPromiseOptions,
  ToastManagerUpdateOptions,
  ToastObject,
} from './useToastManager';
import { resolvePromiseOptions } from './utils/resolvePromiseOptions';
import { isFocusVisible } from './utils/focusVisible';

function returnFocusTo(element: HTMLElement | null) {
  const doc = ownerDocument(element);
  // `body` can't be focused, so return focus to it by blurring whatever has it.
  if (element === doc.body) {
    (activeElement(doc) as HTMLElement | null)?.blur();
  } else {
    element?.focus({ preventScroll: true });
  }
}

type ToastInternalUpdateOptions<Data extends object> = Partial<
  Omit<ToastObject<Data>, 'id' | 'updateKey'>
>;

/**
 * A toast once it lives in the store. `addToast` is the only way in and it always
 * assigns `updateKey`, so unlike the public `ToastObject` it is never missing.
 */
export type StoredToast<Data extends object = any> = ToastObject<Data> & { updateKey: number };

export type State = {
  toasts: StoredToast[];
  toastMetadata: Map<string, ToastMetadata>;
  hovering: boolean;
  focused: boolean;
  timeout: number;
  limit: number;
  isWindowFocused: boolean;
  viewport: HTMLElement | null;
  prevFocusElement: HTMLElement | null;
};

type ToastMetadata = {
  value: StoredToast;
  domIndex: number;
  visibleIndex: number;
  offsetY: number;
};

type InitialState = Omit<State, 'toastMetadata'>;

function createToastMetadata(toasts: StoredToast[]) {
  const metadata = new Map<string, ToastMetadata>();
  let visibleIndex = 0;
  let offsetY = 0;

  toasts.forEach((toast, toastIndex) => {
    const isEnding = toast.transitionStatus === 'ending';
    metadata.set(toast.id, {
      value: toast,
      domIndex: toastIndex,
      visibleIndex: isEnding ? -1 : visibleIndex,
      offsetY,
    });

    offsetY += toast.height || 0;

    if (!isEnding) {
      visibleIndex += 1;
    }
  });

  return metadata;
}

// Marks the active (non-ending) toasts beyond `limit` as limited. Callers pass
// toasts in newest-first order, so the newest `limit` toasts stay visible and
// the rest are flagged. Returns the same toast reference when its `limited`
// flag is unchanged to avoid unnecessary re-renders.
function applyLimited(toasts: StoredToast[], limit: number): StoredToast[] {
  let activeIndex = 0;
  return toasts.map((toast) => {
    if (toast.transitionStatus === 'ending') {
      return toast;
    }
    const limited = activeIndex >= limit;
    activeIndex += 1;
    return toast.limited === limited ? toast : { ...toast, limited };
  });
}

export const selectors = {
  toast: (state: State, id: string) => state.toastMetadata.get(id)?.value,
  toastIndex: (state: State, id: string) => state.toastMetadata.get(id)?.domIndex ?? -1,
  toastOffsetY: (state: State, id: string) => state.toastMetadata.get(id)?.offsetY ?? 0,
  toastVisibleIndex: (state: State, id: string) => state.toastMetadata.get(id)?.visibleIndex ?? -1,
  expanded: (state: State) => state.hovering || state.focused,
  expandedOrOutOfFocus: (state: State) => state.hovering || state.focused || !state.isWindowFocused,
};

export class ToastStore extends SelectorStore<State, {}, typeof selectors> {
  private timers = new Map<string, TimerInfo>();

  /**
   * The latest pending `promiseToast` call for each toast ID. Earlier calls must not update the
   * toast when they settle, since a newer toast is using the ID.
   */
  private promiseOwners = new Map<string, object>();

  private areTimersPaused = false;

  /**
   * Whether the provider's effects are torn down, e.g. while it's inside a hidden `<Activity>`.
   * Timers don't run while suspended, independently of the hover/focus pause in `areTimersPaused`.
   */
  private areTimersSuspended = false;

  /**
   * The element that held focus before a pointer press moved it into the viewport.
   * Kept out of `State` because `prevFocusElement` renders the F6 focus guards.
   */
  private pointerFocusOrigin: HTMLElement | null = null;

  constructor(initialState: InitialState) {
    super(
      {
        ...initialState,
        toastMetadata: createToastMetadata(initialState.toasts),
      },
      {},
      selectors,
    );
  }

  setViewport = (viewport: HTMLElement | null) => {
    this.set('viewport', viewport);
  };

  syncProviderProps(timeout: number, limit: number) {
    const updates = { timeout, limit } as Pick<
      State,
      'timeout' | 'limit' | 'toasts' | 'toastMetadata'
    >;

    if (this.state.limit !== limit) {
      const newToasts = applyLimited(this.state.toasts, limit);
      updates.toasts = newToasts;
      updates.toastMetadata = createToastMetadata(newToasts);
    }

    this.update(updates);
  }

  disposeEffect = () => {
    // The cleanup also runs while a hidden `<Activity>` keeps the store alive, so when the effect
    // runs again, resume the timers with their remaining time unless an interaction pauses them.
    if (this.areTimersSuspended) {
      this.areTimersSuspended = false;
      if (!this.areTimersPaused) {
        this.startTimers();
      }
    }

    return () => {
      this.areTimersSuspended = true;
      this.stopTimers();
    };
  };

  removeToast(toastId: string, skipOnRemove: boolean = false) {
    const index = selectors.toastIndex(this.state, toastId);
    if (index === -1) {
      return;
    }

    const toast = this.state.toasts[index];
    this.setToasts(this.state.toasts.filter((_, toastIndex) => toastIndex !== index));

    if (!skipOnRemove) {
      toast.onRemove?.();
    }
  }

  addToast = <Data extends object>(
    toast: ToastManagerAddOptions<Data> & Pick<ToastObject<Data>, 'transitionStatus'>,
  ): string => {
    const { timeout, limit } = this.state;
    const id = toast.id || generateId('toast');

    const existingToast = toast.id ? selectors.toast(this.state, id) : undefined;

    if (existingToast) {
      if (existingToast.transitionStatus !== 'ending') {
        const { id: ignoredId, transitionStatus: ignoredTransitionStatus, ...updates } = toast;
        this.updateToastInternal(id, updates, true, true);
        // Without a new type this is a progress update, so the toast keeps waiting for its promise.
        if (Object.hasOwn(updates, 'type') && updates.type !== 'loading') {
          this.promiseOwners.delete(id);
        }
        return id;
      }
      this.removeToast(id, true);
    }

    this.promiseOwners.delete(id);

    const toastToAdd: StoredToast<Data> = {
      ...toast,
      id,
      updateKey: 0,
      transitionStatus: 'starting',
    };

    this.setToasts(applyLimited([toastToAdd, ...this.state.toasts], limit));

    const duration = toastToAdd.timeout ?? timeout;
    if (toastToAdd.type !== 'loading' && duration > 0) {
      this.scheduleTimer(id, duration);
    }

    if (selectors.expandedOrOutOfFocus(this.state)) {
      this.pauseTimers();
    }

    return id;
  };

  updateToast = <Data extends object>(
    id: string,
    updates:
      | ToastManagerUpdateOptions<Data>
      | ((prevToast: ToastObject<Data>) => ToastManagerUpdateOptions<Data>),
  ) => {
    const prevToast = selectors.toast(this.state, id);
    // Never run the updater for an update the store is going to ignore.
    if (!prevToast || prevToast.transitionStatus === 'ending') {
      return;
    }

    // The updater may have called back into the store, so the internal update
    // reads the current state again.
    this.updateToastInternal(
      id,
      typeof updates === 'function' ? updates(prevToast) : updates,
      false,
      true,
    );
  };

  updateToastInternal = <Data extends object>(
    id: string,
    updates: ToastInternalUpdateOptions<Data>,
    resetTimer: boolean = false,
    markUpdated: boolean = false,
  ) => {
    const { timeout, toasts } = this.state;
    const prevToast = selectors.toast(this.state, id);
    // Ignore updates for toasts that are already closing.
    // This prevents races where async updates (e.g. promise success/error)
    // can block a dismissal from completing.
    if (!prevToast || prevToast.transitionStatus === 'ending') {
      return;
    }

    const nextToast: StoredToast<Data> = {
      ...prevToast,
      ...updates,
      ...(markUpdated && {
        updateKey: prevToast.updateKey + 1,
      }),
    };

    this.setToasts(toasts.map((toast) => (toast.id === id ? nextToast : toast)));

    const nextTimeout = nextToast.timeout ?? timeout;

    const shouldHaveTimer =
      nextToast.transitionStatus !== 'ending' && nextToast.type !== 'loading' && nextTimeout > 0;

    const hasTimer = this.timers.has(id);

    if (!shouldHaveTimer && hasTimer) {
      this.clearTimer(id);
      return;
    }

    // Schedule or reschedule timer if needed. The timeout can only differ from the
    // previous one when the update carries its own `timeout`.
    if (
      shouldHaveTimer &&
      (!hasTimer || Object.hasOwn(updates, 'timeout') || prevToast.type === 'loading' || resetTimer)
    ) {
      this.clearTimer(id);

      this.scheduleTimer(id, nextTimeout);

      if (selectors.expandedOrOutOfFocus(this.state)) {
        this.pauseTimers();
      }
    }
  };

  closeToast = (toastId?: string) => {
    const { limit, toasts } = this.state;
    const isClosing = (toast: StoredToast) => toastId === undefined || toast.id === toastId;

    if (toastId === undefined) {
      this.clearTimers();
    } else if (selectors.toast(this.state, toastId)) {
      this.clearTimer(toastId);
    } else {
      return;
    }

    const newToasts = applyLimited(
      toasts.map((toast) =>
        isClosing(toast) ? { ...toast, transitionStatus: 'ending' as const, height: 0 } : toast,
      ),
      limit,
    );
    this.setToasts(newToasts, !newToasts.some((toast) => toast.transitionStatus !== 'ending'));

    toasts.forEach((toast) => {
      if (isClosing(toast) && toast.transitionStatus !== 'ending') {
        toast.onClose?.();
      }
    });

    this.handleFocusManagement(toastId);
  };

  promiseToast = <Value, Data extends object>(
    promiseValue: Promise<Value>,
    options: ToastManagerPromiseOptions<Value, Data>,
  ): Promise<Value> => {
    // Create a loading toast (which does not auto-dismiss).
    const loadingOptions = resolvePromiseOptions(options.loading);
    const id = this.addToast({
      ...loadingOptions,
      type: 'loading',
    });
    const owner = {};
    this.promiseOwners.set(id, owner);

    const settle = (type: 'success' | 'error', value: any) => {
      const settledOptions = resolvePromiseOptions(options[type], value);
      const updates = { ...settledOptions, type, timeout: settledOptions.timeout };
      // Release the ID only once the options resolved: if they throw, the error state still needs it.
      if (this.promiseOwners.get(id) === owner) {
        this.promiseOwners.delete(id);
        this.updateToast(id, updates);
      }
    };

    const handledPromise = promiseValue
      .then((result: Value) => {
        settle('success', result);
        return result;
      })
      .catch((error) => {
        settle('error', error);
        return Promise.reject(error);
      });

    // Private API used exclusively by `Manager` to handoff the promise
    // back to the manager after it's handled here.
    if (Object.hasOwn(options, 'setPromise')) {
      (options as any).setPromise(handledPromise);
    }

    return handledPromise;
  };

  pauseTimers() {
    if (this.areTimersPaused) {
      return;
    }
    this.areTimersPaused = true;
    this.stopTimers();
  }

  resumeTimers() {
    if (!this.areTimersPaused) {
      return;
    }
    this.areTimersPaused = false;
    if (!this.areTimersSuspended) {
      this.startTimers();
    }
  }

  private stopTimers() {
    this.timers.forEach((timer) => {
      // Timers added while stopped never ran, and stopped timers already
      // recorded their remaining time, so leave both alone.
      if (timer.timeout.isStarted()) {
        timer.timeout.clear();
        // `start` is stamped on every resume, so subtracting from `remaining`
        // (rather than from the original delay) keeps repeated pause/resume
        // cycles from handing the toast extra time.
        timer.remaining = Math.max(timer.remaining - (Date.now() - timer.start), 0);
      }
    });
  }

  private startTimer = (timer: TimerInfo, id: string) => {
    timer.remaining = timer.remaining > 0 ? timer.remaining : timer.delay;
    timer.timeout.start(timer.remaining, () => {
      this.clearTimer(id);
      this.closeToast(id);
    });
    timer.start = Date.now();
  };

  private startTimers() {
    this.timers.forEach(this.startTimer);
  }

  restoreFocusToPrevElement() {
    returnFocusTo(this.state.prevFocusElement);
    const restored = !contains(
      this.state.viewport,
      activeElement(ownerDocument(this.state.viewport)),
    );
    // Clear the F6 origin so later visits don't restore stale focus. Keep it if focus couldn't
    // leave: clearing it unmounts the focus guards, and a focused guard would drop focus without
    // a blur, leaving the viewport `focused`.
    if (restored) {
      this.set('prevFocusElement', null);
    }
    return restored;
  }

  /**
   * Remembers where focus was before a pointer press inside the viewport, so closing the toast
   * that took focus can put it back. Call it before the browser moves focus (on `pointerdown`).
   */
  recordPointerFocusOrigin() {
    const viewport = this.state.viewport;
    const activeEl = activeElement(ownerDocument(viewport)) as HTMLElement | null;

    if (!contains(viewport, activeEl)) {
      this.pointerFocusOrigin = activeEl;
    } else if (isFocusVisible(activeEl)) {
      // Focus is already inside through the keyboard, so an earlier pointer origin is stale.
      this.pointerFocusOrigin = null;
    }
  }

  handleDocumentPointerDown = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') {
      return;
    }

    const target = getTarget(event) as Element | null;
    if (contains(this.state.viewport, target)) {
      return;
    }

    // This is explicit touch activity outside the viewport, so the paused
    // interaction state should end even if the window focus state is unchanged.
    this.resumeTimers();
    this.update({ hovering: false, focused: false });
  };

  private scheduleTimer(id: string, delay: number) {
    const timer = { timeout: Timeout.create(), start: 0, delay, remaining: delay };
    this.timers.set(id, timer);

    if (!this.areTimersSuspended && !selectors.expandedOrOutOfFocus(this.state)) {
      this.startTimer(timer, id);
    }
  }

  private clearTimers() {
    this.timers.forEach((timer) => {
      timer.timeout.clear();
    });
    this.timers.clear();
    this.areTimersPaused = false;
  }

  private clearTimer(id: string) {
    this.timers.get(id)?.timeout.clear();
    this.timers.delete(id);

    if (this.timers.size === 0) {
      // No timers remain to keep paused; clear the flag so a fresh toast's
      // running timer can be paused again on hover/focus.
      this.areTimersPaused = false;
    }
  }

  private setToasts(newToasts: StoredToast[], clearInteraction: boolean = newToasts.length === 0) {
    const updates = {
      toasts: newToasts,
      toastMetadata: createToastMetadata(newToasts),
    } as Pick<State, 'toasts' | 'toastMetadata' | 'hovering' | 'focused'>;

    if (clearInteraction) {
      updates.hovering = false;
      updates.focused = false;
    }

    this.update(updates);
  }

  private handleFocusManagement(toastId: string | undefined) {
    const { toasts, viewport } = this.state;
    const activeEl = activeElement(ownerDocument(viewport));
    // `contains` is `false` without a viewport.
    if (!contains(viewport, activeEl)) {
      return;
    }

    if (!isFocusVisible(activeEl)) {
      // A pointer press focused a toast (or one of its buttons). When that toast is the one
      // closing, return focus to where it was before the press instead of letting it fall to
      // `<body>` on unmount. Closing another toast leaves it where it is.
      const closingElement =
        toastId === undefined
          ? this.state.viewport
          : selectors.toast(this.state, toastId)?.ref?.current;

      if (contains(closingElement, activeEl)) {
        const origin = this.pointerFocusOrigin;
        this.pointerFocusOrigin = null;
        if (origin) {
          returnFocusTo(origin);
        } else {
          // The toast was reached with F6 first, so the F6 origin is the place to return to.
          this.restoreFocusToPrevElement();
        }
      }
      return;
    }

    if (toastId === undefined) {
      this.restoreFocusToPrevElement();
      return;
    }

    const currentIndex = selectors.toastIndex(this.state, toastId);

    // A toast that was `limited` stays `inert` until React commits, so it can't take focus yet.
    const scan = (from: number, step: number) => {
      for (let index = from; index >= 0 && index < toasts.length; index += step) {
        const element = toasts[index].ref?.current;
        if (toasts[index].transitionStatus !== 'ending' && element && !element.inert) {
          return element;
        }
      }
      return null;
    };

    // Try to find the next toast that can hold focus, then fall back to the previous one.
    const nextElement = scan(currentIndex + 1, 1) ?? scan(currentIndex - 1, -1);

    if (nextElement) {
      nextElement.focus();
    } else {
      this.restoreFocusToPrevElement();
    }
  }
}

interface TimerInfo {
  timeout: Timeout;
  /** Timestamp of the last time the timeout started running. */
  start: number;
  /** Full timeout duration, used to restart a timer that elapsed while throttled. */
  delay: number;
  /** Time left before the toast auto-dismisses, excluding any paused time. */
  remaining: number;
}
