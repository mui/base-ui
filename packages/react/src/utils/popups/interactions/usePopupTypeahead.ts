'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { EMPTY_OBJECT } from '@base-ui/utils/empty';
import { contains } from '@base-ui/utils/shadowDom';
import type { ElementProps, PopupInteractionStore } from '../types';
import { useTypeahead } from './useTypeahead';
import type { UseTypeaheadProps } from './useTypeahead';

export interface UsePopupTypeaheadProps extends Omit<
  UseTypeaheadProps,
  'getLabel' | 'getCount' | 'getActiveIndex' | 'stopTypingKeys'
> {
  /**
   * The index of the active (focused or highlighted) item in the list.
   */
  activeIndex: number | null;
  /**
   * The selected item takes precedence over the active item when starting a search.
   * @default null
   */
  selectedIndex?: number | null | undefined;
  /**
   * A ref which contains all strings of the list items, by index.
   */
  listRef: React.RefObject<Array<string | null>>;
  /**
   * Whether the Hook is enabled, including all internal Effects and event
   * handlers.
   * @default true
   */
  enabled?: boolean | undefined;
}

/**
 * Typeahead for a popup and its trigger. While the popup is open, typing keys don't reach other
 * handlers. The typing session continues while focus moves between the trigger and the popup, and
 * resets when the popup opens, or when it closes with nothing selected. A closed trigger can
 * continue a search as its selection changes.
 * @see https://floating-ui.com/docs/useTypeahead
 */
export function usePopupTypeahead(
  store: PopupInteractionStore,
  props: UsePopupTypeaheadProps,
): ElementProps {
  const { listRef, activeIndex, enabled = true, selectedIndex = null } = props;

  const open = store.useState('open');

  const typeahead = useTypeahead({
    ...props,
    getActiveIndex: () => selectedIndex ?? activeIndex,
    getLabel: (index) => listRef.current[index],
    getCount: () => listRef.current.length,
    stopTypingKeys: open,
  });

  useIsoLayoutEffect(() => {
    if (open || selectedIndex === null) {
      typeahead.reset();
    }
  }, [open, selectedIndex, typeahead]);

  const elementProps = React.useMemo(() => {
    const sharedProps = {
      onKeyDown: typeahead.onKeyDown,
      onBlur(event: React.FocusEvent) {
        const next = event.relatedTarget as Element | null;

        // Keep the session if focus moves within the composite (reference <-> floating).
        if (
          !contains(store.select('anchorElement'), next) &&
          !contains(store.select('positionerElement'), next)
        ) {
          typeahead.endSession();
        }
      },
    };

    return { reference: sharedProps, floating: sharedProps };
  }, [store, typeahead]);

  return enabled ? elementProps : EMPTY_OBJECT;
}
