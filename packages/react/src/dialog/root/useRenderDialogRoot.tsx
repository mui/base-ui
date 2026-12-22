'use client';
import * as React from 'react';
import { DialogInteractions } from './useDialogRoot';
import { DialogRootContext, useDialogRootContext } from './DialogRootContext';
import { DialogStore } from '../store/DialogStore';
import type { DialogRootProps } from './DialogRoot';
import { renderPopupRootChildren, usePopupRoot } from '../../utils/popups/popupRoot';

export function useRenderDialogRoot<Payload>(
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

  const parentStore = useDialogRootContext(true);
  const nested = parentStore != null;

  const store = usePopupRoot(props, (initialState) => new DialogStore<Payload>(initialState), {
    modal,
    disablePointerDismissal,
    nested,
    role,
  });
  const open = store.useState('open');
  const mounted = store.useState('mounted');
  const payload = store.useState('payload');

  // Detached triggers share this one Root, so mounting its interactions eagerly is cheap. The
  // trigger props they publish then stay stable, so opening and closing doesn't re-render inactive
  // triggers.
  const shouldRenderInteractions = open || mounted || handle != null;

  return (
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
        open: props.open ?? open,
        mounted,
      })}
    </DialogRootContext.Provider>
  );
}

type DialogRootMode = 'dialog' | 'drawer' | 'alert-dialog';
