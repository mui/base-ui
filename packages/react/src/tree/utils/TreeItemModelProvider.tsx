import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import type { TreeItemValue } from '../store/types';

import { selectors } from '../store/selectors';
import type { TreeStore } from '../store/TreeStore';

export const TreeItemModelProvider = React.memo(function TreeItemModelProvider(props: {
  store: TreeStore<any, any>;
  itemValue: TreeItemValue;
  /**
   * The model of controlled `items`, which reaches the store after the rows render.
   * `undefined` for uncontrolled items, and for an item the new `items` removed.
   */
  model: unknown;
  children: (item: any) => React.ReactNode;
}) {
  const storeModel = useStore(props.store, selectors.itemModel, props.itemValue);
  return props.children(props.model ?? storeModel) as React.JSX.Element;
});
