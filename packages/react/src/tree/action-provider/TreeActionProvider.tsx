'use client';
import type * as React from 'react';
import { TreeRootFeatureProvider } from '../root/TreeRootFeatures';
import type { TreeRootFeature } from '../root/TreeRootFeatures';
import { TreeGridPlugin } from '../grid/plugins/TreeGridPlugin';

const CONTROL_FEATURE: TreeRootFeature = {
  name: 'ActionProvider',
  install: TreeGridPlugin.install,
  // As in the APG grid pattern, Tab back into the grid returns to where focus left it.
  state: { focusReturnsToLastItem: true },
};

/**
 * Lets the items of the tree it wraps hold links and controls that the keyboard reaches, such
 * as buttons and inputs.
 * Keep it rendered for the tree's whole lifetime: adding or removing it remounts the tree.
 * It combines with `<Tree.FilterProvider>` in either order.
 * Doesn't render its own HTML element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export function TreeActionProvider(props: TreeActionProvider.Props): React.JSX.Element {
  return (
    <TreeRootFeatureProvider feature={CONTROL_FEATURE}>{props.children}</TreeRootFeatureProvider>
  );
}

export interface TreeActionProviderProps {
  /**
   * The `<Tree.Root>` whose items hold controls.
   */
  children?: React.ReactNode;
}

export interface TreeActionProviderState {}

export namespace TreeActionProvider {
  export type State = TreeActionProviderState;
  export type Props = TreeActionProviderProps;
}
