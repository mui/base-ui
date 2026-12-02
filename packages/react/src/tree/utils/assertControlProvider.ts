import type { TreeStore } from '../store/TreeStore';
import type { TreeItemKind } from '../store/types';
import type { TreeGridPlugin } from '../grid/plugins/TreeGridPlugin';

/**
 * Throws when a part that only items with controls render is placed in a root
 * without `Tree.ControlProvider`.
 * `treePart` names the part a plain tree renders instead, if any.
 */
export function assertControlProvider(
  store: TreeStore<any, any>,
  part: string,
  treePart?: string,
): asserts store is TreeStore<any, any> & { grid: TreeGridPlugin<any> } {
  if (store.grid === undefined) {
    const fix =
      treePart === undefined
        ? 'Wrap <Tree.Root> in <Tree.ControlProvider>.'
        : `Render <Tree.${treePart}> instead, or wrap <Tree.Root> in <Tree.ControlProvider>.`;
    throw new Error(
      `Base UI: <Tree.${part}> must be placed in a <Tree.Root> wrapped in <Tree.ControlProvider>. ` +
        'Without the provider, the tree follows the tree pattern, whose items cannot contain cells or controls ' +
        `that the keyboard reaches. ${fix} ` +
        'See https://base-ui.com/react/components/tree#controls-inside-items',
    );
  }
}

// Each item kind's part.
export const ITEM_PARTS = { item: 'Item', checkbox: 'CheckboxItem', link: 'LinkItem' } as const;

// The part that replaces an item kind in an item with controls.
const CONTROL_PARTS = { checkbox: 'RowCheckbox', link: 'CellLink' } as const;

/** Throws when an item part that acts as a control renders in a root with `Tree.ControlProvider`. */
export function assertNoControlProvider(
  store: TreeStore<any, any>,
  kind: Exclude<TreeItemKind, 'item'>,
): void {
  if (store.grid !== undefined) {
    throw new Error(
      `Base UI: <Tree.${ITEM_PARTS[kind]}> cannot be placed in a <Tree.Root> wrapped in <Tree.ControlProvider>. ` +
        'Each item of such a tree is a row that holds its controls in a cell, so the item ' +
        'itself cannot act as one. ' +
        `Render <Tree.Item> with <Tree.${CONTROL_PARTS[kind]}> inside ` +
        '<Tree.Cell> instead. ' +
        'See https://base-ui.com/react/components/tree#controls-inside-items',
    );
  }
}
