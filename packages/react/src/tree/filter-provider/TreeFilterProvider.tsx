'use client';
import * as React from 'react';
import { useControlled } from '@base-ui/utils/useControlled';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import type { BaseUIChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import type { REASONS } from '../../internals/reasons';
import { getTreeFilter } from '../utils/useTreeFilter';
import { TreeFilteringPlugin } from '../plugins/TreeFilteringPlugin';
import { TreeRootFeatureProvider } from '../root/TreeRootFeatures';
import type { TreeRootFeature } from '../root/TreeRootFeatures';
import type { TreeFilterFunction, TreeFilterMode } from '../store/types';
import { TreeFilterContext } from './TreeFilterContext';

/**
 * Enables filtering for the tree it wraps.
 * Add a `<Tree.Input>` inside `<Tree.Root>` to edit the query.
 * Keep it rendered, and pass an empty `value` to turn filtering off: adding or removing it
 * remounts the tree.
 * Doesn't render its own HTML element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export function TreeFilterProvider(props: TreeFilterProvider.Props): React.JSX.Element {
  const {
    children,
    value: valueProp,
    defaultValue = '',
    onValueChange,
    filter: filterProp,
    locale,
    filteredItems,
    mode = 'hide-non-matches',
  } = props;

  const [value, setValue] = useControlled({
    controlled: valueProp,
    default: defaultValue,
    name: 'FilterProvider',
    state: 'value',
  });

  const handleValueChange = useStableCallback(
    (nextValue: string, eventDetails: TreeFilterProvider.ChangeEventDetails) => {
      onValueChange?.(nextValue, eventDetails);
      if (!eventDetails.isCanceled) {
        setValue(nextValue);
      }
    },
  );

  const filter = filterProp === undefined ? getTreeFilter({ locale }).contains : filterProp;
  const query = value.trim();

  const feature = React.useMemo(
    (): TreeRootFeature => ({
      name: 'FilterProvider',
      install: TreeFilteringPlugin.install,
      state: { filterOptions: { query, filter, filteredItems, mode } },
    }),
    [query, filter, filteredItems, mode],
  );

  const contextValue = React.useMemo(
    () => ({ value, onValueChange: handleValueChange }),
    [value, handleValueChange],
  );

  return (
    <TreeRootFeatureProvider feature={feature}>
      {/* Without children, the feature provider can tell that it wraps no root. */}
      {children == null ? null : (
        <TreeFilterContext.Provider value={contextValue}>{children}</TreeFilterContext.Provider>
      )}
    </TreeRootFeatureProvider>
  );
}

export interface TreeFilterProviderProps {
  /**
   * The `<Tree.Root>` to filter.
   */
  children?: React.ReactNode;
  /**
   * The controlled filter query.
   * To render an uncontrolled query, use the `defaultValue` prop instead.
   */
  value?: string | undefined;
  /**
   * The uncontrolled filter query when the tree is initially rendered.
   * To render a controlled query, use the `value` prop instead.
   * @default ''
   */
  defaultValue?: string | undefined;
  /**
   * Event handler called when the filter query changes.
   */
  onValueChange?:
    ((value: string, eventDetails: TreeFilterProvider.ChangeEventDetails) => void) | undefined;
  /**
   * Returns whether an item matches the query, from the item's label, the trimmed query, and
   * the item.
   * The tree keeps the items it returns `true` for.
   * By default, an item matches when its label contains the query, ignoring case, accents, and
   * punctuation.
   * Keep the function stable across renders: a new function matches every item again.
   * Pass `null` to render the filtered items yourself.
   */
  filter?: TreeFilterFunction<any> | null | undefined;
  /**
   * The locale used to compare an item's label with the query.
   * Defaults to the user's runtime locale.
   */
  locale?: Intl.LocalesArgument | undefined;
  /**
   * The items that match the query, when you match them outside the tree, such as on a server.
   * Replaces `filter` when set.
   * Each item must also be in the tree's items.
   * An empty array matches nothing: pass `undefined` while there's no query.
   */
  filteredItems?: readonly any[] | undefined;
  /**
   * How the tree presents the items that don't match.
   * - `'hide-non-matches'`: shows only the matches, their ancestors, and their descendants.
   * - `'collapse-non-matches'`: shows every item, collapsing the branches without matches.
   * - `'expand-matches'`: shows every item, expanding the branches with matches.
   *
   * The expansion the filter forces doesn't change `expandedValue`.
   * @default 'hide-non-matches'
   */
  mode?: TreeFilterMode | undefined;
}

export type TreeFilterProviderChangeEventReason =
  | typeof REASONS.inputChange
  | typeof REASONS.inputClear
  | typeof REASONS.clearPress
  | typeof REASONS.escapeKey;

export type TreeFilterProviderChangeEventDetails =
  BaseUIChangeEventDetails<TreeFilterProviderChangeEventReason>;

export interface TreeFilterProviderState {}

export namespace TreeFilterProvider {
  export type State = TreeFilterProviderState;
  export type Props = TreeFilterProviderProps;
  export type ChangeEventReason = TreeFilterProviderChangeEventReason;
  export type ChangeEventDetails = TreeFilterProviderChangeEventDetails;
}
