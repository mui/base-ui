'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { EMPTY_OBJECT } from '@base-ui/utils/empty';
import { fastComponent } from '@base-ui/utils/fastHooks';
import { useListNavigationPopup } from '../../utils/popups/interactions/useListNavigation';
import type {
  UseListNavigationProps,
  useListNavigationTrigger,
} from '../../utils/popups/interactions/useListNavigation';
import type { HTMLProps } from '../../internals/types';
import { useDismiss } from '../../utils/popups/interactions/useDismiss';
import { useTypeahead } from '../../utils/popups/interactions/useTypeahead';
import { TYPEAHEAD_RESET_MS } from '../../internals/constants';
import { REASONS } from '../../internals/reasons';
import { mergeProps } from '../../merge-props';
import { FOCUSABLE_POPUP_PROPS } from '../../utils/popups/popupStoreUtils';
import { useMenuRootContext } from './MenuRootContext';

export const MenuPopupInteractions = fastComponent(function MenuPopupInteractions(props: {
  navigationOptions: UseListNavigationProps;
  triggerNavigation: ReturnType<typeof useListNavigationTrigger>;
  interactionTypeProps: HTMLProps;
  closeParentOnEsc: boolean;
}) {
  const { navigationOptions, triggerNavigation, interactionTypeProps, closeParentOnEsc } = props;
  const { store, virtualFocus } = useMenuRootContext();
  const listNavigation = useListNavigationPopup(store, navigationOptions, triggerNavigation);
  const parent = store.useState('parent');
  const { enabled, activeIndex } = navigationOptions;
  const { open } = triggerNavigation;

  // A long press can produce a compatibility mouse event just after it opens the context menu.
  const allowOutsidePressAt = React.useRef(0);
  useIsoLayoutEffect(() => {
    if (open && parent.type === 'context-menu') {
      allowOutsidePressAt.current = performance.now() + 500;
    }
  }, [open, parent.type]);

  const dismiss = useDismiss(store, {
    enabled,
    bubbles: { escapeKey: closeParentOnEsc && parent.type === 'menu' },
    outsidePress() {
      return (
        parent.type !== 'context-menu' ||
        store.context.lastOpenChangeEvent?.type === 'contextmenu' ||
        performance.now() >= allowOutsidePressAt.current
      );
    },
  });

  const typeahead = useTypeahead(store, {
    // Under virtual focus the input owns typing, so typeahead would race the filter query.
    enabled: enabled && !virtualFocus,
    listRef: store.context.itemLabels,
    elementsRef: store.context.itemDomElements,
    activeIndex,
    resetMs: TYPEAHEAD_RESET_MS,
    onMatch: (index, event) => {
      if (open && index !== activeIndex) {
        store.setActiveIndex(index, REASONS.keyboard, event.nativeEvent);
      }
    },
    onTyping(nextTyping) {
      store.context.typingRef.current = nextTyping;
    },
  });

  // Under virtual focus an element inside the popup holds real focus, so it takes the
  // navigation's reference props (`aria-activedescendant` and the key handling) and the trigger
  // keeps only the props that open the menu.
  const openTriggerProps = React.useMemo(() => {
    if (!virtualFocus) {
      return listNavigation.reference;
    }
    if (!listNavigation.trigger) {
      return EMPTY_OBJECT;
    }
    // Focusing the trigger while the menu is open must not seed the virtual highlight. This can
    // happen before a pointer press closes the menu in Safari.
    const { onFocus, ...rest } = listNavigation.trigger;
    return rest;
  }, [virtualFocus, listNavigation.reference, listNavigation.trigger]);

  const activeTriggerProps = React.useMemo(() => {
    const mergedProps = mergeProps(
      typeahead.reference,
      openTriggerProps,
      dismiss.reference,
      {
        onMouseMove() {
          store.set('allowMouseEnter', true);
        },
      },
      interactionTypeProps,
    );

    mergedProps['aria-haspopup'] = 'menu';
    mergedProps['aria-expanded'] = open;

    return mergedProps;
  }, [store, typeahead.reference, openTriggerProps, dismiss.reference, interactionTypeProps, open]);

  const popupProps = React.useMemo(
    () =>
      mergeProps(
        FOCUSABLE_POPUP_PROPS,
        {
          onMouseMove() {
            store.set('allowMouseEnter', true);
            if (parent.type === 'menu') {
              store.set('hoverEnabled', false);
            }
          },
          onClick() {
            if (store.select('hoverEnabled')) {
              store.set('hoverEnabled', false);
            }
          },
          onKeyDown(event: React.KeyboardEvent) {
            // The Menubar's CompositeRoot ignores keys from its portaled menus, so forward them
            // explicitly to move between the Menubar's menus.
            const relay = store.select('keyboardEventRelay');
            if (relay && !event.isPropagationStopped()) {
              relay(event);
            }
          },
        },
        typeahead.floating,
        listNavigation.floating,
        dismiss.floating,
      ),
    [parent.type, store, typeahead.floating, listNavigation.floating, dismiss.floating],
  );

  store.useSyncedValues({
    inputProps: virtualFocus ? (listNavigation.reference ?? EMPTY_OBJECT) : EMPTY_OBJECT,
    itemProps: listNavigation.item ?? EMPTY_OBJECT,
    activeTriggerProps,
    popupProps,
    dismissOnKeyDown: dismiss.trigger?.onKeyDown,
  });

  useIsoLayoutEffect(
    () => () => {
      store.context.typingRef.current = false;
      store.update({
        inputProps: EMPTY_OBJECT,
        itemProps: EMPTY_OBJECT,
        activeTriggerProps: EMPTY_OBJECT,
        popupProps: EMPTY_OBJECT,
        dismissOnKeyDown: undefined,
      });
    },
    [store],
  );

  return null;
});
