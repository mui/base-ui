'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { warn } from '@base-ui/utils/warn';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useTreeRootContext } from '../root/TreeRootContext';
import { TreeRowsContext } from '../list/TreeRowsContext';
import { selectors } from '../store/selectors';
import { DOCS_SLUGS, getTreeNamespace, LIST_PARTS } from '../utils/assertTreeKind';
import { TreeGroupContext } from './TreeGroupContext';

/**
 * Groups related tree items with the corresponding label.
 * Hidden while the filter hides all of its items.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeGroup = React.forwardRef(function TreeGroup(
  componentProps: TreeGroup.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render, className, style, items, ...elementProps } = componentProps;

  const store = useTreeRootContext();
  const tree = getTreeNamespace(store);
  if (React.useContext(TreeRowsContext) === store) {
    const list = `<${tree}.${LIST_PARTS[tree]}>`;
    throw new Error(
      `Base UI: <${tree}.Group> cannot be placed in the function child of ${list}. ` +
        'The function renders one item at a time, so a group in it would hold a single item. ' +
        `Render the items as children of ${list} and wrap them in <${tree}.Group> instead. ` +
        `See https://base-ui.com/react/components/${DOCS_SLUGS[tree]}#grouped`,
    );
  }

  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const ungrouped = useStore(store, selectors.hasUngroupedItems);
    // eslint-disable-next-line react-hooks/rules-of-hooks
    React.useEffect(() => {
      if (ungrouped) {
        warn(
          `a <${tree}.Group> is rendered, but the items of <${tree}.Root> aren't grouped, so ` +
            'screen readers announce the position of each top-level item among all of them ' +
            'instead of within its group. Pass an array of groups, each with an `items` array, ' +
            `to \`${tree}.createItems()\`. ` +
            `See https://base-ui.com/react/components/${DOCS_SLUGS[tree]}#grouped`,
        );
      }
    }, [ungrouped, tree]);
  }

  const [labelId, setLabelId] = React.useState<string | undefined>();
  const hidden = useStore(store, selectors.isGroupHidden, items);

  const contextValue: TreeGroupContext = React.useMemo(() => ({ setLabelId }), []);

  const element = useRenderElement('div', componentProps, {
    ref: forwardedRef,
    props: [
      {
        role: store.grid === undefined ? 'group' : 'rowgroup',
        // An empty id on the label's `render` element leaves nothing to reference.
        'aria-labelledby': labelId || undefined,
        hidden: hidden || undefined,
      },
      elementProps,
    ],
  });

  return <TreeGroupContext.Provider value={contextValue}>{element}</TreeGroupContext.Provider>;
});

export interface TreeGroupState {}

export interface TreeGroupProps extends BaseUIComponentProps<'div', TreeGroupState> {
  /**
   * The items of this group: `group.items` from the groups passed to `createItems()`.
   * The group hides while the filter hides all of them.
   */
  items?: readonly any[] | undefined;
}

export namespace TreeGroup {
  export type State = TreeGroupState;
  export type Props = TreeGroupProps;
}
