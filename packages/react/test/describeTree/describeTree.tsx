import * as React from 'react';
import { describe } from 'vitest';
import { act, within } from '@mui/internal-test-utils';
import { activeElement } from '@base-ui/utils/shadowDom';
import { ownerDocument } from '@base-ui/utils/owner';
import { createRenderer } from '../createRenderer';
import type { BaseUIRenderResult } from '../createRenderer';
import { Tree } from '../../src/tree';
import type { TreeDefaultItem, TreeItemValue, TreeRootActions } from '../../src/tree/store/types';

interface DescribeTreeParts {
  Root: typeof Tree.Root;
  List: typeof Tree.List;
  Item: React.ComponentType<Tree.Item.Props>;
  CheckboxItem: React.ComponentType<Tree.Item.Props>;
}

interface TreeKindAdapter {
  name: 'Tree' | 'Tree with ActionProvider';
  controls: boolean;
  parts: DescribeTreeParts;
  roles: { root: string; item: string; group: string };
}

const CHECKBOX = (
  <Tree.Checkbox data-testid="checkbox">
    <Tree.CheckboxIndicator />
  </Tree.Checkbox>
);

function SummaryItem(props: Tree.Item.Props) {
  const { children, ...other } = props;
  return (
    <Tree.Item {...other}>
      <Tree.Summary>{children}</Tree.Summary>
    </Tree.Item>
  );
}

function CheckboxItem(props: Tree.Item.Props) {
  const { children, ...other } = props;
  return (
    <Tree.Item {...other}>
      {CHECKBOX}
      <Tree.Summary>{children}</Tree.Summary>
    </Tree.Item>
  );
}

function ActionProviderRoot<
  TItem = Tree.DefaultItem,
  Multiple extends boolean | 'opt-in' | undefined = false,
  TValue extends TreeItemValue = TreeItemValue,
>(props: Tree.Root.Props<TItem, Multiple, TValue>) {
  return (
    <Tree.ActionProvider>
      <Tree.Root {...props} />
    </Tree.ActionProvider>
  );
}

const KINDS: TreeKindAdapter[] = [
  {
    name: 'Tree',
    controls: false,
    parts: { Root: Tree.Root, List: Tree.List, Item: SummaryItem, CheckboxItem },
    roles: { root: 'tree', item: 'treeitem', group: 'group' },
  },
  {
    name: 'Tree with ActionProvider',
    controls: true,
    parts: { Root: ActionProviderRoot, List: Tree.List, Item: SummaryItem, CheckboxItem },
    roles: { root: 'treegrid', item: 'row', group: 'rowgroup' },
  },
];

export interface DescribeTreeItem {
  value: TreeItemValue;
  label?: string;
  disabled?: boolean;
  children?: readonly DescribeTreeItem[];
}

export interface DescribeTreeRendererUtils {
  getRoot: () => HTMLElement;
  getAllTreeItemIds: () => string[];
  getFocusedValue: () => string | null;
  getItemRoot: (id: TreeItemValue) => HTMLElement;
  getItemByLabel: (label: string) => HTMLElement;
  getGroupByLabel: (label: string) => HTMLElement;
  getItemCheckbox: (id: TreeItemValue) => HTMLElement;
  getItemExpansionTrigger: (id: TreeItemValue) => HTMLElement | null;
  getItemText: (id: TreeItemValue) => HTMLElement | null;
  isItemExpanded: (id: TreeItemValue) => boolean;
  isItemSelected: (id: TreeItemValue) => boolean;
  getSelectedTreeItems: () => string[];
}

export interface DescribeTreeRendererReturnValue extends DescribeTreeRendererUtils {
  actionsRef: React.RefObject<TreeRootActions | null>;
  user: BaseUIRenderResult['user'];
  setProps: (props: object) => Promise<void>;
  setItems: (items: readonly DescribeTreeItem[]) => Promise<void>;
}

/**
 * Passing `filterValue`, `filter`, `filteredItems` or `filterMode` to the first render wraps the
 * tree in a controlled `Tree.FilterProvider`.
 */
type DescribeTreeRenderer = (params: {
  items: readonly DescribeTreeItem[];
  checkboxSelection?: boolean;
  [key: string]: any;
}) => Promise<DescribeTreeRendererReturnValue>;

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
      (item) => (item as HTMLElement).dataset.itemValue!,
    );

  // Read from DOM focus rather than `data-highlighted`, which is store state: a bug that moves the
  // store without moving focus would go unnoticed.
  const getFocusedValue = () => {
    const active = activeElement(ownerDocument(result.container));
    if (!active || active.getAttribute('role') !== roles.item) {
      return null;
    }
    return (active as HTMLElement).dataset.itemValue ?? null;
  };

  const getItemRoot = (id: TreeItemValue) => {
    const item = result.container.querySelector(`[data-item-value="${CSS.escape(String(id))}"]`);
    if (!item) {
      throw new Error(`Could not find item with id "${id}"`);
    }
    return item as HTMLElement;
  };

  const getItemByLabel = (label: string) =>
    within(result.container).getByRole(roles.item, { name: label });

  const getGroupByLabel = (label: string) =>
    within(result.container).getByRole(roles.group, { name: label });

  const getItemCheckbox = (id: TreeItemValue) => {
    const checkbox = getItemRoot(id).querySelector<HTMLElement>('[data-testid="checkbox"]');
    if (!checkbox) {
      throw new Error(`Could not find the checkbox of item "${id}"`);
    }
    return checkbox;
  };

  const getItemExpansionTrigger = (id: TreeItemValue): HTMLElement | null => {
    const item = getItemRoot(id);
    return item.querySelector<HTMLElement>('button');
  };

  const getItemText = (id: TreeItemValue): HTMLElement | null => {
    const item = getItemRoot(id);
    return item.querySelector<HTMLElement>('[data-testid=text]');
  };

  const isItemExpanded = (id: TreeItemValue) =>
    getItemRoot(id).getAttribute('aria-expanded') === 'true';

  const isItemSelected = (id: TreeItemValue) =>
    getItemRoot(id).getAttribute('aria-selected') === 'true';

  const getSelectedTreeItems = () =>
    Array.from(
      result.container.querySelectorAll(`[role="${roles.item}"][aria-selected="true"]`),
    ).map((item) => (item as HTMLElement).dataset.itemValue!);

  return {
    getRoot,
    getAllTreeItemIds,
    getFocusedValue,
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

export function describeTree(
  message: string,
  testRunner: (params: {
    render: DescribeTreeRenderer;
    renderElement: DescribeTreeElementRenderer;
    renderToString: ReturnType<typeof createRenderer>['renderToString'];
    parts: DescribeTreeParts;
    /** Whether the root is wrapped in `Tree.ActionProvider`, so its items are rows of cells. */
    controls: boolean;
  }) => void,
) {
  describe.each(KINDS)(`${message} ($name)`, (kind) => {
    const { render: baseRender, renderToString } = createRenderer();
    const { parts } = kind;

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

      // A tree with `items` and no `onItemsChange` drops its own changes, so a test that changes
      // the items would assert nothing.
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

      // The tree owns the model and applies its own incremental lookup updates. The controlled
      // round-trip rebuilds the lookups, which would hide anything wrong with those updates.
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
      itemToValue: customItemToValue,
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
          value: item.value,
          label: item.label ?? String(item.value),
          disabled: item.disabled,
          ...(item.children ? { children: convertItems(item.children) } : {}),
        }));

      const treeItems = customItemToChildren ? (items as any) : convertItems(items);

      const usesCustomItemModel = [
        customItemToChildren,
        customItemToStringLabel,
        customItemToValue,
        customSetItemChildren,
        customIsItemDisabled,
        customSetItemDisabled,
        customIsItemSelectionDisabled,
      ].some((accessor) => accessor !== undefined);
      const collectionOptions = usesCustomItemModel
        ? {
            getValue: customItemToValue ?? ((item: any) => item.value),
            getLabel: customItemToStringLabel ?? ((item: any) => item.label ?? String(item.value)),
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
        <ItemPart key={item.value} value={item.value}>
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
          // Focus moves in an animation frame when the focused item is removed, and `act()` doesn't
          // flush those in browser mode.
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
