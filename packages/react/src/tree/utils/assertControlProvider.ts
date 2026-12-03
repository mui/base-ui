import type { TreeStore } from '../store/TreeStore';
import type { TreeGridPlugin } from '../grid/plugins/TreeGridPlugin';

/**
 * Throws when a part that only items with controls render is placed in a root
 * without `Tree.ControlProvider`.
 */
export function assertControlProvider(
  store: TreeStore<any, any>,
  part: string,
): asserts store is TreeStore<any, any> & { grid: TreeGridPlugin<any> } {
  if (store.grid === undefined) {
    throw new Error(
      `Base UI: <Tree.${part}> must be placed in a <Tree.Root> wrapped in <Tree.ControlProvider>. ` +
        'Without the provider, the tree follows the tree pattern, whose items cannot contain cells or controls ' +
        'that the keyboard reaches. Wrap <Tree.Root> in <Tree.ControlProvider>. ' +
        'See https://base-ui.com/react/components/tree#controls-inside-items',
    );
  }
}
