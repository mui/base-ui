'use client';
import type * as React from 'react';
import { TreeRootFeatureProvider } from '../root/TreeRootFeatures';
import type { TreeRootFeature } from '../root/TreeRootFeatures';
import { TreeGridPlugin } from '../grid/plugins/TreeGridPlugin';

const CONTROL_FEATURE: TreeRootFeature = {
  name: 'ControlProvider',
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
export function TreeControlProvider(props: TreeControlProvider.Props): React.JSX.Element {
  return (
    <TreeRootFeatureProvider feature={CONTROL_FEATURE}>{props.children}</TreeRootFeatureProvider>
  );
}

export interface TreeControlProviderProps {
  /**
   * The `Root` whose items hold controls.
   */
  children?: React.ReactNode;
}

export interface TreeControlProviderState {}

export namespace TreeControlProvider {
  export type State = TreeControlProviderState;
  export type Props = TreeControlProviderProps;
}
