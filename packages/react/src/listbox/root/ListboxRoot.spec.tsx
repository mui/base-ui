import * as React from 'react';
import { expectType } from '#test-utils';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';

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

// A mode given as a type argument needs the `multiple` prop, since the listbox selects a single
// value without it.
// @ts-expect-error -- `multiple` is required when the mode is `true`
<Listbox.Root<string, true> onValueChange={(value) => value.join(',')} />;
// @ts-expect-error -- `multiple` is required when the mode is `'opt-in'`
<Listbox.Root<string, 'opt-in'> onValueChange={(value) => value.join(',')} />;
// @ts-expect-error -- `multiple` is required when the mode is `true` or `'opt-in'`
<Listbox.Root<string, true | 'opt-in'> />;
// @ts-expect-error -- `multiple` can't be `false` when the mode is `true`
<Listbox.Root<string, true> multiple={false} />;
<Listbox.Root<string, true> multiple onValueChange={(value) => value.join(',')} />;
<Listbox.Root<string, 'opt-in'> multiple="opt-in" onValueChange={(value) => value.join(',')} />;
<Listbox.Root<string, true | 'opt-in'> multiple="opt-in" />;
<Listbox.Root<string, false> />;
<Listbox.Root<string> />;

// The mode is inferred from the `multiple` prop.
<Listbox.Root
  multiple={true}
  onValueChange={(value) => {
    expectType<string[], typeof value>(value);
  }}
  defaultValue={['a']}
/>;
<Listbox.Root
  multiple={false}
  onValueChange={(value) => {
    expectType<string | null, typeof value>(value);
  }}
  defaultValue="a"
/>;

// A wrapper that forwards the root's props keeps the requirement.
function ListboxWrapper<Value, Multiple extends boolean | 'opt-in' | undefined = false>(
  props: Listbox.Root.Props<Value, Multiple>,
) {
  return <Listbox.Root {...props} />;
}
<ListboxWrapper defaultValue="a" />;
<ListboxWrapper multiple defaultValue={['a']} />;
<ListboxWrapper multiple="opt-in" defaultValue={['a']} />;
<ListboxWrapper<string, true> multiple />;
// @ts-expect-error -- `multiple` is required when the mode is `true`
<ListboxWrapper<string, true> />;

function ArrayListbox(props: Listbox.Root.Props<string, true>) {
  return <Listbox.Root {...props} />;
}
<ArrayListbox multiple />;
// @ts-expect-error -- `multiple` is required when the mode is `true`
<ArrayListbox onValueChange={(value) => value.join(',')} />;

// A wrapper that sets the mode itself leaves `multiple` out of its props.
function TagListbox(props: Omit<Listbox.Root.Props<string, true>, 'multiple'>) {
  return <Listbox.Root {...props} multiple />;
}
<TagListbox onValueChange={(value) => value.join(',')} />;

// With a mode that is only known when the listbox renders, the value is a single value or an
// array, so `multiple` stays optional.
function ToggleableListbox(props: { multiple?: boolean }) {
  return (
    <Listbox.Root<string, boolean>
      multiple={props.multiple}
      onValueChange={(value) => {
        expectType<string | string[] | null, typeof value>(value);
      }}
    />
  );
}
<ToggleableListbox />;
<Listbox.Root<string, boolean> />;
<Listbox.Root<string>
  onItemHighlighted={(itemValue, eventDetails) => {
    expectType<string | undefined, typeof itemValue>(itemValue);
    expectType<number, typeof eventDetails.index>(eventDetails.index);
    if (eventDetails.reason === 'pointer') {
      expectType<MouseEvent | PointerEvent, typeof eventDetails.event>(eventDetails.event);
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

// @ts-expect-error -- other data goes through `Listbox.createItems()`
<Listbox.Root items={[{ id: 'a' }]} />;

// @ts-expect-error -- objects go through `Listbox.createItems()`
<Listbox.Root items={[{ value: 'a', label: 'Apple' }]} />;

// @ts-expect-error -- groups go through `Listbox.createItems()`
<Listbox.Root items={[{ label: 'Fruits', items: ['a', 'b'] }]} />;

// `createItems` takes groups with the `groups` option, and its other accessors receive the items.
const groupedFruits = Listbox.createItems(
  [{ label: 'Fruits', fruits: [{ id: 'a', name: 'Apple' }] }],
  {
    groups: {
      getChildren: (group) => {
        expectType<{ label: string; fruits: { id: string; name: string }[] }, typeof group>(group);
        return group.fruits;
      },
    },
    items: {
      getValue: (fruit) => {
        expectType<{ id: string; name: string }, typeof fruit>(fruit);
        return fruit.id;
      },
      getLabel: (fruit) => fruit.name,
    },
  },
);
<Listbox.Root items={groupedFruits} defaultValue="a" />;

// `map` passes each item and its position.
fruits.map((fruit, index) => {
  expectType<{ id: string; name: string }, typeof fruit>(fruit);
  expectType<number, typeof index>(index);
  return fruit.id;
});

// The list takes a function child, and a group takes its items.
<Listbox.List>{(item: string) => <Listbox.Item value={item} />}</Listbox.List>;
<Listbox.Group items={['a']}>
  <Listbox.Collection>{(item: string) => <Listbox.Item value={item} />}</Listbox.Collection>
</Listbox.Group>;

// With `groups`, the item options go in `items`.
// @ts-expect-error -- item options can't sit next to `groups`
Listbox.createItems([{ label: 'Fruits', fruits: ['a'] }], {
  groups: { getChildren: (group: { fruits: string[] }) => group.fruits },
  getValue: (fruit: string) => fruit,
  getLabel: (fruit: string) => fruit,
});

// An item can have an `items` field, since only the `groups` option makes the data grouped.
const nestedItems = Listbox.createItems([{ id: 'a', items: ['x'] }], {
  getValue: (item) => {
    expectType<{ id: string; items: string[] }, typeof item>(item);
    return item.id;
  },
  getLabel: (item) => item.id,
});
<Listbox.Root items={nestedItems} defaultValue="a" />;

Listbox.createItems([{ id: 'a' }], {
  // @ts-expect-error -- a group's children are an array of items
  groups: { getChildren: (group) => group.id },
  items: {
    getValue: (item: { id: string }) => item.id,
    getLabel: (item: { id: string }) => item.id,
  },
});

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
