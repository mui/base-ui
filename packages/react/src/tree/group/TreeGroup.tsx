'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useItemRegistry } from '../../internals/useItemRegistry';
import { useTreeRootContext } from '../root/TreeRootContext';
import { TreeRowsContext } from '../list/TreeRowsContext';
import { selectors } from '../store/selectors';
import type { TreeItemId } from '../store/types';
import { DOCS_SLUGS, getTreeNamespace, LIST_PARTS } from '../utils/assertTreeKind';
import { TreeGroupContext } from './TreeGroupContext';

/**
 * Groups related top-level items with the corresponding label.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeGroup = React.forwardRef(function TreeGroup(
  componentProps: TreeGroup.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render, className, style, ...elementProps } = componentProps;

  const store = useTreeRootContext();
  if (React.useContext(TreeRowsContext) === store) {
    const tree = getTreeNamespace(store);
    const list = `<${tree}.${LIST_PARTS[tree]}>`;
    throw new Error(
      `Base UI: <${tree}.Group> cannot be placed in the function child of ${list}. ` +
        'The function renders one item at a time, so a group in it would hold a single item. ' +
        `Render the items as children of ${list} and wrap them in <${tree}.Group> instead. ` +
        `See https://base-ui.com/react/components/${DOCS_SLUGS[tree]}#groups`,
    );
  }

  const [labelId, setLabelId] = React.useState<string | undefined>();

  // Collects the group's top-level items, which the store keys by this symbol.
  const { items, registerItem } = useItemRegistry<TreeItemId, true>();
  const group = useRefWithInit(() => Symbol('Tree.Group')).current;

  useIsoLayoutEffect(() => {
    store.setGroupItems(group, items);
  }, [store, group, items]);

  useIsoLayoutEffect(() => {
    return () => store.setGroupItems(group, undefined);
  }, [store, group]);

  const hidden = useStore(store, selectors.isGroupHidden, group);

  const contextValue: TreeGroupContext = React.useMemo(
    () => ({ store, setLabelId, registerItem }),
    [store, registerItem],
  );

  const element = useRenderElement('div', componentProps, {
    ref: forwardedRef,
    props: [
      {
        role: store.grid === undefined ? 'group' : 'rowgroup',
        // An empty id on the label's `render` element leaves nothing to reference.
        'aria-labelledby': labelId || undefined,
        // Stays mounted while the filter hides every item, so its items stay registered.
        hidden: hidden || undefined,
      },
      elementProps,
    ],
  });

  return <TreeGroupContext.Provider value={contextValue}>{element}</TreeGroupContext.Provider>;
});

export interface TreeGroupState {}

export interface TreeGroupProps extends BaseUIComponentProps<'div', TreeGroupState> {}

export namespace TreeGroup {
  export type State = TreeGroupState;
  export type Props = TreeGroupProps;
}
