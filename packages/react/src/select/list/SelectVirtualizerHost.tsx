'use client';
import * as React from 'react';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { warn } from '@base-ui/utils/warn';
import type { BaseUIComponentProps, HTMLProps } from '../../internals/types';
import { shouldScrollActiveIntoView } from '../../internals/list/scrollActivation';
import { mergeProps } from '../../merge-props';
import { styleDisableScrollbar } from '../../utils/styles';
import { VirtualizerHostProvider } from '../../virtualizer/host';
import type { VirtualizerHost, VirtualizerHostState } from '../../virtualizer/host';
import { useSelectPositionerContext } from '../positioner/SelectPositionerContext';
import { useSelectRootContext } from '../root/SelectRootContext';

interface SelectVirtualizerHostProps {
  children: React.ReactNode;
  /** The list's own handler, which moves to the virtualizer since that's what scrolls. */
  onScroll: BaseUIComponentProps<'div', {}>['onScroll'];
}

/**
 * Publishes the select's `items` to a `<Virtualizer>` rendered in the list. It's a component of its
 * own so that the list doesn't render again whenever the highlight moves.
 */
export function SelectVirtualizerHost(props: SelectVirtualizerHostProps) {
  const { children, onScroll } = props;

  const store = useSelectRootContext();
  const { collection, alignItemWithTriggerExplicit } = useSelectPositionerContext();
  const activeIndex = store.useField('activeIndex');
  const highlightType = store.useField('highlightType');
  const hasScrollArrows = store.useField('hasScrollArrows');
  const openMethod = store.useField('openMethod');

  const hidesScrollbar = hasScrollArrows && openMethod !== 'touch';

  const warnUnsupportedConfiguration = useStableCallback(() => {
    if (collection.problem === 'missing') {
      warn('<Virtualizer> requires the `items` prop on <Select.Root>.');
    } else if (collection.problem === 'record') {
      warn(
        '<Virtualizer> requires the `items` prop on <Select.Root> to be an array. A label map has ' +
          'no ordering the list can window; pass an array of values, or of `{ label, value }` ' +
          'entries.',
      );
    }
    if (alignItemWithTriggerExplicit) {
      warn(
        '<Select.Positioner> received `alignItemWithTrigger`, which a list rendered by ' +
          '<Virtualizer> does not support, even with `enabled={false}`. It has been turned off.',
      );
    }
  });

  // Kept free of reactive state: <Select.Item> reads this to detect that it is inside a list.
  const host = React.useMemo<VirtualizerHost>(
    () => ({
      componentName: 'Select',
      registry: store.context.virtualizationRegistry,
      rendersItemPart: true,
      warnUnsupportedConfiguration:
        process.env.NODE_ENV === 'production' ? undefined : warnUnsupportedConfiguration,
    }),
    [store, warnUnsupportedConfiguration],
  );

  const scrollportProps = React.useMemo<HTMLProps>(
    () =>
      mergeProps<'div'>(
        {
          className: hidesScrollbar ? styleDisableScrollbar.className : undefined,
          onScroll(event) {
            store.context.scrollHandlerRef.current?.(event.currentTarget);
          },
        },
        { onScroll },
      ),
    [hidesScrollbar, onScroll, store],
  );

  const state = React.useMemo<VirtualizerHostState>(
    () => ({
      // The scroll decision travels with the index it belongs to: a highlight the pointer moved
      // leaves the viewport alone.
      activeIndex:
        activeIndex === null
          ? null
          : { index: activeIndex, scroll: shouldScrollActiveIntoView(highlightType) },
      groups: collection.groups,
      items: collection.items,
      scrollportProps,
    }),
    [activeIndex, collection, highlightType, scrollportProps],
  );

  return (
    <VirtualizerHostProvider host={host} state={state}>
      {children}
    </VirtualizerHostProvider>
  );
}
