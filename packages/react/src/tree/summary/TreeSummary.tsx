'use client';
import * as React from 'react';
import { fastComponentRef } from '@base-ui/utils/fastHooks';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { warn } from '@base-ui/utils/warn';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useTreeRootContext } from '../root/TreeRootContext';
import { useTreeItemContext } from '../item/TreeItemContext';
import type { TreeStore } from '../store/TreeStore';
import type { TreeItemValue } from '../store/types';
import { TreeSummaryContext } from './TreeSummaryContext';

/**
 * Holds the name of an item, such as its icon and label.
 * Show the item's label in it: the label names the item for assistive technology.
 * With `<Tree.ActionProvider>`, it can also hold the item's `<Tree.LinkAction>` and
 * `<Tree.ItemExpansionTrigger>`.
 * In an item without `<Tree.Action>` parts, it spans the columns of the other items' controls.
 * Without a `<Tree.LinkAction>`, it takes focus itself when the item has controls or when it
 * spans the columns.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeSummary = fastComponentRef(function TreeSummary(
  componentProps: TreeSummary.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { className, render, style, ...elementProps } = componentProps;

  const store = useTreeRootContext();
  const itemValue = useTreeItemContext();
  const grid = store.grid;

  const registerRef = React.useCallback(
    (element: HTMLDivElement | null) =>
      element == null || grid == null
        ? undefined
        : grid.registerCell(itemValue, element, 'summary'),
    [grid, itemValue],
  );

  let labelCheckRef: React.RefObject<HTMLDivElement | null> | undefined;
  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    labelCheckRef = useLabelCheck(store, itemValue);
  }

  // Whether the row renders `Tree.Action` cells. Assumed until the row mounted, so a row
  // with controls renders once.
  const [hasControls, setHasControls] = React.useState(true);
  useIsoLayoutEffect(() => {
    if (grid == null) {
      return undefined;
    }
    const update = () => setHasControls(grid.hasControls(itemValue));
    // A summary that mounts in a row already mounted reads its cells now. Otherwise the row
    // notifies it once its cells registered.
    if (store.items.getItemDOMElement(itemValue) != null) {
      update();
    }
    return grid.subscribeToRow(itemValue, update);
  }, [store, grid, itemValue]);
  const columns = store.useState('maxCellCount');
  // The only cell of a row spans the columns of the others, so screen readers don't
  // announce it as the first of several.
  const spanning = grid != null && !hasControls && columns > 1;

  const state: TreeSummary.State = { spanning };

  const element = useRenderElement('div', componentProps, {
    state,
    ref: [forwardedRef, registerRef, labelCheckRef],
    // Like the row, a rowheader names the item. Its name comes from its content, so it keeps
    // the visible text of the item (label in name). The expansion trigger is part of that
    // content, so an expandable row's header reads "Expand Documents". An `aria-label` with the
    // item's label fixes that in NVDA and JAWS, but VoiceOver then reads the label and the
    // content: "Documents Expand Documents Documents". Hiding the trigger instead would leave
    // touch screen readers no way to expand the row.
    props: [
      grid == null
        ? undefined
        : { role: 'rowheader', 'aria-colspan': spanning ? columns : undefined },
      elementProps,
    ],
  });

  return <TreeSummaryContext.Provider value>{element}</TreeSummaryContext.Provider>;
});

const normalizeText = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Warns when the summary doesn't show the item's label, which names its row: speech
 * input users say what they see to reach it.
 */
function useLabelCheck(
  store: TreeStore<any, any>,
  itemValue: TreeItemValue,
): React.RefObject<HTMLDivElement | null> {
  const label = store.useState('itemLabel', itemValue);
  const elementRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    const text = normalizeText(elementRef.current?.textContent ?? '');
    // An empty summary, such as one that renders an icon only, has nothing to compare.
    if (text !== '' && label !== '' && !text.includes(normalizeText(label))) {
      warn(
        `The <Tree.Summary> of the item ${JSON.stringify(itemValue)} doesn't show its label "${label}".`,
        'The label names the item for assistive technology, so the name would differ from what the item shows.',
        'Render the label inside <Tree.Summary>, or make the label of the item match its content.',
      );
    }
  }, [label, itemValue]);
  return elementRef;
}

export interface TreeSummaryState {
  /**
   * Whether the summary spans the columns of the other items' controls, in an item without
   * controls.
   * Style it to cover them.
   */
  spanning: boolean;
}

export interface TreeSummaryProps extends BaseUIComponentProps<'div', TreeSummaryState> {}

export namespace TreeSummary {
  export type State = TreeSummaryState;
  export type Props = TreeSummaryProps;
}
