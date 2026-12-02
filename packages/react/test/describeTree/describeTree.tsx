import * as React from 'react';
import { describe } from 'vitest';
import { act, within } from '@mui/internal-test-utils';
import { activeElement } from '@base-ui/utils/shadowDom';
import { ownerDocument } from '@base-ui/utils/owner';
import { createRenderer } from '../createRenderer';
import type { BaseUIRenderResult } from '../createRenderer';
import { Tree } from '../../src/tree';
import type { TreeDefaultItem, TreeItemId, TreeRootActions } from '../../src/tree/store/types';

// Without the state callbacks, whose state differs between the item parts.
type ItemPartProps = Omit<Tree.Item.Props, 'className' | 'style' | 'render'>;

/** The parts of a kind, for tests that render their own tree. */
interface DescribeTreeParts {
  Root: typeof Tree.Root;
  List: typeof Tree.List;
  /** A `Tree.Item`, with its content in a `Tree.Cell` when the root holds controls. */
  Item: React.ComponentType<ItemPartProps>;
  /** A `Tree.CheckboxItem`, or a `Tree.Item` with a `Tree.RowCheckbox` in its cell when the root holds controls. */
  CheckboxItem: React.ComponentType<ItemPartProps>;
}

interface TreeKindAdapter {
  name: 'Tree' | 'Tree with ControlProvider';
  /** Whether the root is wrapped in `Tree.ControlProvider`, so its items hold cells. */
  controls: boolean;
  parts: DescribeTreeParts;
  roles: { root: string; item: string; group: string };
  /** The element that reports the checkbox state of an item. */
  getCheckbox: (item: HTMLElement) => HTMLElement | null;
}

function TreeCheckboxItem(props: ItemPartProps) {
  const { children, ...other } = props;
  return (
    <Tree.CheckboxItem {...other}>
      <Tree.CheckboxItemIndicator />
      {children}
    </Tree.CheckboxItem>
  );
}

function ControlProviderRoot<
  TItem = Tree.DefaultItem,
  Multiple extends boolean | 'opt-in' | undefined = false,
>(props: Tree.Root.Props<TItem, Multiple>) {
  return (
    <Tree.ControlProvider>
      <Tree.Root {...props} />
    </Tree.ControlProvider>
  );
}

function CellItem(props: ItemPartProps) {
  const { children, ...other } = props;
  return (
    <Tree.Item {...other}>
      <Tree.Cell>{children}</Tree.Cell>
    </Tree.Item>
  );
}

function RowCheckboxItem(props: ItemPartProps) {
  const { children, ...other } = props;
  return (
    <Tree.Item {...other}>
      <Tree.Cell>
        <Tree.RowCheckbox>
          <Tree.RowCheckboxIndicator />
        </Tree.RowCheckbox>
        {children}
      </Tree.Cell>
    </Tree.Item>
  );
}

const KINDS: TreeKindAdapter[] = [
  {
    name: 'Tree',
    controls: false,
    parts: { Root: Tree.Root, List: Tree.List, Item: Tree.Item, CheckboxItem: TreeCheckboxItem },
    roles: { root: 'tree', item: 'treeitem', group: 'group' },
    getCheckbox: (item) => item,
  },
  {
    name: 'Tree with ControlProvider',
    controls: true,
    parts: {
      Root: ControlProviderRoot,
      List: Tree.List,
      Item: CellItem,
      CheckboxItem: RowCheckboxItem,
    },
    roles: { root: 'treegrid', item: 'row', group: 'rowgroup' },
    getCheckbox: (item) => item.querySelector<HTMLElement>('[role="checkbox"]'),
  },
];

export interface DescribeTreeItem {
  id: TreeItemId;
  label?: string;
  disabled?: boolean;
  children?: readonly DescribeTreeItem[];
}

export interface DescribeTreeRendererUtils {
  getRoot: () => HTMLElement;
  getAllTreeItemIds: () => string[];
  getFocusedItemId: () => string | null;
  getItemRoot: (id: TreeItemId) => HTMLElement;
  /** The item whose accessible name is `label`. */
  getItemByLabel: (label: string) => HTMLElement;
  /** The `Tree.Group` whose accessible name is `label`. */
  getGroupByLabel: (label: string) => HTMLElement;
  /** The element that reports the checkbox state: the checkbox item, or the row's checkbox. */
  getItemCheckbox: (id: TreeItemId) => HTMLElement;
  getItemExpansionTrigger: (id: TreeItemId) => HTMLElement | null;
  getItemText: (id: TreeItemId) => HTMLElement | null;
  isItemExpanded: (id: TreeItemId) => boolean;
  isItemSelected: (id: TreeItemId) => boolean;
  getSelectedTreeItems: () => string[];
}

export interface DescribeTreeRendererReturnValue extends DescribeTreeRendererUtils {
  actionsRef: React.RefObject<TreeRootActions | null>;
  user: BaseUIRenderResult['user'];
  setProps: (props: object) => Promise<void>;
  setItems: (items: readonly DescribeTreeItem[]) => Promise<void>;
}

/**
 * Renders the tree. `filterValue`, `filter`, `filteredItems`, and `filterMode`
 * wrap it in a controlled `Tree.FilterProvider` (as `value`, `filter`,
 * `filteredItems`, and `mode`) when any of them is passed to the first render.
 */
type DescribeTreeRenderer = (params: {
  items: readonly DescribeTreeItem[];
  checkboxSelection?: boolean;
  [key: string]: any;
}) => Promise<DescribeTreeRendererReturnValue>;

/** Renders a tree built from `parts`. */
type DescribeTreeElementRenderer = (
  element: Parameters<ReturnType<typeof createRenderer>['render']>[0],
) => Promise<BaseUIRenderResult & DescribeTreeRendererUtils>;

const FILTER_PROPS = ['filterValue', 'filter', 'filteredItems', 'filterMode'];

function getUtils(result: BaseUIRenderResult, kind: TreeKindAdapter): DescribeTreeRendererUtils {
  const { roles } = kind;

  const getRoot = () => {
    const root = result.container.querySelector(`[role="${roles.root}"]`);
    if (!root) {
      throw new Error(`Could not find the ${roles.root} root`);
    }
    return root as HTMLElement;
  };

  const getAllTreeItemIds = () =>
    Array.from(result.container.querySelectorAll(`[role="${roles.item}"]`)).map(
      (item) => (item as HTMLElement).dataset.itemId!,
    );

  /**
   * The item that really holds DOM focus.
   *
   * Deliberately *not* read from `data-highlighted`: that is store state, and
   * resolving it first let a bug that moves the store without moving focus pass
   * every suite built on this helper.
   */
  const getFocusedItemId = () => {
    const active = activeElement(ownerDocument(result.container));
    if (!active || active.getAttribute('role') !== roles.item) {
      return null;
    }
    return (active as HTMLElement).dataset.itemId ?? null;
  };

  const getItemRoot = (id: TreeItemId) => {
    const item = result.container.querySelector(`[data-item-id="${CSS.escape(String(id))}"]`);
    if (!item) {
      throw new Error(`Could not find item with id "${id}"`);
    }
    return item as HTMLElement;
  };

  const getItemByLabel = (label: string) =>
    within(result.container).getByRole(roles.item, { name: label });

  const getGroupByLabel = (label: string) =>
    within(result.container).getByRole(roles.group, { name: label });

  const getItemCheckbox = (id: TreeItemId) => {
    const checkbox = kind.getCheckbox(getItemRoot(id));
    if (!checkbox) {
      throw new Error(`Could not find the checkbox of item "${id}"`);
    }
    return checkbox;
  };

  const getItemExpansionTrigger = (id: TreeItemId): HTMLElement | null => {
    const item = getItemRoot(id);
    return item.querySelector<HTMLElement>('button');
  };

  const getItemText = (id: TreeItemId): HTMLElement | null => {
    const item = getItemRoot(id);
    return item.querySelector<HTMLElement>('[data-testid=text]');
  };

  const isItemExpanded = (id: TreeItemId) =>
    getItemRoot(id).getAttribute('aria-expanded') === 'true';

  // A checkbox item reports its selection with `aria-checked`, a row with `aria-selected`.
  const isItemSelected = (id: TreeItemId) => {
    const item = getItemRoot(id);
    return (
      item.getAttribute('aria-selected') === 'true' || item.getAttribute('aria-checked') === 'true'
    );
  };

  const getSelectedTreeItems = () =>
    Array.from(
      result.container.querySelectorAll(
        `[role="${roles.item}"][aria-selected="true"], [role="${roles.item}"][aria-checked="true"]`,
      ),
    ).map((item) => (item as HTMLElement).dataset.itemId!);

  return {
    getRoot,
    getAllTreeItemIds,
    getFocusedItemId,
    getItemRoot,
    getItemByLabel,
    getGroupByLabel,
    getItemCheckbox,
    getItemExpansionTrigger,
    getItemText,
    isItemExpanded,
    isItemSelected,
    getSelectedTreeItems,
  };
}

/** Registers the suite once for a plain `Tree`, and once for one wrapped in `Tree.ControlProvider`. */
export function describeTree(
  message: string,
  testRunner: (params: {
    render: DescribeTreeRenderer;
    renderElement: DescribeTreeElementRenderer;
    /** Renders the element to a string, as on the server, into a container in the document. */
    renderToString: ReturnType<typeof createRenderer>['renderToString'];
    parts: DescribeTreeParts;
    /** Whether the root is wrapped in `Tree.ControlProvider`, so its items hold cells. */
    controls: boolean;
  }) => void,
) {
  describe.each(KINDS)(`${message} ($name)`, (kind) => {
    const { render: baseRender, renderToString } = createRenderer();
    const { parts } = kind;

    /**
     * A root wired up the way a real controlled consumer is: it renders the
     * `items` it is given, and feeds every reported change straight back in.
     *
     * The harness has to do this because `items` is a controlled prop — a tree that
     * is handed `items` and no `onItemsChange` deliberately refuses to change itself,
     * which would make every mutation test here silently assert nothing. `setItems`
     * (i.e. `setProps`) still drives the tree from the outside, and wins.
     */
    function FilterableTreeRoot(props: any) {
      const { filterValue, filter, filteredItems, filterMode, ...other } = props;
      // Decided once: adding the provider later would remount the tree.
      const [filterable] = React.useState(() => FILTER_PROPS.some((key) => key in props));
      const root = <ControlledTreeRoot {...other} />;
      if (!filterable) {
        return root;
      }
      return (
        <Tree.FilterProvider
          value={filterValue ?? ''}
          filter={filter}
          filteredItems={filteredItems}
          mode={filterMode}
        >
          {root}
        </Tree.FilterProvider>
      );
    }

    function ControlledTreeRoot(props: any) {
      const { items: itemsProp, onItemsChange, uncontrolled, collectionOptions, ...other } = props;
      const [items, setItems] = React.useState(itemsProp);

      React.useEffect(() => {
        setItems(itemsProp);
      }, [itemsProp]);

      const handleItemsChange = React.useCallback(
        (nextItems: any, details: any) => {
          setItems(nextItems);
          onItemsChange?.(nextItems, details);
        },
        [onItemsChange],
      );

      const treeItems = React.useMemo(
        () => (collectionOptions ? Tree.createItems(items, collectionOptions) : items),
        [items, collectionOptions],
      );

      // `uncontrolled: true` renders `defaultItems` instead, so a test can exercise
      // the path where the tree owns the model and applies its own incremental
      // lookup updates — the controlled round-trip rebuilds them wholesale and would
      // hide anything wrong with those updates.
      if (uncontrolled) {
        const defaultTreeItems = collectionOptions
          ? Tree.createItems(itemsProp, collectionOptions)
          : itemsProp;
        return (
          <parts.Root defaultItems={defaultTreeItems} onItemsChange={onItemsChange} {...other} />
        );
      }

      return <parts.Root items={treeItems} onItemsChange={handleItemsChange} {...other} />;
    }

    const render: DescribeTreeRenderer = async ({
      items: rawItems,
      checkboxSelection,
      itemToChildren: customItemToChildren,
      itemToStringLabel: customItemToStringLabel,
      itemToId: customItemToId,
      setItemChildren: customSetItemChildren,
      isItemDisabled: customIsItemDisabled,
      setItemDisabled: customSetItemDisabled,
      isItemSelectionDisabled: customIsItemSelectionDisabled,
      ...other
    }) => {
      const items = rawItems as readonly DescribeTreeItem[];
      const actionsRef =
        React.createRef<TreeRootActions | null>() as React.RefObject<TreeRootActions | null>;

      const convertItems = (describeItems: readonly DescribeTreeItem[]): TreeDefaultItem[] =>
        describeItems.map((item) => ({
          id: item.id,
          label: item.label ?? String(item.id),
          disabled: item.disabled,
          ...(item.children ? { children: convertItems(item.children) } : {}),
        }));

      // When a custom getItemChildren is provided, pass items as-is
      const treeItems = customItemToChildren ? (items as any) : convertItems(items);

      const usesCustomItemModel = [
        customItemToChildren,
        customItemToStringLabel,
        customItemToId,
        customSetItemChildren,
        customIsItemDisabled,
        customSetItemDisabled,
        customIsItemSelectionDisabled,
      ].some((accessor) => accessor !== undefined);
      const collectionOptions = usesCustomItemModel
        ? {
            getId: customItemToId ?? ((item: any) => item.id),
            getLabel: customItemToStringLabel ?? ((item: any) => item.label ?? String(item.id)),
            getChildren: customItemToChildren ?? ((item: any) => item.children),
            setChildren:
              customSetItemChildren ?? ((item: any, children: any) => ({ ...item, children })),
            isDisabled: customIsItemDisabled ?? ((item: any) => item.disabled ?? false),
            setDisabled:
              customSetItemDisabled ?? ((item: any, disabled: boolean) => ({ ...item, disabled })),
            isSelectionDisabled: customIsItemSelectionDisabled,
          }
        : undefined;

      const ItemPart = checkboxSelection ? parts.CheckboxItem : parts.Item;
      const renderItem = (item: TreeDefaultItem) => (
        <ItemPart key={item.id} itemId={item.id}>
          <Tree.ItemExpansionTrigger />
          <span data-testid="text">{item.label}</span>
        </ItemPart>
      );

      const result = await baseRender(
        <FilterableTreeRoot
          items={treeItems}
          actionsRef={actionsRef}
          collectionOptions={collectionOptions}
          {...other}
        >
          <parts.List>{renderItem}</parts.List>
        </FilterableTreeRoot>,
      );

      return {
        actionsRef,
        user: result.user,
        setProps: result.setProps,
        setItems: async (newItems: readonly DescribeTreeItem[]) => {
          await result.setProps({
            items: customItemToChildren ? (newItems as any) : convertItems(newItems),
          });
          // Flush requestAnimationFrame callbacks scheduled during the render
          // (e.g., focus management moves focus when the focused item is removed).
          // In browser mode, act() does not flush rAF callbacks automatically.
          await act(async () => {
            await new Promise<void>((resolve) => {
              requestAnimationFrame(() => resolve());
            });
          });
        },
        ...getUtils(result, kind),
      };
    };

    const renderElement: DescribeTreeElementRenderer = async (element) => {
      const result = await baseRender(element);
      return { ...result, ...getUtils(result, kind) };
    };

    testRunner({ render, renderElement, renderToString, parts, controls: kind.controls });
  });
}
