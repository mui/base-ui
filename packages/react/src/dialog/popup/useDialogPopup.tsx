'use client';
import type * as React from 'react';
import { FloatingFocusManager } from '../../utils/popups/focus/FloatingFocusManager';
import { FOCUSABLE_POPUP_PROPS } from '../../utils/popups/popupStoreUtils';
import type { createDefaultInitialFocus } from '../../utils/popups/popupStoreUtils';
import { useRenderElement } from '../../internals/useRenderElement';
import type { BaseUIComponentProps } from '../../internals/types';
import type { StateAttributesMapping } from '../../internals/getStateAttributesProps';
import { useOpenChangeComplete } from '../../internals/useOpenChangeComplete';
import { useDialogPortalContext } from '../portal/DialogPortalContext';
import type { DialogStore } from '../store/DialogStore';
import type { DialogPopup } from './DialogPopup';
import { useDialogPopupKeyDown } from './useDialogPopupKeyDown';

export function useDialogPopup<State extends { open: boolean }>(
  componentProps: BaseUIComponentProps<'div', State> &
    Pick<DialogPopup.Props, 'initialFocus' | 'finalFocus'>,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
  store: DialogStore<unknown>,
  mounted: boolean,
  state: State,
  stateAttributesMapping: StateAttributesMapping<State>,
  popupStyle: React.CSSProperties,
  getDefaultInitialFocus?: typeof createDefaultInitialFocus,
) {
  const popupRef = store.context.popupRef;
  const defaultPopupId = store.useState('defaultPopupId');
  const {
    render,
    className,
    style,
    finalFocus,
    initialFocus = getDefaultInitialFocus ? getDefaultInitialFocus(popupRef) : popupRef,
    id: idProp,
    ...elementProps
  } = componentProps;

  useDialogPortalContext();

  useOpenChangeComplete({
    open: state.open,
    ref: popupRef,
    onComplete() {
      if (state.open) {
        store.context.onOpenChangeComplete?.(true);
      }
    },
  });

  const element = useRenderElement('div', componentProps, {
    state,
    props: [
      store.useState('popupProps'),
      {
        id: idProp ?? defaultPopupId,
        'aria-labelledby': store.useState('titleElementId'),
        'aria-describedby': store.useState('descriptionElementId'),
        role: store.useState('role'),
        ...FOCUSABLE_POPUP_PROPS,
        hidden: !mounted,
        onKeyDown: useDialogPopupKeyDown(),
        style: popupStyle,
      },
      elementProps,
    ],
    ref: [forwardedRef, popupRef, store.useStateSetter('popupElement')],
    stateAttributesMapping,
  });

  return (
    <FloatingFocusManager
      store={store}
      openInteractionType={store.useState('openMethod')}
      disabled={!mounted}
      closeOnFocusOut={!store.useState('disablePointerDismissal')}
      initialFocus={initialFocus}
      returnFocus={finalFocus}
      modal={store.useState('modal') !== false}
      restoreFocus="popup"
    >
      {element}
    </FloatingFocusManager>
  );
}
