'use client';
import * as React from 'react';
import { useSafeInsertionEffect } from '@base-ui/utils/useStableCallback';
import type { ReactStore } from '@base-ui/utils/store';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import { useId } from '@base-ui/utils/useId';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { usePopupParentNodeId, usePopupTree } from './tree/PopupTree';
import { useUnmountAfterClose } from '../../internals/useUnmountAfterClose';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import type { BaseUIChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import type {
  PopupStoreState,
  PopupStoreContext,
  PopupStoreSelectors,
  popupStoreSelectors,
  PopupTriggerDataStore,
} from './store';

/**
 * The props every popup Root shares.
 */
export interface PopupRootProps<Store extends PopupRootStore> {
  open?: boolean | undefined;
  defaultOpen?: boolean | undefined;
  onOpenChange?: Store['context']['onOpenChange'] | undefined;
  onOpenChangeComplete?: ((open: boolean) => void) | undefined;
  actionsRef?: React.RefObject<PopupRootActions | null> | undefined;
  triggerId?: string | null | undefined;
  defaultTriggerId?: string | null | undefined;
}

export interface PopupRootActions {
  unmount: () => void;
  close: () => void;
}

/**
 * The store state a popup Root derives from its props when it creates the store.
 */
export type PopupRootInitialState = Pick<
  PopupStoreState<unknown>,
  'open' | 'openProp' | 'mounted' | 'activeTriggerId' | 'triggerIdProp'
>;

export interface UsePopupRootOptions {
  /**
   * Whether the popup closes when its active trigger unmounts.
   * @default false
   */
  closeOnActiveTriggerUnmount?: boolean | undefined;
  /**
   * Whether a popup that mounts already open still plays its enter transition.
   * @default false
   */
  animateInitialOpen?: boolean | undefined;
  /**
   * Whether the popup renders as closed. Its open state in the store is left as it is.
   * @default false
   */
  disabled?: boolean | undefined;
  /**
   * Whether the Root creates the id of the popup's node in the popup tree. Its Positioner
   * registers the node under that id.
   * @default false
   */
  ownsTreeNode?: boolean | undefined;
}

/**
 * The popup store members a popup Root relies on.
 */
type PopupRootStore = ReactStore<
  PopupStoreState<unknown>,
  PopupStoreContext<never>,
  PopupStoreSelectors
> & {
  setOpen(
    open: boolean,
    eventDetails: BaseUIChangeEventDetails<typeof REASONS.imperativeAction | typeof REASONS.none>,
  ): void;
  applyOpenProp(openProp: boolean | undefined): void;
  resetOnUnmount(): void;
};

/**
 * Runs what every popup Root does for its popup, in the order it needs: it creates the store,
 * syncs the controlled props and callbacks, keeps the active trigger current, runs the open and
 * close transitions, and exposes the `actionsRef` actions.
 *
 * @param props The props every popup Root shares.
 * @param createStore Builds the store exactly once, from the state the props describe and the
 *   default popup id. The store belongs to the Root, not to its handle: the handle attaches to it,
 *   so swapping the handle re-attaches rather than recreating state. The props only seed it;
 *   controlled props are synced after creation.
 * @param options What differs between popup Roots.
 * @returns The store, and the open and mounted state, payload and transition element it renders.
 */
export function usePopupRoot<Store extends PopupRootStore>(
  props: PopupRootProps<Store>,
  createStore: (initialState: PopupRootInitialState, defaultPopupId: string | undefined) => Store,
  options: UsePopupRootOptions = {},
) {
  const defaultPopupId = useId();
  return usePopupRootWithPopupId(props, createStore, defaultPopupId, options);
}

/**
 * `usePopupRoot` for a Root that supplies its own default popup id instead of a generated one.
 *
 * @param defaultPopupId The default popup id, or `undefined` to leave the popup without one.
 */
export function usePopupRootWithPopupId<Store extends PopupRootStore>(
  props: PopupRootProps<Store>,
  createStore: (initialState: PopupRootInitialState, defaultPopupId: string | undefined) => Store,
  defaultPopupId: string | undefined,
  options: UsePopupRootOptions,
) {
  const {
    open: openProp,
    defaultOpen = false,
    triggerId: triggerIdProp,
    defaultTriggerId = null,
  } = props;
  const {
    closeOnActiveTriggerUnmount = false,
    animateInitialOpen = false,
    disabled = false,
    ownsTreeNode,
  } = options;

  const store = usePopupRootStore(
    (initialPopupId) =>
      createStore(
        {
          open: defaultOpen,
          openProp,
          mounted: !disabled && !animateInitialOpen && (openProp ?? defaultOpen),
          activeTriggerId: defaultTriggerId,
          triggerIdProp,
        },
        initialPopupId,
      ),
    defaultPopupId,
    ownsTreeNode,
  );

  const openState = usePopupRootOpenState(store, props);
  store.useControlledProp('triggerIdProp', triggerIdProp);
  // Root logic reads the open state from the store, in step with the active trigger and the other
  // values it syncs there. Only the transitions read the controlled prop as soon as it changes.
  const transitionOpen = !disabled && (openProp ?? openState);
  const open = !disabled && openState;
  const mounted = store.useState('mounted');
  const payload = store.useState('payload') as Store['state']['payload'];

  useImplicitActiveTrigger(store, openState, closeOnActiveTriggerUnmount);
  const transitions = usePopupRootTransitions(store, transitionOpen, mounted, props);

  return { store, open, mounted, payload, transitions };
}

/**
 * `usePopupRoot` for a popup that has a single anchor and no triggers to track, such as a Select
 * or a Combobox: it leaves out the trigger props and the active trigger.
 *
 * @param popupRef The element whose closing animations are awaited before the popup unmounts.
 *   Defaults to the store's `popupRef`.
 */
export function useSingleAnchorPopupRoot<Store extends PopupRootStore>(
  props: Omit<PopupRootProps<Store>, 'triggerId' | 'defaultTriggerId'>,
  createStore: (initialState: PopupRootInitialState, defaultPopupId: string | undefined) => Store,
  popupRef?: React.RefObject<HTMLElement | null>,
) {
  const { open: openProp, defaultOpen = false } = props;

  const store = usePopupRootStore(
    (initialPopupId) =>
      createStore(
        {
          open: defaultOpen,
          openProp,
          mounted: openProp ?? defaultOpen,
          activeTriggerId: null,
          triggerIdProp: undefined,
        },
        initialPopupId,
      ),
    useId(),
  );

  const storeOpen = usePopupRootOpenState(store, props);
  const open = openProp ?? storeOpen;
  const transitions = usePopupRootTransitions(
    store,
    open,
    store.useState('mounted'),
    props,
    popupRef,
  );

  return { store, open, transitions };
}

/**
 * Syncs the controlled `open` prop and the open change callbacks, and returns whether the popup
 * renders as open.
 */
function usePopupRootOpenState<Store extends PopupRootStore>(
  store: Store,
  props: Pick<PopupRootProps<Store>, 'open' | 'onOpenChange' | 'onOpenChangeComplete'>,
) {
  const { open: openProp, onOpenChange, onOpenChangeComplete } = props;

  store.useControlledProp('openProp', openProp);

  // The interactions read these slots at dispatch time, including events from a child's
  // layout effect during the commit that replaces a callback.
  useSafeInsertionEffect(() => {
    store.context.onOpenChange = onOpenChange;
    store.context.onOpenChangeComplete = onOpenChangeComplete;
  });

  return store.useState('open');
}

/**
 * Exposes the `actionsRef` actions and returns the element that runs the open and close
 * transitions. A closed, unmounted popup has none to run, so the element renders only while the
 * popup is open or closing.
 */
function usePopupRootTransitions<Store extends PopupRootStore>(
  store: Store,
  open: boolean,
  mounted: boolean,
  props: Pick<PopupRootProps<Store>, 'open' | 'actionsRef'>,
  popupRef?: React.RefObject<HTMLElement | null>,
) {
  const openProp = props.open;

  // In controlled mode, `state.open` holds the last open-change request instead of the open state,
  // and a change through the prop doesn't reset it. Reconcile the two in the commit that receives
  // the prop, so `true` on unmount means a request made since the prop last closed the popup. Parts
  // read `open` through the store, where the prop is synced in a layout effect, so none of them
  // sees the new open state before this runs.
  useIsoLayoutEffect(() => {
    store.applyOpenProp(openProp);
  }, [openProp, store]);

  React.useImperativeHandle(
    props.actionsRef,
    () => ({
      unmount: () => store.context.forceUnmount?.(),
      close: () => store.setOpen(false, createChangeEventDetails(REASONS.imperativeAction)),
    }),
    [store],
  );

  return (open || mounted) && <PopupTransitions store={store} open={open} popupRef={popupRef} />;
}

/**
 * Renders what a popup Root renders inside its context provider, in the order it needs:
 *
 * 1. The handle attachment, so its layout effect runs before its descendants' and they can call the
 *    handle during the Root's initial commit.
 * 2. The interactions.
 * 3. `children`, called with the payload when it's a function.
 * 4. The transitions, so the `mounted` state they sync reaches the store after the parts' layout
 *    effects, as the Root's own effects would.
 *
 * It's a plain function rather than a component, so it adds no fiber.
 */
export function renderPopupRootChildren<Store, Payload>(parameters: {
  store: Store;
  handle: PopupRootStoreHandle<Store> | undefined;
  interactions?: React.ReactNode;
  transitions: React.ReactNode;
  children: React.ReactNode | PayloadChildRenderFunction<Payload>;
  payload: Payload | undefined;
}) {
  const { store, handle, interactions, transitions, children, payload } = parameters;

  return (
    <React.Fragment>
      {handle && <PopupHandleAttachment handle={handle} store={store} />}
      {interactions}
      {typeof children === 'function' ? children({ payload }) : children}
      {transitions}
    </React.Fragment>
  );
}

export type PayloadChildRenderFunction<Payload> = (arg: {
  payload: Payload | undefined;
}) => React.ReactNode;

/**
 * The subset of a popup handle that a Root needs to bind its store to. Both the real handle classes
 * and any test double satisfy it.
 */
interface PopupRootStoreHandle<Store> {
  attachStore(store: Store): () => void;
}

/**
 * Creates and owns a popup store on behalf of a Root part. The store is created exactly once, with
 * controlled props and root state synced separately after creation. Keeps the default popup id and
 * the popup's place in the popup tree current, and returns the store.
 *
 * @param createStore Factory that builds the store. Called exactly once, receiving the default
 * popup id resolved on the first render.
 * @param defaultPopupId The default popup id, or `undefined` to leave the popup without one.
 * @param ownsTreeNode Whether the Root creates the id of the popup's node in the popup tree.
 */
function usePopupRootStore<Store extends PopupRootStore>(
  createStore: (defaultPopupId: string | undefined) => Store,
  defaultPopupId: string | undefined,
  ownsTreeNode?: boolean,
): Store {
  const popupTree = usePopupTree();
  const popupParentNodeId = usePopupParentNodeId();
  const generatedNodeId = useId();
  const popupNodeId = ownsTreeNode ? generatedNodeId : undefined;

  const store = useRefWithInit(() => {
    const createdStore = createStore(defaultPopupId);
    // Nothing subscribes to a store that was just created, so this notifies no one, and the
    // first render already reads the popup's place in the tree.
    createdStore.update({ popupTree, popupNodeId, popupParentNodeId });
    return createdStore;
  }).current;

  store.useSyncedValue('defaultPopupId', defaultPopupId);
  store.useSyncedValues({ popupTree, popupNodeId, popupParentNodeId });

  return store;
}

/**
 * Attaches a Root's store to a handle for this component's committed lifetime. Rendered before the
 * Root's interactions and user children so its layout effect runs before descendant layout
 * effects. This lets descendants call the handle during the Root's initial commit without attaching
 * during render, which would leak suspended or abandoned stores. Store subscribers are notified by
 * `attachStore` in this ordinary layout phase, where React permits synchronous updates.
 *
 * Rendered only when a handle is present so handle-less Roots avoid mounting an extra fiber and
 * layout effect.
 */
function PopupHandleAttachment<Store>({
  handle,
  store,
}: {
  handle: PopupRootStoreHandle<Store>;
  store: Store;
}) {
  useIsoLayoutEffect(() => {
    return handle.attachStore(store);
  }, [handle, store]);

  return null;
}

/**
 * Keeps trigger registration state synchronized while the popup is open.
 *
 * When a popup opens without an explicit trigger id and exactly one trigger is registered, that
 * trigger is claimed as the active trigger, unless the open request deliberately carried no trigger
 * (`openedWithoutTrigger`). When the active trigger id is still registered but its
 * element changed, the active element is refreshed. When the active trigger id is missing from the
 * registry but the same element is still registered under a different id (e.g. the rendered trigger
 * carries its own DOM `id` that differs from Base UI's internal trigger id), the active id is
 * reassociated to the registered id instead of being treated as lost. When the active trigger
 * unregisters, the default path preserves existing ownership so non-closing popup families do not
 * silently claim a different trigger while staying open.
 *
 * If `closeOnActiveTriggerUnmount` is enabled, unregistering a previously resolved active trigger
 * requests a close after a microtask so a same-tick replacement trigger with the same id can
 * register first. An active trigger id that has not matched a registered trigger yet is treated as
 * pending and does not request a close.
 *
 * This should be called on the Root part.
 *
 * @param store The Store instance managing the popup state.
 * @param open The open state currently committed to the store.
 * @param closeOnActiveTriggerUnmount Whether losing the active trigger closes the popup.
 */
export function useImplicitActiveTrigger<State extends PopupStoreState<unknown>>(
  store: PopupTriggerDataStore<State> & {
    setOpen(open: boolean, eventDetails: BaseUIChangeEventDetails<typeof REASONS.none>): void;
  },
  open: boolean,
  closeOnActiveTriggerUnmount = false,
) {
  // Distinguishes a trigger that unmounted from a new active trigger that has not hydrated yet.
  const resolvedActiveTriggerIdRef = React.useRef<string | null>(null);
  const reactiveTriggerCount = store.useState('triggerCount');
  // Subscribe to the active trigger id so the reconciliation below reruns when ownership moves to
  // another trigger while the popup stays open (e.g. a focus/hover handoff between triggers).
  const activeTriggerId = store.useState('activeTriggerId');
  // Subscribe to the active trigger element so the reconciliation reruns when a pending active
  // trigger registers in a commit where the trigger count nets out unchanged (registration
  // forwards the element to the store when the registering trigger matches the active id).
  // Without this, the id would never be marked resolved and a later genuine unmount would be
  // misclassified as pending, disabling `closeOnActiveTriggerUnmount`.
  const reactiveActiveTriggerElement = store.useState('activeTriggerElement');

  useIsoLayoutEffect(() => {
    if (!open) {
      resolvedActiveTriggerIdRef.current = null;
      store.set('triggerCount', 0);
      // The flag is cleared only here, once the popup is effectively closed: a controlled root may
      // decline a close request and stay open, and a controlled close never reaches
      // `createPopupOpenState` at all.
      store.set('openedWithoutTrigger', false);
      return;
    }

    const triggerCount = store.context.triggerElements.size;
    // The store ignores an update that changes nothing.
    const stateUpdates = { triggerCount } as Pick<
      State,
      'triggerCount' | 'activeTriggerId' | 'activeTriggerElement'
    >;

    const currentActiveTriggerId = store.select('activeTriggerId');
    let lostActiveTriggerId: string | null = null;

    if (currentActiveTriggerId) {
      const activeTriggerElement = store.context.triggerElements.getById(currentActiveTriggerId);
      if (!activeTriggerElement) {
        for (const [triggerId, triggerElement] of store.context.triggerElements.entries()) {
          if (triggerElement === store.state.activeTriggerElement) {
            stateUpdates.activeTriggerId = triggerId;
            stateUpdates.activeTriggerElement = triggerElement;
            resolvedActiveTriggerIdRef.current = triggerId;
            break;
          }
        }

        if (stateUpdates.activeTriggerId === undefined) {
          if (resolvedActiveTriggerIdRef.current === currentActiveTriggerId) {
            lostActiveTriggerId = currentActiveTriggerId;
          } else {
            resolvedActiveTriggerIdRef.current = null;
          }
        }
      } else {
        resolvedActiveTriggerIdRef.current = currentActiveTriggerId;
        if (activeTriggerElement !== store.state.activeTriggerElement) {
          stateUpdates.activeTriggerElement = activeTriggerElement;
        }
      }
    } else {
      resolvedActiveTriggerIdRef.current = null;
    }

    if (
      !lostActiveTriggerId &&
      !currentActiveTriggerId &&
      !store.state.openedWithoutTrigger &&
      triggerCount === 1
    ) {
      const iteratorResult = store.context.triggerElements.entries().next();
      if (!iteratorResult.done) {
        const [implicitTriggerId, implicitTriggerElement] = iteratorResult.value;
        stateUpdates.activeTriggerId = implicitTriggerId;
        stateUpdates.activeTriggerElement = implicitTriggerElement;
        resolvedActiveTriggerIdRef.current = implicitTriggerId;
      }
    }

    store.update(stateUpdates);

    if (lostActiveTriggerId) {
      if (closeOnActiveTriggerUnmount) {
        // Defer so a same-tick replacement trigger with the same id can register first.
        queueMicrotask(() => {
          if (
            store.select('open') &&
            store.select('activeTriggerId') === lostActiveTriggerId &&
            !store.context.triggerElements.getById(lostActiveTriggerId)
          ) {
            const eventDetails = createChangeEventDetails(REASONS.none);
            store.setOpen(false, eventDetails);
            // If closing is canceled, keep the previous active trigger ownership for the
            // still-open popup instead of claiming another trigger implicitly.
            if (!eventDetails.isCanceled) {
              store.update({
                activeTriggerId: null,
                activeTriggerElement: null,
              });
            }
          }
        });
      }
    }
  }, [
    open,
    store,
    reactiveTriggerCount,
    activeTriggerId,
    reactiveActiveTriggerElement,
    closeOnActiveTriggerUnmount,
  ]);
}

/**
 * Keeps the popup mounted through its close transition and syncs `mounted` and `transitionStatus`
 * to the store.
 */
function PopupTransitions<State extends PopupStoreState<unknown>>(props: {
  store: ReactStore<State, PopupStoreContext<never>, typeof popupStoreSelectors> & {
    resetOnUnmount(): void;
  };
  open: boolean;
  popupRef?: React.RefObject<HTMLElement | null> | undefined;
}) {
  const { store, open, popupRef = store.context.popupRef } = props;

  const { mounted, transitionStatus, forceUnmount } = useUnmountAfterClose({
    open,
    ref: popupRef,
    // The popup part writes its element to the store as it attaches.
    subscribeToAttach: store.subscribe,
    preventUnmountOnClose: store.useState('preventUnmountingOnClose'),
    setPreventUnmountOnClose: (preventUnmountOnClose) =>
      store.set('preventUnmountingOnClose', preventUnmountOnClose),
    // The Root seeds `mounted` for content that is open on its first render. Anything else that
    // mounts this opens after the Root's first render, so it plays its enter transition.
    animateInitialOpen: !store.state.mounted,
    onUnmount() {
      store.resetOnUnmount();
      store.context.onOpenChangeComplete?.(false);
    },
  });

  store.useSyncedValues({ mounted, transitionStatus });
  useIsoLayoutEffect(() => {
    store.context.forceUnmount = forceUnmount;
    return () => {
      store.context.forceUnmount = undefined;
    };
  }, [store, forceUnmount]);

  return null;
}

export function usePopupRootSync<
  State extends PopupStoreState<unknown> & {
    openMethod: InteractionType | null;
  },
>(store: ReactStore<State, PopupStoreContext<never>, typeof popupStoreSelectors>, open: boolean) {
  useIsoLayoutEffect(() => {
    if (!open) {
      store.set('openMethod', null);
    }
  }, [open, store]);

  useIsoLayoutEffect(
    () => () => {
      store.set('openMethod', null);
    },
    [store],
  );
}
