'use client';
import * as React from 'react';
import { DialogInteractions } from './useDialogRoot';
import { DialogRootContext } from './DialogRootContext';
import { DialogStore } from '../store/DialogStore';
import type { DialogRootProps } from './DialogRoot';
import {
  renderPopupRootChildren,
  usePopupRoot,
  usePopupRootSync,
} from '../../utils/popups/popupRoot';

export interface ActiveParentNode<T> {
  readonly value: T;
  readonly open: boolean;
  readonly parent: ActiveParentNode<T> | undefined;
}

const ActiveDialogContext = React.createContext<ActiveParentNode<DialogStore<unknown>> | undefined>(
  undefined,
);

export function findOpenParent<T>(node: ActiveParentNode<T> | undefined): T | undefined {
  let current = node;
  while (current !== undefined) {
    if (current.open) {
      return current.value;
    }
    current = current.parent;
  }
  return undefined;
}

function containsActiveParent<T>(node: ActiveParentNode<T> | undefined, target: T): boolean {
  let current = node;
  while (current !== undefined) {
    if (current.value === target) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

/**
 * Resolves the active nesting parent for a popup root.
 *
 * - Captures the nearest open ancestor when this root opens, and never adopts an ancestor that
 *   opens afterward (such as a parent opening on top of an already-open descendant).
 * - Keeps the captured parent while either this root or that ancestor is still exiting (`mounted`),
 *   so closing a parent and child together (or closing a parent around an open child) does not
 *   flip `nested` mid-exit and flash a backdrop.
 * - Releases the captured parent once that ancestor finishes unmounting while this root stays open.
 */
export function useNestedParent<T>(
  incomingNode: ActiveParentNode<T> | undefined,
  open: boolean,
  mounted: boolean,
): T | undefined {
  const [prevOpen, setPrevOpen] = React.useState(open);
  const [sessionParent, setSessionParent] = React.useState<T | undefined>(() =>
    open ? findOpenParent(incomingNode) : undefined,
  );

  let nextSessionParent = sessionParent;

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      nextSessionParent = findOpenParent(incomingNode);
    }
  }

  if (open) {
    if (nextSessionParent !== undefined && !containsActiveParent(incomingNode, nextSessionParent)) {
      nextSessionParent = undefined;
    }
  } else if (!mounted) {
    nextSessionParent = undefined;
  }

  if (nextSessionParent !== sessionParent) {
    setSessionParent(nextSessionParent);
  }

  return open || mounted ? nextSessionParent : findOpenParent(incomingNode);
}

export function useDialogRootRender<Payload>(
  mode: DialogRootMode,
  props: DialogRootProps<Payload>,
) {
  const {
    children,
    disablePointerDismissal: disablePointerDismissalProp = false,
    modal: modalProp = true,
    handle,
  } = props;

  const isDrawer = mode === 'drawer';
  const isAlertDialog = mode === 'alert-dialog';
  const modal = isAlertDialog ? true : modalProp;
  const disablePointerDismissal = isAlertDialog || disablePointerDismissalProp;
  const role: 'dialog' | 'alertdialog' = isAlertDialog ? 'alertdialog' : 'dialog';

  const incomingParentNode = React.useContext(ActiveDialogContext);
  const initialNested = findOpenParent(incomingParentNode) != null;

  const { store, open, mounted, payload } = usePopupRoot(
    props,
    (initialState, defaultPopupId) =>
      new DialogStore<Payload>(
        { ...initialState, modal, disablePointerDismissal, nested: initialNested, role },
        defaultPopupId,
      ),
  );

  // Use the controlled `open` prop directly during render so a parent and child opening in the
  // same render see each other's open state without waiting for the store's layout effect.
  const effectiveOpen = props.open ?? open;
  const parentStore = useNestedParent(incomingParentNode, effectiveOpen, mounted);
  const nested = parentStore != null;

  store.useSyncedValues({ modal, disablePointerDismissal, nested, role });

  usePopupRootSync(store, open);

  const ownNode = React.useMemo<ActiveParentNode<DialogStore<unknown>>>(
    () => ({
      value: store as DialogStore<unknown>,
      open: effectiveOpen,
      parent: incomingParentNode,
    }),
    [store, effectiveOpen, incomingParentNode],
  );
  const activeDialogNode = effectiveOpen || mounted ? ownNode : incomingParentNode;

  // Detached triggers share this one Root, so mounting its interactions eagerly is cheap. The
  // trigger props they publish then stay stable, so opening and closing doesn't re-render inactive
  // triggers.
  const shouldRenderInteractions = open || mounted || handle != null;

  const element = (
    <ActiveDialogContext.Provider value={activeDialogNode}>
      <DialogRootContext.Provider value={store as DialogStore<unknown>}>
        {renderPopupRootChildren({
          store,
          handle,
          interactions: shouldRenderInteractions && (
            <DialogInteractions
              store={store}
              parentContext={parentStore?.context}
              isDrawer={isDrawer}
            />
          ),
          children,
          payload,
        })}
      </DialogRootContext.Provider>
    </ActiveDialogContext.Provider>
  );

  return { element, open: effectiveOpen, mounted };
}

export function useRenderDialogRoot<Payload>(
  mode: DialogRootMode,
  props: DialogRootProps<Payload>,
) {
  return useDialogRootRender(mode, props).element;
}

type DialogRootMode = 'dialog' | 'drawer' | 'alert-dialog';
