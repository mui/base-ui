'use client';
import type * as React from 'react';
import { TreeRootFeatureProvider } from '../root/TreeRootFeatures';
import type { TreeRootFeature } from '../root/TreeRootFeatures';
import { TreeGridPlugin } from '../grid/plugins/TreeGridPlugin';

const CONTROL_FEATURE: TreeRootFeature = {
  name: 'ActionProvider',
  install: TreeGridPlugin.install,
};

/**
 * Lets the items of the tree it wraps hold controls that the keyboard reaches,
 * such as buttons, inputs, and links.
 * The tree then follows the tree grid pattern for its whole lifetime.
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
   * The `Root` whose items hold controls.
   */
  children?: React.ReactNode;
}

export interface TreeActionProviderState {}

export namespace TreeActionProvider {
  export type State = TreeActionProviderState;
  export type Props = TreeActionProviderProps;
}
