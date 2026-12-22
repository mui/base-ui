'use client';
import * as React from 'react';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { warn } from '@base-ui/utils/warn';
import type { TreeStore } from '../store/TreeStore';
import type { TreeState } from '../store/types';
import { TreeRootContext } from './TreeRootContext';

export type TreeRootFeatureState = Pick<TreeState, 'filterOptions' | 'focusReturnsToLastItem'>;

/** Only the provider imports the feature's implementation, so trees without it don't bundle it. */
export interface TreeRootFeature {
  name: string;
  install?: ((store: TreeStore<any, any>) => void) | undefined;
  /** Synced in the same update as the root's props, so new items never mix with stale state. */
  state?: TreeRootFeatureState | undefined;
}

/** Each root resets it, so a tree nested in another tree's items doesn't inherit the features. */
export const TreeRootFeaturesContext = React.createContext<readonly TreeRootFeature[]>(EMPTY_ARRAY);

function warnMisplacedProvider(name: string) {
  warn(
    `<Tree.${name}> has no effect inside <Tree.Root>.`,
    'Providers configure the tree they wrap.',
    `Render <Tree.${name}> around <Tree.Root> instead.`,
  );
}

export function TreeRootFeatureProvider(props: TreeRootFeatureProvider.Props) {
  const { feature, children } = props;
  const parentFeatures = React.useContext(TreeRootFeaturesContext);
  const features = React.useMemo(() => [...parentFeatures, feature], [parentFeatures, feature]);

  // A provider without children can't wrap a root, so inside a root it's misplaced.
  const rootStore = React.useContext(TreeRootContext);
  const misplaced = children == null && rootStore !== undefined;
  React.useEffect(() => {
    if (process.env.NODE_ENV !== 'production' && misplaced) {
      warnMisplacedProvider(feature.name);
    }
  }, [misplaced, feature.name]);

  return (
    <TreeRootFeaturesContext.Provider value={features}>{children}</TreeRootFeaturesContext.Provider>
  );
}

export namespace TreeRootFeatureProvider {
  export interface Props {
    feature: TreeRootFeature;
    children?: React.ReactNode;
  }
}

/** The root resets the features it applies, so any a list still sees is misplaced inside it. */
export function useWarnMisplacedTreeRootFeatures() {
  const features = React.useContext(TreeRootFeaturesContext);
  React.useEffect(() => {
    if (process.env.NODE_ENV !== 'production') {
      for (const feature of features) {
        warnMisplacedProvider(feature.name);
      }
    }
  }, [features]);
}
