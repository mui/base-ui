'use client';
import * as React from 'react';
import { ownerDocument } from '@base-ui/utils/owner';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useCompositeListContext } from '../internals/composite/list/CompositeListContext';
import { useCompositeItem } from '../internals/composite/item/useCompositeItem';
import { useRenderElement } from '../internals/useRenderElement';
import type { BaseUIEvent, HTMLProps } from '../internals/types';
import type { MenuTrigger } from '../menu/trigger/MenuTrigger';
import { useFocus } from '../utils/popups/interactions/useFocus';
import { pressableTriggerOpenStateMapping } from '../utils/popups/popupStateMapping';
import type { PopupInteractionStore } from '../utils/popups/types';

interface MenubarTriggerProps {
  componentProps: Pick<MenuTrigger.Props, 'render' | 'className' | 'style'>;
  store: PopupInteractionStore;
  state: MenuTrigger.State;
  focusEnabled: boolean;
  refs: React.Ref<HTMLElement>[];
  getProps: (
    menubarProps: HTMLProps,
  ) => (HTMLProps | ((props: HTMLProps) => HTMLProps) | undefined)[];
}

export function MenubarTrigger(props: MenubarTriggerProps) {
  const { store, focusEnabled, state, refs, getProps } = props;
  const { compositeProps, compositeRef } = useCompositeItem();
  const { invalidate } = useCompositeListContext();
  const focusProps = useFocus(store, { enabled: focusEnabled });
  const ignoreClickRef = React.useRef(false);

  useIsoLayoutEffect(() => {
    invalidate();
  }, [invalidate, state.disabled]);

  // Menubar opens a menu on mousedown and closes it on click. Ignore the click
  // from the opening press even if the menu has already rendered as open.
  const triggerProps = getProps({
    role: 'menuitem',
    onMouseDown(event) {
      if (!state.open) {
        ignoreClickRef.current = true;
        ownerDocument(event.currentTarget).addEventListener(
          'click',
          () => {
            ignoreClickRef.current = false;
          },
          { once: true },
        );
      }
    },
    onClick(event: BaseUIEvent<React.MouseEvent>) {
      if (ignoreClickRef.current) {
        ignoreClickRef.current = false;
        event.preventBaseUIHandler();
      }
    },
  });

  return useRenderElement('button', props.componentProps, {
    state,
    ref: [compositeRef, ...refs],
    props: [compositeProps, focusProps.reference, ...triggerProps],
    stateAttributesMapping: pressableTriggerOpenStateMapping,
  });
}
