'use client';
import * as React from 'react';
import type { SelectorStore } from '@base-ui/utils/store';
import { fastComponent } from '@base-ui/utils/fastHooks';
import { error } from '@base-ui/utils/error';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import { AnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useId } from '@base-ui/utils/useId';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { useSafeInsertionEffect } from '@base-ui/utils/useStableCallback';
import { usePopupParentNodeId, usePopupTree } from './tree/PopupTree';
import { whenAnimationsFinished } from '../../internals/whenAnimationsFinished';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import type { BaseUIChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import { getOnlyTrigger } from './store';
import type { PopupStoreState, PopupStoreContext, PopupStoreSelectors } from './store';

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
  | 'open'
  | 'openProp'
  | 'transitionStatus'
  | 'activeTriggerId'
  | 'triggerIdProp'
  | 'defaultPopupId'
  | 'popupTree'
  | 'popupNodeId'
  | 'popupParentNodeId'
>;

export interface UsePopupRootOptions {
  /**
   * Whether a popup that mounts already open still plays its enter transition. By default, content
   * that was open on the first render (a `defaultOpen` popup on page load, SSR'd markup) appears
   * without animating. Opt in for popups whose subtree only mounts in response to something the
   * user did, such as a submenu inside a menu popup.
   * @default false
   */
  animateInitialOpen?: boolean | undefined;
  /**
   * The id of the popup unless its element sets one. Pass `undefined` to leave the popup without
   * one. Generated when left out.
   */
  defaultPopupId?: string | undefined;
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
type PopupRootStore = SelectorStore<
  PopupStoreState<unknown>,
  PopupStoreContext<never>,
  PopupStoreSelectors
> & {
  readonly closesWithTrigger?: boolean | undefined;
  isMountPending: boolean;
  setOpen(
    open: boolean,
    eventDetails: BaseUIChangeEventDetails<typeof REASONS.imperativeAction | typeof REASONS.none>,
  ): void;
  isShown(state: PopupStoreState<unknown>): boolean;
  syncRoot(rootState: object): void;
  unmount(): void;
};

/**
 * Creates the store of a popup Root and keeps it in step with the Root's props. The rest of what a
 * Root does for its popup only matters while the popup is mounted, so it lives in
 * `PopupLifecycle`.
 *
 * @param props The props every popup Root shares.
 * @param createStore Builds the store exactly once, from the state the Root renders with. The store
 *   belongs to the Root, not to its handle: the handle attaches to it, so swapping the handle
 *   re-attaches rather than recreating state.
 * @param rootState The rest of the state the Root owns. It's written to the store on every commit
 *   of the Root, so nothing else may write it.
 */
export function usePopupRoot<Store extends PopupRootStore, RootState extends object>(
  props: PopupRootProps<Store>,
  createStore: (initialState: PopupRootInitialState & RootState) => Store,
  rootState: RootState,
  options: UsePopupRootOptions = {},
): Store {
  const popupTree = usePopupTree();
  const popupParentNodeId = usePopupParentNodeId();
  const id = useId();
  const [unmountRequest, setUnmountRequest] = React.useState(0);

  const state = {
    ...rootState,
    openProp: props.open,
    triggerIdProp: props.triggerId,
    defaultPopupId: 'defaultPopupId' in options ? options.defaultPopupId : id,
    popupTree,
    popupNodeId: options.ownsTreeNode ? id : undefined,
    popupParentNodeId,
  };

  const store = useRefWithInit(() => {
    // A controlled popup starts without a request of its own.
    const createdStore = createStore({
      ...state,
      open: props.open === undefined && !!props.defaultOpen,
      transitionStatus: options.animateInitialOpen ? 'starting' : undefined,
      activeTriggerId: props.defaultTriggerId ?? null,
    });
    // Nothing subscribes to a store that was just created, so this notifies no one.
    createdStore.set('mounted', createdStore.isShown(createdStore.state));
    return createdStore;
  }).current;

  useSafeInsertionEffect(() => {
    store.context.onOpenChange = props.onOpenChange;
    store.context.onOpenChangeComplete = props.onOpenChangeComplete;
  });

  useIsoLayoutEffect(() => {
    // A prop that stops being controlled keeps its last value.
    state.openProp ??= store.state.openProp;
    if (state.triggerIdProp === undefined) {
      state.triggerIdProp = store.state.triggerIdProp;
    }
    store.syncRoot(state);
  });

  React.useImperativeHandle(
    props.actionsRef,
    () => ({
      unmount() {
        store.unmount();
        if (store.state.mounted) {
          // A close batched with this call (`close(); unmount()`) can still be waiting for the
          // parent to change the `open` prop, so try again in the commit that renders the batch.
          setUnmountRequest((count) => count + 1);
        }
      },
      close: () => store.setOpen(false, createChangeEventDetails(REASONS.imperativeAction)),
    }),
    [store],
  );

  useIsoLayoutEffect(() => {
    if (unmountRequest) {
      store.unmount();
    }
  }, [store, unmountRequest]);

  if (process.env.NODE_ENV !== 'production') {
    // The condition is a build-time constant, so the hook order is the same on every render.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const wasControlled = React.useRef(props.open !== undefined).current;
    const isControlled = props.open !== undefined;
    if (wasControlled !== isControlled) {
      error(
        `A component is changing the ${wasControlled ? '' : 'un'}controlled state of open to be ${
          wasControlled ? 'un' : ''
        }controlled. Elements should not switch from uncontrolled to controlled (or vice versa).`,
      );
    }
  }

  return store;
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

interface PopupLifecycleProps {
  store: PopupRootStore;
  /**
   * Whether the popup is open. A controlled `open` prop decides, as the store only receives it in a
   * layout effect.
   */
  open: boolean;
  /**
   * The element whose closing animations are awaited before the popup unmounts.
   * Defaults to the popup.
   */
  popupRef?: React.RefObject<HTMLElement | null> | undefined;
}

/**
 * Does what a popup needs from the moment it opens until it unmounts: it ends the enter transition,
 * reports when the open and close animations finish, unmounts the popup after the latter, and keeps
 * the active trigger current. Rendered by the Root while the popup is mounted, so closed popups
 * don't pay for it.
 */
export const PopupLifecycle = fastComponent(function PopupLifecycle(props: PopupLifecycleProps) {
  const { store, open, popupRef } = props;
  const { context } = store;

  const transitionStatus = store.useState('transitionStatus');
  // Only matters while closing. A close that is still pending must not restart the open wait.
  const isUnmountPrevented = store.useState('preventUnmountingOnClose') && !open;
  // The portal renders the popup a few commits after it mounts, and a `key` can replace it, so the
  // waits below start over with each element.
  const popupElement = store.useState('popupElement');

  useIsoLayoutEffect(() => {
    store.isMountPending = false;

    const { triggerElements } = context;
    let triggerCount = triggerElements.size;
    // An active trigger that another one replaced stays lost until the popup closes.
    let lostActiveTriggerId: string | undefined;
    context.onTriggersChange = (lostTriggerId) => {
      if (lostTriggerId === store.select('activeTriggerId')) {
        lostActiveTriggerId = lostTriggerId;
      }
      reconcileActiveTrigger(store, lostActiveTriggerId, triggerCount);
      // The other triggers that changed in the same commit compare against the same count.
      queueMicrotask(() => {
        triggerCount = triggerElements.size;
      });
    };
    return () => {
      context.onTriggersChange = undefined;
    };
  }, [store, context]);

  // Ends the enter transition through React state rather than directly in the store. A store change
  // commits synchronously, before the frame paints, so Firefox would never render the starting
  // style. React commits this state after the paint.
  // See https://github.com/mui/base-ui/pull/3424
  const [enteredStatus, setEnteredStatus] = React.useState<TransitionStatus>();

  useIsoLayoutEffect(() => {
    // A popup that reopens during its exit still has the status of the exit.
    if (!open || transitionStatus === undefined) {
      setEnteredStatus(undefined);
      return undefined;
    }

    if (enteredStatus === transitionStatus) {
      store.set('transitionStatus', undefined);
      return undefined;
    }

    const frame = AnimationFrame.request(() => setEnteredStatus(transitionStatus));
    return () => AnimationFrame.cancel(frame);
  }, [store, open, transitionStatus, enteredStatus]);

  React.useEffect(() => {
    if (isUnmountPrevented) {
      return undefined;
    }

    const abortController = new AbortController();
    whenAnimationsFinished(
      ((!open && popupRef) || context.popupRef).current,
      () => (open ? context.onOpenChangeComplete?.(true) : store.unmount()),
      abortController.signal,
      open,
    );
    return () => abortController.abort();
  }, [store, context, open, isUnmountPrevented, popupRef, popupElement]);

  return null;
});

/**
 * Associates an open popup with its only trigger when it has none, unless it was deliberately
 * opened without one. In stores that ask for it, closes the popup when its active
 * trigger has unregistered and no other one replaced it. Otherwise the active trigger stays the
 * same, so the popup doesn't move to another trigger while it's open.
 */
function reconcileActiveTrigger(
  store: PopupRootStore,
  lostTriggerId: string | undefined,
  previousTriggerCount: number,
) {
  const { triggerElements } = store.context;
  const activeTriggerId = store.select('activeTriggerId');

  if (!store.select('open')) {
    return;
  }

  if (activeTriggerId == null) {
    store.update(getOnlyTrigger(store.state, triggerElements));
  } else if (
    store.closesWithTrigger &&
    activeTriggerId === lostTriggerId &&
    !triggerElements.getById(activeTriggerId) &&
    triggerElements.size < previousTriggerCount
  ) {
    const eventDetails = createChangeEventDetails(REASONS.none);
    store.setOpen(false, eventDetails);
    // If closing is canceled, keep the ownership for the still-open popup instead of claiming
    // another trigger implicitly.
    if (!eventDetails.isCanceled) {
      store.update({ activeTriggerId: null, activeTriggerElement: null });
    }
  }
}

/**
 * Forgets how a popup was opened once it closes.
 */
export function useOpenMethodReset(
  store: { set(key: 'openMethod', value: InteractionType | null): void },
  open: boolean,
) {
  useIsoLayoutEffect(() => {
    // Not a cleanup, as Strict Mode runs those right after the popup opens.
    if (!open) {
      store.set('openMethod', null);
    }
  }, [open, store]);
}

/**
 * Renders what a popup Root renders inside its context provider, in the order it needs:
 *
 * 1. The handle attachment, so its layout effect runs before its descendants' and they can call the
 *    handle during the Root's initial commit.
 * 2. The interactions.
 * 3. `children`, called with the payload when it's a function.
 * 4. The lifecycle.
 *
 * It's a plain function rather than a component, so it adds no fiber.
 */
export function renderPopupRootChildren<Store extends PopupRootStore, Payload>(parameters: {
  store: Store;
  handle: PopupRootStoreHandle<Store> | undefined;
  interactions?: React.ReactNode;
  children: React.ReactNode | PayloadChildRenderFunction<Payload>;
  payload: unknown;
  open: boolean;
  mounted: boolean;
}) {
  const { store, handle, interactions, children, payload, open, mounted } = parameters;

  return (
    <React.Fragment>
      {handle && <PopupHandleAttachment handle={handle} store={store} />}
      {interactions}
      {typeof children === 'function'
        ? children({ payload: payload as Payload | undefined })
        : children}
      {mounted && <PopupLifecycle store={store} open={open} />}
    </React.Fragment>
  );
}
