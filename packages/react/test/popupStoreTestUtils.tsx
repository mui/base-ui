import * as React from 'react';
import { vi } from 'vitest';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import {
  BasePopupStore,
  createInitialPopupStoreState,
  createPopupStoreContext,
  popupStoreSelectors,
} from '../src/utils/popups/store';
import type {
  PopupOpenChangeEventDetails,
  PopupStoreContext,
  PopupStoreSelectors,
  PopupStoreState,
} from '../src/utils/popups/store';
import {
  useTriggerDataForwarding,
  useTriggerRegistration,
} from '../src/utils/popups/popupStoreUtils';

class TestStore extends BasePopupStore<
  PopupStoreState<unknown>,
  PopupStoreContext<PopupOpenChangeEventDetails>,
  PopupStoreSelectors,
  PopupOpenChangeEventDetails
> {
  constructor(readonly closesWithTrigger: boolean) {
    super(createInitialPopupStoreState(), createPopupStoreContext(), popupStoreSelectors);
  }
}

export type TestPopupStore = TestStore;

/**
 * Creates a bare popup store whose `setOpen` is a spy.
 */
export function createTestPopupStore({ closesWithTrigger = false } = {}): TestPopupStore {
  const store = new TestStore(closesWithTrigger);
  store.setOpen = vi.fn(store.setOpen);
  return store;
}

/**
 * Registers `element` as a trigger of `store`.
 */
export function TestTrigger({
  id,
  store,
  element,
  repeat = 1,
}: {
  id: string;
  store: TestPopupStore;
  element: HTMLElement;
  repeat?: number;
}) {
  const register = useTriggerRegistration(id, store);

  // `register` is stable, so the caller owns migration by keying this effect on `[store, id]`.
  useIsoLayoutEffect(() => {
    for (let i = 0; i < repeat; i += 1) {
      register(element);
    }
    return () => {
      register(null);
    };
  }, [register, repeat, element, store, id]);

  return null;
}

/**
 * Registers `element` as a trigger of `store` and forwards `payload` while it is active.
 */
export function TestForwardedTrigger({
  id,
  store,
  element,
  payload,
}: {
  id: string;
  store: TestPopupStore;
  element: HTMLElement;
  payload?: unknown;
}) {
  const elementRef = React.useRef<Element | null>(null);
  const { registerTrigger } = useTriggerDataForwarding(id, elementRef, store, { payload });

  useIsoLayoutEffect(() => {
    elementRef.current = element;
    registerTrigger(element);
    return () => {
      registerTrigger(null);
      elementRef.current = null;
    };
  }, [registerTrigger, element]);

  return null;
}
