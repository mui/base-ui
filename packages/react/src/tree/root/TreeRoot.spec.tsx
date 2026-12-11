import * as React from 'react';
import { expectType } from '#test-utils';
import { Tree } from '..';

interface FileItem {
  value: string;
  label: string;
  size: number;
  children?: FileItem[];
}

const list = <Tree.List>{() => null}</Tree.List>;

// ---------------------------------------------------------------------------
// Direct use keeps the narrow inference
// ---------------------------------------------------------------------------

// Without `multiple`, selection is the single-select scalar shape.
<Tree.Root
  items={[] as FileItem[]}
  onSelectedValueChange={(selected) => {
    expectType<string | number | null, typeof selected>(selected);
  }}
>
  {list}
</Tree.Root>;

// With `multiple` it is the array shape, whether items toggle or opt in.
<Tree.Root
  items={[] as FileItem[]}
  multiple
  onSelectedValueChange={(selected) => {
    expectType<(string | number)[], typeof selected>(selected);
  }}
>
  {list}
</Tree.Root>;

<Tree.Root
  items={[] as FileItem[]}
  multiple="opt-in"
  onSelectedValueChange={(selected) => {
    expectType<(string | number)[], typeof selected>(selected);
  }}
>
  {list}
</Tree.Root>;

// With `multiple`, `null` selects nothing, as with Select, and the handler still receives an array.
function NullableMultipleTree() {
  const [selectedValue, setSelectedItems] = React.useState<Tree.ItemValue[] | null>(null);
  return (
    <Tree.Root
      items={[] as FileItem[]}
      multiple="opt-in"
      selectedValue={selectedValue}
      onSelectedValueChange={(selected) => {
        expectType<(string | number)[], typeof selected>(selected);
        setSelectedItems(selected);
      }}
    >
      {list}
    </Tree.Root>
  );
}
void NullableMultipleTree;

<Tree.Root items={[] as FileItem[]} multiple defaultSelectedValue={null}>
  {list}
</Tree.Root>;

// A dynamic boolean accepts either selection shape, and handlers stay contextually typed.
function DynamicMultipleTree(props: {
  multiple: boolean;
  selectedValue: Tree.ItemValue[] | Tree.ItemValue | null;
}) {
  return (
    <Tree.Root
      items={[] as FileItem[]}
      multiple={props.multiple}
      selectedValue={props.selectedValue}
      onSelectedValueChange={(selected) => {
        expectType<(string | number)[] | string | number | null, typeof selected>(selected);
      }}
    >
      {list}
    </Tree.Root>
  );
}
void DynamicMultipleTree;

// An optional boolean forwarded by a wrapper behaves the same.
function OptionalMultipleTree(props: {
  multiple?: boolean;
  selectedValue: Tree.ItemValue[] | Tree.ItemValue | null;
}) {
  return (
    <Tree.Root
      items={[] as FileItem[]}
      multiple={props.multiple}
      selectedValue={props.selectedValue}
      onSelectedValueChange={(selected) => {
        expectType<(string | number)[] | string | number | null, typeof selected>(selected);
      }}
    >
      {list}
    </Tree.Root>
  );
}
void OptionalMultipleTree;

// So does a value that switches between single and opt-in selection.
function OptInOrSingleTree(props: {
  enabled: boolean;
  selectedValue: Tree.ItemValue[] | Tree.ItemValue | null;
}) {
  return (
    <Tree.Root
      items={[]}
      multiple={props.enabled ? 'opt-in' : false}
      selectedValue={props.selectedValue}
      onSelectedValueChange={(selected) => {
        expectType<(string | number)[] | string | number | null, typeof selected>(selected);
      }}
    >
      {list}
    </Tree.Root>
  );
}
void OptInOrSingleTree;

// @ts-expect-error There's no mode without selection.
<Tree.Root items={[] as FileItem[]} multiple="none">
  {list}
</Tree.Root>;

// The handlers receive mutable arrays, so a `useState` setter can be passed as is.
function StateSetterHandlers() {
  const [expandedValue, setExpandedItems] = React.useState<Tree.ItemValue[]>([]);
  const [selectedValue, setSelectedItems] = React.useState<Tree.ItemValue[]>([]);
  return (
    <Tree.Root
      items={[] as FileItem[]}
      multiple="opt-in"
      expandedValue={expandedValue}
      onExpandedValueChange={setExpandedItems}
      selectedValue={selectedValue}
      onSelectedValueChange={setSelectedItems}
    >
      {list}
    </Tree.Root>
  );
}
void StateSetterHandlers;

// The item model flows into collection accessors and render callbacks.
const fileCollection = Tree.createItems([] as FileItem[], {
  getValue: (item) => {
    expectType<FileItem, typeof item>(item);
    return item.value;
  },
  getLabel: (item) => item.label,
  getChildren: (item) => item.children,
});

<Tree.Root items={fileCollection}>{list}</Tree.Root>;

interface CustomItem {
  key: number;
  name: string;
  nodes?: CustomItem[];
}

const customItems: CustomItem[] = [];
const customCollection: Tree.ItemCollection<CustomItem> = Tree.createItems(customItems, {
  getValue: (item) => item.key,
  getLabel: (item) => item.name,
  getChildren: (item) => item.nodes,
  setChildren: (item, children) => ({ ...item, nodes: [...children] }),
});

// @ts-expect-error Collections are opaque and expose no data methods.
customCollection.data;

const customActionsRef = React.createRef<Tree.Root.Actions<CustomItem> | null>();
<Tree.Root
  items={customCollection}
  actionsRef={customActionsRef}
  onItemsChange={(items) => {
    expectType<CustomItem[], typeof items>(items);
  }}
>
  <Tree.List>{(item: CustomItem) => item.name}</Tree.List>
</Tree.Root>;

// @ts-expect-error Arbitrary custom models must be wrapped with Tree.createItems().
<Tree.Root items={customItems}>{list}</Tree.Root>;

Tree.createItems(customItems, {
  // @ts-expect-error Tree IDs must be strings or numbers.
  getValue: () => Symbol('item'),
  getLabel: (item) => item.name,
});

// @ts-expect-error getLabel is required.
Tree.createItems(customItems, { getValue: (item) => item.key });

// @ts-expect-error getValue is required.
Tree.createItems(customItems, { getLabel: (item) => item.name });

// Grouped data: the accessors receive the items of the groups.
interface CustomGroup {
  title: string;
  items: CustomItem[];
}

const groupedCollection: Tree.ItemCollection<CustomItem> = Tree.createItems([] as CustomGroup[], {
  getValue: (item) => {
    expectType<CustomItem, typeof item>(item);
    return item.key;
  },
  getLabel: (item) => item.name,
  getChildren: (item) => item.nodes,
});
<Tree.Root items={groupedCollection}>{list}</Tree.Root>;

// Groups written inline can carry any other field.
Tree.createItems([{ title: 'Recent', pinned: true, items: customItems }], {
  getValue: (item) => {
    expectType<CustomItem, typeof item>(item);
    return item.key;
  },
  getLabel: (item) => item.name,
});

// Readonly groups and readonly items.
Tree.createItems([{ title: 'Recent', items: customItems }] as const, {
  getValue: (item) => item.key,
  getLabel: (item) => item.name,
});

Tree.createItems([] as CustomGroup[], {
  getValue: (item) => item.key,
  // @ts-expect-error The accessors receive items, which have no title.
  getLabel: (item) => item.title,
});

const deeplyReadonlyStandardItems = [
  {
    value: 'parent',
    label: 'Parent',
    disabled: true,
    children: [{ value: 'child', label: 'Child' }],
  },
] as const;
<Tree.Root items={deeplyReadonlyStandardItems}>{list}</Tree.Root>;
const standardItemWithDisabled: Tree.DefaultItem = {
  value: 'disabled',
  label: 'Disabled',
  disabled: true,
};
void standardItemWithDisabled;

// @ts-expect-error Root item accessors were replaced by Tree.createItems().
<Tree.Root items={[] as FileItem[]} itemToId={(item: FileItem) => item.value}>
  {list}
</Tree.Root>;

const removedRootAccessors = {
  itemToStringLabel: (item: FileItem) => item.label,
  itemToChildren: (item: FileItem) => item.children,
  setItemChildren: (item: FileItem, children: readonly FileItem[]) => ({
    ...item,
    children: [...children],
  }),
  isItemDisabled: () => false,
  isItemSelectionDisabled: () => false,
  setItemLabel: (item: FileItem) => item,
};

type AssertNever<Value extends never> = Value;
type RemovedRootAccessorKeys = AssertNever<
  Extract<keyof Tree.Root.Props<FileItem>, keyof typeof removedRootAccessors>
>;
void (null! as RemovedRootAccessorKeys);

// ---------------------------------------------------------------------------
// Wrappers pass the modes they accept as the type argument
// ---------------------------------------------------------------------------

// As with `Select.Root.Props`, the alias defaults to single selection.
function FileTree(props: Tree.Root.Props<FileItem>) {
  return <Tree.Root {...props} />;
}

<FileTree items={[]} selectedValue="a">
  {list}
</FileTree>;

// @ts-expect-error the default alias only accepts single selection.
<FileTree items={[]} multiple>
  {list}
</FileTree>;

// @ts-expect-error single selection accepts one item id, not an array.
<FileTree items={[]} selectedValue={['a', 'b']}>
  {list}
</FileTree>;

function AnyModeFileTree(props: Tree.Root.Props<FileItem, boolean | 'opt-in'>) {
  return <Tree.Root {...props} />;
}

<AnyModeFileTree items={[]} multiple="opt-in" selectedValue={['a']}>
  {list}
</AnyModeFileTree>;
<AnyModeFileTree items={[]} multiple={false} selectedValue="a">
  {list}
</AnyModeFileTree>;

function OptInFileTree(props: Tree.Root.Props<FileItem, 'opt-in'>) {
  return <Tree.Root {...props} />;
}

<OptInFileTree items={[]} multiple="opt-in" selectedValue={['a']}>
  {list}
</OptInFileTree>;

<OptInFileTree
  items={[]}
  // @ts-expect-error the narrowed wrapper only accepts its declared mode.
  multiple={false}
>
  {list}
</OptInFileTree>;

// @ts-expect-error multiple selection accepts an array.
<Tree.Root items={[] as FileItem[]} multiple="opt-in" selectedValue="a">
  {list}
</Tree.Root>;

// ---------------------------------------------------------------------------
// Parts type the item as `any`, so renderers annotate it
// ---------------------------------------------------------------------------

// An unannotated parameter is `any`.
<Tree.Root items={[] as FileItem[]}>
  <Tree.List>
    {(item) => {
      expectType<any, typeof item>(item);
      return item.size;
    }}
  </Tree.List>
</Tree.Root>;

// ---------------------------------------------------------------------------
// The root and the list render without children
// ---------------------------------------------------------------------------

<Tree.Root items={[] as FileItem[]} />;

<Tree.Root items={[] as FileItem[]}>
  <Tree.List aria-label="Files" />
</Tree.Root>;
