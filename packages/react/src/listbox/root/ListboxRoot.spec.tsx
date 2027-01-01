import * as React from 'react';
import { expectType } from '#test-utils';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import type { ListboxItemCollection } from '@base-ui/react/listbox';

// Single selection takes and emits a single value.
<Listbox.Root
  defaultValue="a"
  onValueChange={(value) => {
    expectType<string | null, typeof value>(value);
  }}
/>;

// @ts-expect-error -- single selection doesn't accept an array
<Listbox.Root defaultValue={['a']} />;

// Multiple selection takes and emits an array.
<Listbox.Root
  multiple
  defaultValue={['a']}
  onValueChange={(value) => {
    expectType<string[], typeof value>(value);
  }}
/>;

// @ts-expect-error -- multiple selection doesn't accept a single value
<Listbox.Root multiple defaultValue="a" />;

function ControlledSingle() {
  const [value, setValue] = React.useState<string | null>('a');
  return <Listbox.Root value={value} onValueChange={setValue} />;
}

function ControlledMultiple() {
  const [value, setValue] = React.useState<string[]>([]);
  return <Listbox.Root multiple value={value} onValueChange={setValue} />;
}

// `multiple="opt-in"` also takes and emits an array.
<Listbox.Root
  multiple="opt-in"
  defaultValue={['a']}
  onValueChange={(value) => {
    expectType<string[], typeof value>(value);
  }}
/>;

// @ts-expect-error -- `multiple="opt-in"` doesn't accept a single value
<Listbox.Root multiple="opt-in" defaultValue="a" />;
<Listbox.Root<string>
  onItemHighlighted={(itemValue, eventDetails) => {
    expectType<string | null | undefined, typeof itemValue>(itemValue);
    expectType<number, typeof eventDetails.index>(eventDetails.index);
    if (eventDetails.reason === 'keyboard') {
      expectType<KeyboardEvent, typeof eventDetails.event>(eventDetails.event);
    }
  }}
/>;

// @ts-expect-error -- Listbox doesn't take part in form submission
<Listbox.Root name="fruit" />;

// @ts-expect-error -- focus doesn't wrap, following the APG listbox pattern
<Listbox.Root loopFocus />;

// @ts-expect-error -- use the Item's `label` prop to override the typeahead text
<Listbox.ItemText />;

// @ts-expect-error -- set the id on `Listbox.List`, which renders the listbox element
<Listbox.Root id="artists" />;

// `createItems` infers the item and value types from the data and `getValue`.
const fruits = Listbox.createItems([{ id: 'a', name: 'Apple' }], {
  getValue: (fruit) => {
    expectType<{ id: string; name: string }, typeof fruit>(fruit);
    return fruit.id;
  },
  getLabel: (fruit) => fruit.name,
  isDisabled: () => false,
});

// The value is what `getValue` returns.
<Listbox.Root items={fruits} defaultValue="a" />;

// @ts-expect-error -- the value is what `getValue` returns, not the item
<Listbox.Root items={fruits} defaultValue={{ id: 'a', name: 'Apple' }} />;

// @ts-expect-error -- the value has the type `getValue` returns
<Listbox.Root items={fruits} defaultValue={1} />;

// `getValue` returns a primitive key.
Listbox.createItems([{ id: 'a', name: 'Apple' }], {
  // @ts-expect-error -- the key must be a primitive
  getValue: (fruit) => fruit,
  getLabel: (fruit) => fruit.name,
});

// A state setter of the value type fits.
function ControlledFruits() {
  const [values, setValues] = React.useState<string[]>([]);
  const [value, setValue] = React.useState<string | null>(null);
  return (
    <React.Fragment>
      <Listbox.Root items={fruits} multiple value={values} onValueChange={setValues} />
      <Listbox.Root items={fruits} value={value} onValueChange={setValue} />
    </React.Fragment>
  );
}

// Without `value` or `defaultValue`, the value type comes from the items.
<Listbox.Root
  items={fruits}
  multiple
  onValueChange={(value) => {
    expectType<string[], typeof value>(value);
  }}
/>;

// `get` maps a value back to its item.
expectType<{ id: string; name: string } | undefined, ReturnType<typeof fruits.get>>(
  fruits.get('a'),
);

// @ts-expect-error -- `get` takes the value type
fruits.get(1);

// An array of strings or numbers is its own values.
<Listbox.Root
  items={['a', 'b']}
  multiple
  onValueChange={(value) => {
    expectType<string[], typeof value>(value);
  }}
/>;
<Listbox.Root items={[1, 2]} defaultValue={1} />;

// @ts-expect-error -- the values are the array's items
<Listbox.Root items={['a', 'b']} defaultValue={1} />;

// An empty selection doesn't change the type of the value, which comes from the items.
<Listbox.Root
  items={['a', 'b']}
  multiple
  defaultValue={[]}
  onValueChange={(value) => {
    expectType<string[], typeof value>(value);
  }}
/>;
<Listbox.Root items={['a', 'b']} multiple value={[]} />;
<Listbox.Root items={['a', 'b']} multiple="opt-in" defaultValue={[]} />;
<Listbox.Root items={fruits} multiple defaultValue={[]} />;
<Listbox.Root items={['a', 'b']} defaultValue={null} />;

// Neither do items that are still loading.
declare const loadingNames: string[] | undefined;
<Listbox.Root items={loadingNames} multiple defaultValue={[]} />;
<Listbox.Root items={undefined} multiple defaultValue={['a']} />;

// Items that say nothing about the value leave its type to the value itself.
declare const anyItems: any;
<Listbox.Root
  items={undefined}
  defaultValue="a"
  onValueChange={(value) => {
    expectType<string | null, typeof value>(value);
  }}
/>;
<Listbox.Root
  items={anyItems}
  defaultValue="a"
  onValueChange={(value) => {
    expectType<string | null, typeof value>(value);
  }}
/>;
<Listbox.Root
  items={[]}
  multiple
  value={['a']}
  onValueChange={(value) => {
    expectType<string[], typeof value>(value);
  }}
/>;
function ControlledWithoutItems() {
  const [value, setValue] = React.useState<string | null>(null);
  return <Listbox.Root items={[]} value={value} onValueChange={setValue} />;
}
// @ts-expect-error -- `value` and `defaultValue` have different types
<Listbox.Root items={[]} value={1} defaultValue="a" />;

// Values with literal types.
const sizes = Listbox.createItems([{ id: 's' as 's' | 'm' }], {
  getValue: (size) => size.id,
  getLabel: (size) => size.id,
});
<Listbox.Root
  items={sizes}
  multiple
  defaultValue={['s']}
  onValueChange={(value) => {
    expectType<('s' | 'm')[], typeof value>(value);
  }}
/>;
// @ts-expect-error -- the value isn't one of the items
<Listbox.Root items={sizes} multiple defaultValue={['l']} />;

declare const sizeNames: readonly ('s' | 'm')[];
<Listbox.Root items={sizeNames} defaultValue="s" />;
// @ts-expect-error -- the value isn't one of the items
<Listbox.Root items={sizeNames} defaultValue="l" />;

// Props that may have `items`.
declare const optionalItems: { items?: readonly string[] };
<Listbox.Root {...optionalItems} multiple defaultValue={[]} />;
declare const stringProps: Listbox.Root.Props<string>;
<Listbox.Root {...stringProps} onValueChange={(value: string | null) => value} />;

// A component that passes its props on.
function Wrapper<Value, Multiple extends boolean | 'opt-in' | undefined = false>(
  props: Listbox.Root.Props<Value, Multiple>,
) {
  return <Listbox.Root {...props} />;
}
<Wrapper items={fruits} defaultValue="a" />;
<Wrapper items={fruits} multiple defaultValue={[]} />;
<Wrapper
  items={['a', 'b']}
  multiple
  defaultValue={[]}
  onValueChange={(value) => {
    expectType<string[], typeof value>(value);
  }}
/>;
<Wrapper multiple defaultValue={[{ id: 'a' }]} />;
// @ts-expect-error -- objects go through `Listbox.createItems()`
<Wrapper items={[{ id: 'a' }]} />;

// A component that isn't generic.
function LooseWrapper(props: React.ComponentProps<typeof Listbox.Root>) {
  return <Listbox.Root {...props} />;
}
<LooseWrapper items={['a', 'b']} defaultValue="a" />;

// @ts-expect-error -- other data goes through `Listbox.createItems()`
<Listbox.Root items={[{ id: 'a' }]} />;

// @ts-expect-error -- objects go through `Listbox.createItems()`
<Listbox.Root items={[{ value: 'a', label: 'Apple' }]} />;

// `indexOf` takes a value and returns a position.
expectType<number, ReturnType<typeof fruits.indexOf>>(fruits.indexOf('a'));

// @ts-expect-error -- `indexOf` takes the value type
fruits.indexOf(1);

// `groupBy` receives an item and returns the key of its group.
const groupedFruits = Listbox.createItems([{ id: 'a', name: 'Apple', kindId: 1 }], {
  getValue: (fruit) => fruit.id,
  getLabel: (fruit) => fruit.name,
}).groupBy((fruit) => {
  expectType<{ id: string; name: string; kindId: number }, typeof fruit>(fruit);
  return fruit.kindId;
});
<Listbox.Root items={groupedFruits} defaultValue="a" />;
// @ts-expect-error -- the values are the collection's
<Listbox.Root items={groupedFruits} defaultValue={1} />;

// A group has its key and its items.
const fruitGroup = groupedFruits.groups[0];
expectType<number, typeof fruitGroup.key>(fruitGroup.key);
expectType<readonly { id: string; name: string; kindId: number }[], typeof fruitGroup.items>(
  fruitGroup.items,
);

// A grouped collection's items are read like any collection's.
expectType<
  { id: string; name: string; kindId: number } | undefined,
  ReturnType<typeof groupedFruits.get>
>(groupedFruits.get('a'));

// A group's key is a primitive.
Listbox.createItems([{ id: 'a', name: 'Apple', kind: { label: 'Fruits' } }], {
  getValue: (fruit) => fruit.id,
  getLabel: (fruit) => fruit.name,
  // @ts-expect-error -- return the group's ID instead of an object
}).groupBy((fruit) => fruit.kind);

// A group key is a valid React key.
<Listbox.Group key={fruitGroup.key} />;
// @ts-expect-error -- a group key is a string or a number
fruits.groupBy((fruit) => fruit.id === 'a');
// @ts-expect-error -- a group key is a string or a number
fruits.groupBy(() => BigInt(1));

// A grouped collection fits where a collection is expected.
type FruitWithKind = { id: string; name: string; kindId: number };
const asCollection: ListboxItemCollection<FruitWithKind, string> = groupedFruits;
expectType<FruitWithKind | undefined, ReturnType<typeof asCollection.get>>(asCollection.get('a'));

// Only a grouped collection has `groups`.
// @ts-expect-error -- `fruits` isn't grouped
fruits.groups;

// The list takes elements, not a function.
// @ts-expect-error -- render the items as children
<Listbox.List>{(item: string) => <Listbox.Item value={item} />}</Listbox.List>;

// An item needs a value.
// @ts-expect-error -- `value` is required
<Listbox.Item />;
<Listbox.Item value={null} />;

// A collection with more values than the listbox's value type doesn't fit, since the listbox
// would emit values outside that type.
const statuses = Listbox.createItems(['draft', 'published'] as const, {
  getValue: (status) => status,
  getLabel: (status) => status,
});
<Listbox.Root<'draft' | 'published'> items={statuses} />;
// @ts-expect-error -- the collection also holds 'published'
<Listbox.Root<'draft'> items={statuses} />;
