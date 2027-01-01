'use client';
import * as React from 'react';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { warn } from '@base-ui/utils/warn';
import { shouldScrollActiveIntoView } from '../../internals/list/scrollActivation';
import { isGroupedItems } from '../../internals/resolveValueLabel';
import { VirtualizerHostProvider } from '../../virtualizer/host';
import type { VirtualizerHost, VirtualizerHostState } from '../../virtualizer/host';
import {
  useComboboxDerivedItemsContext,
  useComboboxRootContext,
} from '../root/ComboboxRootContext';

/**
 * Publishes the filtered items to a `<Virtualizer>` rendered in the list. It's a component of its
 * own so that reading the highlight here doesn't re-render the list. The list still follows the
 * highlight when the input is inside the popup, for its `aria-activedescendant`.
 */
export function ComboboxVirtualizerHost(props: { children: React.ReactNode }) {
  const store = useComboboxRootContext();
  const { filteredItems, flatFilteredItems, hasItems } = useComboboxDerivedItemsContext();

  const activeIndex = store.useField('activeIndex');
  const highlightType = store.useField('highlightType');
  const renderAllRows = store.useField('renderAllRows');
  const { componentName, virtualizationRegistry } = store.context;

  // Reads the flags at call time, so it stays stable while reporting the current configuration.
  const warnUnsupportedConfiguration = useStableCallback(() => {
    if (!hasItems) {
      warn(`<Virtualizer> requires the \`items\` prop on <${componentName}.Root>.`);
    }
    if (store.state.externallyVirtualized) {
      warn(
        `<${componentName}.Root> must not use the \`virtualized\` prop together with ` +
          '<Virtualizer>. The prop is only for external virtualization.',
      );
    }
    if (store.state.grid) {
      warn('<Virtualizer> does not currently support grid mode. Use a flat listbox instead.');
    }
  });

  // Kept free of reactive state: <Combobox.Item> reads this to detect that it is inside a list.
  const host = React.useMemo<VirtualizerHost>(
    () => ({
      componentName,
      registry: virtualizationRegistry,
      rendersItemPart: true,
      warnUnsupportedConfiguration:
        process.env.NODE_ENV === 'production' ? undefined : warnUnsupportedConfiguration,
    }),
    [componentName, virtualizationRegistry, warnUnsupportedConfiguration],
  );

  const state = React.useMemo<VirtualizerHostState>(
    () => ({
      // The scroll decision travels with the index it belongs to: a highlight the pointer moved
      // leaves the viewport alone.
      activeIndex:
        activeIndex == null
          ? null
          : { index: activeIndex, scroll: shouldScrollActiveIntoView(highlightType) },
      // The filtered collection's own shape decides, rather than that of `items`: an externally
      // supplied `filteredItems` need not share it. The flat items are derived from this same
      // partition, so the two always agree.
      groups: isGroupedItems(filteredItems) ? filteredItems : undefined,
      items: flatFilteredItems,
      // Combobox mounts the whole collection so autofill can read rendered labels; the virtualizer
      // only needs to know that windowing is off for the duration.
      windowingSuspended: renderAllRows,
    }),
    [activeIndex, filteredItems, flatFilteredItems, highlightType, renderAllRows],
  );

  return (
    <VirtualizerHostProvider host={host} state={state}>
      {props.children}
    </VirtualizerHostProvider>
  );
}
