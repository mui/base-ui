'use client';
import * as React from 'react';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { warn } from '@base-ui/utils/warn';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { VirtualizerHostProvider } from '../../virtualizer/host';
import type { VirtualizerHost, VirtualizerHostState } from '../../virtualizer/host';
import { ListboxItemsContext } from '../root/ListboxItemsContext';
import { useListboxRootContext } from '../root/ListboxRootContext';

/**
 * Publishes the listbox's `items` to a `<Virtualizer>` rendered in the list. It's a component of
 * its own so that the list doesn't render again whenever focus moves to another item.
 */
export function ListboxVirtualizerHost(props: { children: React.ReactNode }) {
  const store = useListboxRootContext();
  const items = React.useContext(ListboxItemsContext);
  const focusedIndex = store.useState('focusedIndex', items);

  const warnUnsupportedConfiguration = useStableCallback(() => {
    if (!items) {
      warn('<Virtualizer> requires the `items` prop on <Listbox.Root>.');
    }
    if (store.state.orientation === 'horizontal') {
      warn(
        '<Virtualizer> lays items out vertically, so it does not support a <Listbox.Root> with ' +
          '`orientation="horizontal"`. Remove the `orientation` prop or the virtualizer.',
      );
    }
  });

  const host = React.useMemo<VirtualizerHost>(
    () => ({
      componentName: 'Listbox',
      registry: store.context.virtualizationRegistry,
      rendersItemPart: true,
      warnUnsupportedConfiguration:
        process.env.NODE_ENV === 'production' ? undefined : warnUnsupportedConfiguration,
    }),
    [store, warnUnsupportedConfiguration],
  );

  const state = React.useMemo<VirtualizerHostState>(
    () => ({
      // Keeps the focused item rendered, so it keeps focus when the user scrolls away from it. The
      // store scrolls to an item itself when it moves focus there: whether to scroll depends on
      // how focus got to the item, and the user can navigate to the same item twice.
      activeIndex: focusedIndex === null ? null : { index: focusedIndex, scroll: false },
      groups: items?.groups,
      items: items?.data ?? EMPTY_ARRAY,
    }),
    [focusedIndex, items],
  );

  return (
    <VirtualizerHostProvider host={host} state={state}>
      {props.children}
    </VirtualizerHostProvider>
  );
}
