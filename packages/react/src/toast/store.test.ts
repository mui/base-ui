import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastStore, selectors } from './store';
import type { ToastObject } from './useToastManager';

function createStore(toasts: ToastObject<any>[]) {
  return new ToastStore({
    // Mirrors `addToast`, which always stamps an `updateKey` on the way in.
    toasts: toasts.map((toast) => ({ updateKey: 0, ...toast })),
    timeout: 0,
    limit: 3,
    hovering: false,
    focused: false,
    isWindowFocused: true,
    viewport: null,
    prevFocusElement: null,
  });
}

function createDeferred() {
  let resolve!: (value: string) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<string>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
}

function expectToastMetadataToMatchToasts(store: ToastStore) {
  let visibleIndex = 0;
  let offsetY = 0;

  store.state.toasts.forEach((toast, index) => {
    const isEnding = toast.transitionStatus === 'ending';

    expect(selectors.toast(store.state, toast.id)).toBe(toast);
    expect(selectors.toastIndex(store.state, toast.id)).toBe(index);
    expect(selectors.toastOffsetY(store.state, toast.id)).toBe(offsetY);
    expect(selectors.toastVisibleIndex(store.state, toast.id)).toBe(isEnding ? -1 : visibleIndex);

    offsetY += toast.height || 0;

    if (!isEnding) {
      visibleIndex += 1;
    }
  });
}

describe('ToastStore', () => {
  it('keeps toast metadata synchronized after mutations', () => {
    const store = createStore([
      { id: 'newest', height: 30 },
      { id: 'middle', height: 40 },
      { id: 'oldest', height: 50 },
    ]);

    expectToastMetadataToMatchToasts(store);

    store.updateToastInternal('middle', { height: 45 });

    expectToastMetadataToMatchToasts(store);

    store.closeToast('middle');

    expectToastMetadataToMatchToasts(store);
    expect(selectors.toast(store.state, 'middle')?.transitionStatus).toBe('ending');

    store.removeToast('middle', true);

    expectToastMetadataToMatchToasts(store);

    store.addToast({ id: 'front', title: 'Front', timeout: 0 });

    expectToastMetadataToMatchToasts(store);
  });

  it('ignores height recalculations while a toast is transitioning out', () => {
    const store = createStore([{ id: 'a', height: 40 }]);

    store.closeToast('a');
    expect(selectors.toast(store.state, 'a')?.transitionStatus).toBe('ending');

    // Mirrors the write `recalculateHeight` makes when a content observer fires:
    // it always includes `transitionStatus: undefined`. The ending toast must stay
    // ending so `useOpenChangeComplete` still removes it.
    store.updateToastInternal('a', { height: 80, transitionStatus: undefined });

    const toast = selectors.toast(store.state, 'a');
    expect(toast?.transitionStatus).toBe('ending');
    expect(toast?.height).toBe(0);

    store.removeToast('a', true);
    expect(selectors.toast(store.state, 'a')).toBe(undefined);
  });

  it('ignores mutations that target an unknown toast', () => {
    const store = createStore([{ id: 'a' }]);
    const toastsBefore = store.state.toasts;

    store.removeToast('missing');
    store.closeToast('missing');
    store.updateToast('missing', { title: 'nope' });

    expect(store.state.toasts).toBe(toastsBefore);
    expect(selectors.toast(store.state, 'a')?.transitionStatus).toBe(undefined);
  });

  it('replaces custom data wholesale when updating a toast', () => {
    const store = createStore([{ id: 'a', data: { name: 'Draft', count: 1 } }]);

    const nextData = { count: 2 };
    store.updateToast('a', { data: nextData });
    expect(selectors.toast(store.state, 'a')?.data).toBe(nextData);

    store.updateToast('a', { title: 'Saved' });
    expect(selectors.toast(store.state, 'a')?.data).toBe(nextData);

    store.updateToast('a', { data: undefined });
    expect(selectors.toast(store.state, 'a')?.data).toBe(undefined);
  });

  it('derives the update from the current toast when given a function', () => {
    const store = createStore([{ id: 'a', title: 'Draft', data: { name: 'Draft', count: 1 } }]);

    store.updateToast('a', (prevToast) => ({
      title: `${prevToast.title} (saved)`,
      data: { ...prevToast.data, count: 2 },
    }));
    const toast = selectors.toast(store.state, 'a');
    expect(toast?.title).toBe('Draft (saved)');
    expect(toast?.data).toEqual({ name: 'Draft', count: 2 });
    expect(toast?.updateKey).toBe(1);
  });

  it('passes a toast without custom data to the updater', () => {
    const store = createStore([{ id: 'a' }]);
    const updater = vi.fn((_prevToast: ToastObject<any>) => ({ data: { name: 'Draft' } }));

    store.updateToast('a', updater);
    expect(updater).toHaveBeenCalledTimes(1);
    const prevToast = updater.mock.calls[0]?.[0];
    expect(prevToast?.id).toBe('a');
    expect(prevToast?.data).toBe(undefined);
    expect(selectors.toast(store.state, 'a')?.data).toEqual({ name: 'Draft' });
  });

  it('stores a function passed as custom data instead of calling it', () => {
    const store = createStore([{ id: 'a', data: () => 'first' }]);
    const nextValue = () => 'second';

    store.updateToast('a', { data: nextValue });
    expect(selectors.toast(store.state, 'a')?.data).toBe(nextValue);
  });

  it('does not call the updater for a missing or ending toast', () => {
    const store = createStore([{ id: 'a', data: { name: 'Draft' } }]);
    store.closeToast('a');
    expect(selectors.toast(store.state, 'a')?.transitionStatus).toBe('ending');

    const updater = vi.fn(() => ({}));
    store.updateToast('a', updater);
    store.updateToast('missing', updater);
    expect(updater).not.toHaveBeenCalled();
    expect(selectors.toast(store.state, 'a')?.data).toEqual({ name: 'Draft' });
  });

  it('keeps a toast added from inside an updater', () => {
    const store = createStore([{ id: 'a', data: { count: 1 } }]);

    store.updateToast('a', () => {
      store.addToast({ id: 'b' });
      return { data: { count: 2 } };
    });
    expect(store.state.toasts.map((toast) => toast.id)).toEqual(['b', 'a']);
    expect(selectors.toast(store.state, 'a')?.data).toEqual({ count: 2 });
    expectToastMetadataToMatchToasts(store);
  });

  it('keeps a toast closed from inside its updater closed', () => {
    const store = createStore([{ id: 'a', data: { count: 1 } }]);

    store.updateToast('a', () => {
      store.closeToast('a');
      return { data: { count: 2 } };
    });
    expect(selectors.toast(store.state, 'a')?.transitionStatus).toBe('ending');
    expect(selectors.toast(store.state, 'a')?.data).toEqual({ count: 1 });
  });

  it('stores a function as the value when re-adding a toast under an existing id', () => {
    const store = createStore([]);
    const value = () => 'first';
    const nextValue = () => 'second';

    store.addToast({ id: 'a', data: value });
    store.addToast({ id: 'a', data: nextValue });
    expect(selectors.toast(store.state, 'a')?.data).toBe(nextValue);
  });

  it('replaces custom data when re-adding a toast under an existing id', () => {
    const store = createStore([]);

    store.addToast({ id: 'a', data: { status: 'error', errorCode: 42 } });
    store.addToast({ id: 'a', data: { status: 'ok' } });
    expect(selectors.toast(store.state, 'a')?.data).toEqual({ status: 'ok' });

    store.addToast({ id: 'a', title: 'Still uploading' });
    expect(selectors.toast(store.state, 'a')?.data).toEqual({ status: 'ok' });
  });

  it('uses the loading id to update an existing toast while the promise is pending', async () => {
    const store = createStore([{ id: 'custom-id', title: 'Previous' }]);
    let resolvePromise: (value: string) => void = () => {
      throw new Error('Promise resolver should be assigned before resolving.');
    };
    const promise = new Promise<string>((resolve) => {
      resolvePromise = resolve;
    });

    expect(selectors.toast(store.state, 'custom-id')?.title).toBe('Previous');

    const pending = store.promiseToast(promise, {
      loading: { id: 'custom-id', title: 'Saving' },
      success: { title: 'Saved' },
      error: 'Failed',
    });

    expect(store.state.toasts).toHaveLength(1);
    expect(selectors.toast(store.state, 'custom-id')).toMatchObject({
      title: 'Saving',
      type: 'loading',
    });

    store.updateToast('custom-id', { title: 'Still saving' });

    expect(selectors.toast(store.state, 'custom-id')?.title).toBe('Still saving');

    resolvePromise('done');
    await pending;

    expect(selectors.toast(store.state, 'custom-id')).toMatchObject({
      title: 'Saved',
      type: 'success',
    });
  });

  describe('promise toasts sharing an id', () => {
    function startPromise(store: ToastStore, label: string) {
      const { promise, resolve, reject } = createDeferred();
      const handled = store.promiseToast(promise, {
        loading: { id: 'save', description: `${label} loading` },
        success: `${label} success`,
        error: `${label} error`,
      });
      return { handled, resolve, reject };
    }

    function getSaveToast(store: ToastStore) {
      const toast = selectors.toast(store.state, 'save');
      return toast && { type: toast.type, description: toast.description };
    }

    it('ignores an older promise that settles after a newer one', async () => {
      const store = createStore([]);
      const older = startPromise(store, 'older');
      const newer = startPromise(store, 'newer');

      newer.resolve('b');
      await newer.handled;
      older.resolve('a');

      await expect(older.handled).resolves.toBe('a');
      expect(getSaveToast(store)).toEqual({ type: 'success', description: 'newer success' });
    });

    it('keeps the newer promise loading when an older one settles first', async () => {
      const store = createStore([]);
      const older = startPromise(store, 'older');
      const newer = startPromise(store, 'newer');

      older.reject(new Error('a'));
      await expect(older.handled).rejects.toThrow('a');
      expect(getSaveToast(store)).toEqual({ type: 'loading', description: 'newer loading' });

      newer.resolve('b');
      await newer.handled;
      expect(getSaveToast(store)).toEqual({ type: 'success', description: 'newer success' });
    });

    it('uses the latest options when the same promise is passed twice', async () => {
      const store = createStore([]);
      const { promise, resolve } = createDeferred();
      const options = { loading: { id: 'save' }, error: 'error' };
      const first = store.promiseToast(promise, { ...options, success: 'first' });
      const second = store.promiseToast(promise, { ...options, success: 'second' });

      resolve('a');
      await Promise.all([first, second]);

      expect(getSaveToast(store)).toEqual({ type: 'success', description: 'second' });
    });

    it.each([
      ['still closing', false],
      ['already removed', true],
    ])('ignores the promise of a toast replaced when it was %s', async (_, removed) => {
      const store = createStore([]);
      const older = startPromise(store, 'older');

      store.closeToast('save');
      if (removed) {
        store.removeToast('save');
      }
      store.addToast({ id: 'save', type: 'info', description: 'replacement' });

      older.resolve('a');
      await older.handled;

      expect(getSaveToast(store)).toEqual({ type: 'info', description: 'replacement' });
    });

    it('ignores the promise after its toast is re-added with another type', async () => {
      const store = createStore([]);
      const older = startPromise(store, 'older');

      store.addToast({ id: 'save', type: 'warning', description: 'offline' });
      older.reject(new Error('a'));

      await expect(older.handled).rejects.toThrow('a');
      expect(getSaveToast(store)).toEqual({ type: 'warning', description: 'offline' });
    });

    it('settles a toast that was re-added without a type after an update changed it', async () => {
      const store = createStore([]);
      const current = startPromise(store, 'current');

      store.updateToast('save', { type: 'progress' });
      store.addToast({ id: 'save', description: '50%' });
      expect(getSaveToast(store)).toEqual({ type: 'progress', description: '50%' });

      current.resolve('a');
      await current.handled;

      expect(getSaveToast(store)).toEqual({ type: 'success', description: 'current success' });
    });

    it('settles a toast that was re-added while still loading', async () => {
      const store = createStore([]);
      const current = startPromise(store, 'current');

      store.addToast({ id: 'save', description: '50%' });
      expect(getSaveToast(store)).toEqual({ type: 'loading', description: '50%' });

      current.resolve('a');
      await current.handled;

      expect(getSaveToast(store)).toEqual({ type: 'success', description: 'current success' });
    });
  });

  it.each([
    [
      'throws',
      () => {
        throw new Error('success failed');
      },
    ],
    // Not allowed by the types, but easy to hit from JavaScript.
    ['returns nothing', () => undefined as any],
  ])('shows the error state when the success function %s', async (_, success) => {
    const store = createStore([]);
    const pending = store.promiseToast(Promise.resolve('done'), {
      loading: 'Saving',
      success,
      error: 'Failed',
    });

    await expect(pending).rejects.toThrow();

    expect(store.state.toasts[0]).toMatchObject({ type: 'error', description: 'Failed' });
  });

  it('stores a function passed as custom data on a promise toast', async () => {
    const store = createStore([]);
    const loadingValue = () => 'loading';
    const successValue = () => 'done';

    const pending = store.promiseToast(Promise.resolve('done'), {
      loading: { title: 'Saving', data: loadingValue },
      success: { title: 'Saved', data: successValue },
      error: 'Failed',
    });
    expect(store.state.toasts[0]?.data).toBe(loadingValue);

    await pending;
    expect(store.state.toasts[0]?.data).toBe(successValue);
  });

  it('does not invoke onRemove for a toast that is no longer in the store', () => {
    const onRemove = vi.fn();
    const store = createStore([{ id: 'a', onRemove }]);

    store.removeToast('a');
    expect(onRemove).toHaveBeenCalledTimes(1);

    // Removing again must be a no-op rather than firing the callback a second time.
    store.removeToast('a');
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it.each([
    { name: 'a different id', newId: 'b' },
    { name: 'the same id', newId: 'a' },
  ])('keeps a toast added from onRemove with $name', ({ newId }) => {
    const store = createStore([]);
    store.addToast({
      id: 'a',
      title: 'Original',
      onRemove: () => {
        store.addToast({ id: newId, title: 'Replacement' });
      },
    });
    store.closeToast('a');

    store.removeToast('a');

    expect(store.state.toasts).toMatchObject([{ id: newId, title: 'Replacement' }]);
  });

  describe('limit', () => {
    it('recomputes limited flags when the limit changes', () => {
      // Ordered newest-first, matching how `addToast` prepends.
      const store = createStore([{ id: 'c' }, { id: 'b' }, { id: 'a' }]);

      store.syncProviderProps(0, 1);
      expect(selectors.toast(store.state, 'c')?.limited).toBe(false);
      expect(selectors.toast(store.state, 'b')?.limited).toBe(true);
      expect(selectors.toast(store.state, 'a')?.limited).toBe(true);

      store.syncProviderProps(0, 3);
      expect(selectors.toast(store.state, 'c')?.limited).toBe(false);
      expect(selectors.toast(store.state, 'b')?.limited).toBe(false);
      expect(selectors.toast(store.state, 'a')?.limited).toBe(false);
    });
  });

  describe('timer pausing', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('re-pauses timers after the last toast is closed and a new one is added', () => {
      vi.useFakeTimers();
      const store = createStore([]);

      // Add a toast with a running timer, then pause it (as a hover would).
      store.addToast({ title: 'a', timeout: 100 });
      store.pauseTimers();

      // Closing the last toast must clear the internal "paused" flag, otherwise
      // the next toast's timer can never be paused again.
      store.closeToast(store.state.toasts[0].id);

      store.addToast({ title: 'b', timeout: 100 });
      const newToastId = store.state.toasts[0].id;

      // Hovering again should pause the new toast's timer.
      store.pauseTimers();
      vi.advanceTimersByTime(200);

      expect(selectors.toast(store.state, newToastId)?.transitionStatus).not.toBe('ending');
    });

    it('re-pauses timers after all toasts are closed and a new one is added', () => {
      vi.useFakeTimers();
      const store = createStore([]);

      store.addToast({ id: 'a', title: 'a', timeout: 100 });
      store.addToast({ id: 'b', title: 'b', timeout: 100 });
      store.pauseTimers();

      store.closeToast();

      store.addToast({ id: 'c', title: 'c', timeout: 100 });
      store.pauseTimers();
      vi.advanceTimersByTime(200);

      expect(selectors.toast(store.state, 'c')?.transitionStatus).not.toBe('ending');
    });

    it('re-pauses timers after the last active toast closes while ending toasts remain', () => {
      vi.useFakeTimers();
      const store = createStore([]);

      store.addToast({ id: 'a', title: 'a', timeout: 100 });
      store.addToast({ id: 'b', title: 'b', timeout: 100 });
      store.pauseTimers();

      store.closeToast('b');
      store.closeToast('a');

      store.addToast({ id: 'c', title: 'c', timeout: 100 });
      store.pauseTimers();
      vi.advanceTimersByTime(200);

      expect(selectors.toast(store.state, 'c')?.transitionStatus).not.toBe('ending');
    });

    it('re-pauses timers after the last timed toast closes while untimed toasts remain', () => {
      vi.useFakeTimers();
      const store = createStore([]);

      store.addToast({ id: 'loading', title: 'loading', type: 'loading' });
      store.addToast({ id: 'timed', title: 'timed', timeout: 100 });
      store.pauseTimers();

      store.closeToast('timed');

      store.addToast({ id: 'c', title: 'c', timeout: 100 });
      store.pauseTimers();
      vi.advanceTimersByTime(200);

      expect(selectors.toast(store.state, 'c')?.transitionStatus).not.toBe('ending');
    });

    it('keeps a rescheduled timer paused while expanded, and runs it once collapsed', () => {
      vi.useFakeTimers();
      const store = createStore([]);

      store.addToast({ id: 'a', title: 'a', timeout: 100 });

      // Hovering the viewport pauses the running timer.
      store.set('hovering', true);
      store.pauseTimers();

      // Passing `timeout` reschedules the timer. The replacement must not start
      // running while the viewport is still expanded.
      store.updateToast('a', { timeout: 100 });

      vi.advanceTimersByTime(200);
      expect(selectors.toast(store.state, 'a')?.transitionStatus).not.toBe('ending');

      // Collapsing must still be able to start the rescheduled timer.
      store.set('hovering', false);
      store.resumeTimers();

      vi.advanceTimersByTime(100);
      expect(selectors.toast(store.state, 'a')?.transitionStatus).toBe('ending');
    });

    it('does not extend the remaining time across repeated pause/resume cycles', () => {
      vi.useFakeTimers();
      const store = createStore([]);

      store.addToast({ id: 'a', title: 'a', timeout: 5000 });

      // Two hover cycles, each leaving the timer running for 1000ms.
      for (let cycle = 0; cycle < 2; cycle += 1) {
        vi.advanceTimersByTime(1000);
        store.pauseTimers();
        vi.advanceTimersByTime(1000);
        store.resumeTimers();
      }

      // 2000ms of the 5000ms timeout has been consumed, so 3000ms must remain.
      vi.advanceTimersByTime(2999);
      expect(selectors.toast(store.state, 'a')?.transitionStatus).not.toBe('ending');

      vi.advanceTimersByTime(2);
      expect(selectors.toast(store.state, 'a')?.transitionStatus).toBe('ending');
    });

    it('restarts the full delay when the clock jumped past the timeout before pausing', () => {
      vi.useFakeTimers();
      const store = createStore([]);

      store.addToast({ id: 'a', title: 'a', timeout: 5000 });

      // Mimics a throttled background tab: wall-clock time passes without the
      // scheduled timeout ever running.
      vi.setSystemTime(Date.now() + 60_000);
      store.pauseTimers();
      store.resumeTimers();

      vi.advanceTimersByTime(4999);
      expect(selectors.toast(store.state, 'a')?.transitionStatus).not.toBe('ending');

      vi.advanceTimersByTime(1);
      expect(selectors.toast(store.state, 'a')?.transitionStatus).toBe('ending');
    });

    it('re-pauses timers after the last timed toast becomes untimed', () => {
      vi.useFakeTimers();
      const store = createStore([]);

      store.addToast({ id: 'a', title: 'a', timeout: 100 });
      store.pauseTimers();

      store.updateToastInternal('a', { timeout: 0 });

      store.addToast({ id: 'b', title: 'b', timeout: 100 });
      store.pauseTimers();
      vi.advanceTimersByTime(200);

      expect(selectors.toast(store.state, 'b')?.transitionStatus).not.toBe('ending');
    });

    it('does not consume the remaining time twice when paused while the provider effect is torn down', () => {
      vi.useFakeTimers();
      const store = createStore([]);
      const cleanup = store.disposeEffect();

      store.addToast({ id: 'a', title: 'a', timeout: 5000 });
      vi.advanceTimersByTime(1000);

      // Hidden in `<Activity>`: 4000ms remain, and the clock keeps moving.
      cleanup();
      vi.advanceTimersByTime(1000);
      store.pauseTimers();
      store.resumeTimers();

      // Revealed.
      store.disposeEffect();

      vi.advanceTimersByTime(3999);
      expect(selectors.toast(store.state, 'a')?.transitionStatus).not.toBe('ending');

      vi.advanceTimersByTime(1);
      expect(selectors.toast(store.state, 'a')?.transitionStatus).toBe('ending');
    });

    it('accumulates active time across hover cycles so the toast still dismisses', () => {
      vi.useFakeTimers();
      const store = createStore([]);

      store.addToast({ id: 'a', title: 'a', timeout: 100 });

      vi.advanceTimersByTime(40);
      store.pauseTimers();
      expect(selectors.toast(store.state, 'a')?.transitionStatus).not.toBe('ending');

      store.resumeTimers();
      vi.advanceTimersByTime(40);
      store.pauseTimers();
      expect(selectors.toast(store.state, 'a')?.transitionStatus).not.toBe('ending');

      store.resumeTimers();
      vi.advanceTimersByTime(40);

      expect(selectors.toast(store.state, 'a')?.transitionStatus).toBe('ending');
    });
  });
});
