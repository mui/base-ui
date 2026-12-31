'use client';
import * as React from 'react';
import { useContextCallback, useSyncedValues } from '@base-ui/utils/store';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { useControlled } from '@base-ui/utils/useControlled';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import type {
  BaseUIChangeEventDetails,
  BaseUIGenericEventDetails,
} from '../../internals/createBaseUIEventDetails';
import type { REASONS } from '../../internals/reasons';
import { useBaseUiId } from '../../internals/useBaseUiId';
import { createListboxItems } from '../items/createItems';
import type {
  CreateListboxItemsOptions,
  ListboxItemCollection,
  ListboxItems,
  ListboxPrimitiveValue,
} from '../items/createItems';
import { ListboxItemsContext } from './ListboxItemsContext';
import { ListboxRootContext, ListboxSelectionContext } from './ListboxRootContext';
import { ListboxStore } from '../store';
import { getSelectedValueSet } from '../utils/listSelection';
import { useHighlightChangeNotifier } from '../utils/useHighlightChangeNotifier';

// A plain array is a collection of primitives, which are their own value and label.
const PLAIN_ITEM_OPTIONS: CreateListboxItemsOptions<ListboxPrimitiveValue, ListboxPrimitiveValue> =
  {
    getValue: (item) => item,
    getLabel: String,
  };

/**
 * Groups all parts of the listbox.
 * Doesn't render its own HTML element.
 *
 * Documentation: [Base UI Listbox](https://base-ui.com/react/components/listbox)
 */
export function ListboxRoot<Value, Multiple extends boolean | 'opt-in' | undefined = false>(
  // Empty or missing items say nothing about the type of the value, so it comes from the value.
  props: Omit<ListboxRoot.Props<Value, Multiple>, 'items'> &
    Pick<ListboxRoot.Props<NoInfer<Value>, Multiple>, 'items'> & {
      items: readonly never[] | undefined;
    },
): React.JSX.Element;
export function ListboxRoot<Value, Multiple extends boolean | 'opt-in' | undefined = false>(
  // The items decide the type of the value, so an empty or widened selection doesn't change it.
  props: Omit<ListboxRoot.Props<NoInfer<Value>, Multiple>, 'items'> &
    Pick<ListboxRoot.Props<Value, Multiple>, 'items'> & { items: unknown },
): React.JSX.Element;
export function ListboxRoot<Value, Multiple extends boolean | 'opt-in' | undefined = false>(
  props: ListboxRoot.Props<Value, Multiple>,
): React.JSX.Element;
export function ListboxRoot<Value, Multiple extends boolean | 'opt-in' | undefined = false>(
  props: ListboxRoot.Props<Value, Multiple>,
): React.JSX.Element {
  const {
    value: valueProp,
    defaultValue,
    onValueChange,
    disabled = false,
    multiple: multipleProp = false,
    activateOnFocus = false,
    orientation = 'vertical',
    onItemHighlighted,
    items: itemsProp,
    children,
  } = props;

  // An array of items holds primitives, so an object as its first item marks data that needs
  // `createItems()`.
  const isReadable =
    itemsProp == null ||
    (Array.isArray(itemsProp)
      ? typeof itemsProp[0] !== 'object'
      : typeof (itemsProp as Partial<ListboxItems>).isDisabled === 'function');

  if (!isReadable) {
    throw new Error(
      'Base UI: <Listbox.Root> received `items` that are neither an array of strings or numbers ' +
        'nor a collection, so its items cannot be read. Pass an array of strings or numbers, ' +
        'or the result of `Listbox.createItems()` for any other data. ' +
        'See https://base-ui.com/react/components/listbox#items',
    );
  }

  // The collection's internal shape, which is opaque to consumers. An array is wrapped in one.
  const items = React.useMemo(
    () =>
      (Array.isArray(itemsProp)
        ? createListboxItems(itemsProp as readonly ListboxPrimitiveValue[], PLAIN_ITEM_OPTIONS)
        : (itemsProp ?? undefined)) as unknown as ListboxItems | undefined,
    [itemsProp],
  );

  const generatedId = useBaseUiId();

  const multiple = multipleProp !== false;

  // The value of an empty selection. An uncontrolled listbox keeps the one it started with as its
  // default, since the default must not change with `multiple`.
  const initialEmptyValue = useRefWithInit(() => (multiple ? EMPTY_ARRAY : null)).current;

  // `value` keeps the public shape: a single value, or an array when `multiple` is set.
  const [value, setValueUnwrapped] = useControlled<any>({
    controlled: valueProp,
    default: defaultValue ?? initialEmptyValue,
    name: 'Listbox',
    state: 'value',
  });

  // An uncontrolled value changes shape with `multiple`: a single value becomes the only selected
  // one, and the first of the selected values stays selected.
  const [previousMultiple, setPreviousMultiple] = React.useState(multiple);
  if (previousMultiple !== multiple) {
    setPreviousMultiple(multiple);
    if (valueProp === undefined) {
      if (multiple) {
        setValueUnwrapped(value == null ? EMPTY_ARRAY : [value]);
      } else if (Array.isArray(value)) {
        setValueUnwrapped(() => value[0] ?? null);
      }
    }
  }

  // Internally, selection is always tracked as an array of selected values.
  const selectedValues: any[] = React.useMemo(() => {
    if (multiple) {
      return Array.isArray(value) ? value : EMPTY_ARRAY;
    }
    // `null` is a value an item can have, as in Select, so it's selected while the value is
    // `null`. It's also the value when nothing is selected.
    return [value];
  }, [value, multiple]);

  const rootState = {
    id: generatedId,
    multiple: multipleProp,
    value: selectedValues,
    activateOnFocus,
    orientation,
    disabled,
  };

  const store = useRefWithInit(() => new ListboxStore({ ...rootState, items })).current;

  // Parts report the next selection as an array; convert it to the public shape.
  useContextCallback(
    store.context,
    'setValue',
    (nextSelectedValues: any[], eventDetails: ListboxRoot.ChangeEventDetails) => {
      // Nothing changes when the selection is the same, such as selecting all items twice.
      if (isSameSelection(nextSelectedValues, store.state.value)) {
        return;
      }

      const nextValue = multiple ? nextSelectedValues : (nextSelectedValues[0] ?? null);
      onValueChange?.(nextValue, eventDetails);

      if (eventDetails.isCanceled) {
        return;
      }

      // A function can itself be an item value.
      setValueUnwrapped(() => nextValue);
    },
  );

  useSyncedValues(store, rootState);

  useHighlightChangeNotifier<ListboxItemValue<Value, Multiple>>({
    store,
    onItemHighlighted,
  });

  return (
    <ListboxRootContext.Provider value={store}>
      <ListboxSelectionContext.Provider value={getSelectedValueSet(selectedValues)}>
        <ListboxItemsContext.Provider value={items}>
          <ListboxItemsSync store={store} items={items} />
          {children}
        </ListboxItemsContext.Provider>
      </ListboxSelectionContext.Provider>
    </ListboxRootContext.Provider>
  );
}

/**
 * Passes `items` to the store. Rendered before the parts, so its layout effect runs before theirs,
 * and the positions they register are looked up in the collection they rendered with.
 */
function ListboxItemsSync(props: { store: ListboxStore; items: ListboxItems | undefined }) {
  useSyncedValues(props.store, { items: props.items });
  return null;
}

type ListboxInputValue<Value, Multiple extends boolean | 'opt-in' | undefined> = Multiple extends
  true | 'opt-in'
  ? readonly Value[]
  : Value;

type ListboxOutputValue<Value, Multiple extends boolean | 'opt-in' | undefined> = Multiple extends
  true | 'opt-in'
  ? Value[]
  : Value;

type ListboxItemValue<Value, Multiple> = Multiple extends true | 'opt-in' ? Value : Value | null;

/**
 * An array of `Value`, which must be primitives. The value type is inferred from `readonly Value[]`
 * as a whole. Inferring it from `Value & ListboxPrimitiveValue` instead would have a lower priority
 * than an empty selection, which infers `never`.
 */
type ListboxPrimitiveItems<Value> = readonly Value[] &
  ([Value] extends [ListboxPrimitiveValue] ? unknown : readonly ListboxPrimitiveValue[]);

export interface ListboxRootProps<Value, Multiple extends boolean | 'opt-in' | undefined = false> {
  children?: React.ReactNode;
  /**
   * Whether the component should ignore user interaction.
   * @default false
   */
  disabled?: boolean | undefined;
  /**
   * Whether multiple items can be selected, and how selecting an item affects the current selection.
   * Space and Enter act like a click. During typeahead, Space continues the search.
   * - `false`: only one item can be selected.
   * - `true`: each item is toggled independently.
   * - `'opt-in'`: clicking or tapping an item replaces the selection. Hold a modifier key
   *   to select more than one item.
   * @default false
   */
  multiple?: Multiple | undefined;
  /**
   * Whether moving focus with the arrow keys, Home, End, or typeahead selects the focused item.
   * Moving focus to a disabled item clears the selection.
   * In both multiple selection modes, moving to an enabled item replaces other enabled selections.
   * @default false
   */
  activateOnFocus?: boolean | undefined;
  /**
   * The orientation of the listbox for keyboard navigation.
   * @default 'vertical'
   */
  orientation?: 'vertical' | 'horizontal' | undefined;
  /**
   * The uncontrolled value of the listbox when it's initially rendered.
   *
   * To render a controlled listbox, use the `value` prop instead.
   */
  defaultValue?: ListboxInputValue<Value, Multiple> | null | undefined;
  /**
   * The value of the listbox. Use when controlled.
   */
  value?: ListboxInputValue<Value, Multiple> | null | undefined;
  /**
   * Event handler called when the value of the listbox changes.
   */
  onValueChange?:
    | ((
        value:
          ListboxOutputValue<Value, Multiple> | (Multiple extends true | 'opt-in' ? never : null),
        eventDetails: ListboxRootChangeEventDetails,
      ) => void)
    | undefined;
  /**
   * Callback fired when an item is highlighted or unhighlighted.
   * Receives the highlighted item's value, which can be `null` in single selection mode,
   * or `undefined` if no item is highlighted. The event details describe why the highlight changed.
   * The `reason` can be:
   * - `'keyboard'`: the highlight changed due to keyboard navigation or typeahead.
   * - `'none'`: the highlight changed for another reason, such as an item receiving or losing focus.
   *
   * With `items`, scroll to the highlighted item when it isn't rendered yet. It's reported again
   * when the user presses a key that selects it or moves to it after it scrolled out of the
   * rendered items.
   * `eventDetails.index` is `-1` when no item is highlighted.
   */
  onItemHighlighted?:
    | ((
        highlightedValue: ListboxItemValue<Value, Multiple> | undefined,
        eventDetails: ListboxRootHighlightEventDetails,
      ) => void)
    | undefined;
  /**
   * Every item in the list, including those that aren't rendered, so keyboard navigation,
   * typeahead and selection can reach them in a virtualized list.
   * Can be an array of strings or numbers, each of which is an item's value and label, or a
   * collection created by `Listbox.createItems()` for objects or groups of items.
   * Pass the same array or collection on every render, since a new one makes every item render again.
   *
   * @type readonly Value[] | ListboxItemCollection<any, Value>
   */
  items?: ListboxPrimitiveItems<Value> | ListboxItemCollection<any, Value> | undefined;
}

export interface ListboxRootState {}

export type ListboxRootChangeEventReason = typeof REASONS.itemPress | typeof REASONS.listNavigation;

export type ListboxRootChangeEventDetails = BaseUIChangeEventDetails<ListboxRootChangeEventReason>;

export type ListboxRootHighlightEventReason = typeof REASONS.keyboard | typeof REASONS.none;

export type ListboxRootHighlightEventDetails = BaseUIGenericEventDetails<
  ListboxRootHighlightEventReason,
  {
    /**
     * The index of the highlighted item in the list, or `-1` when no item is highlighted.
     */
    index: number;
  }
>;

export namespace ListboxRoot {
  export type Props<
    Value,
    Multiple extends boolean | 'opt-in' | undefined = false,
  > = ListboxRootProps<Value, Multiple>;
  export type State = ListboxRootState;
  export type ChangeEventReason = ListboxRootChangeEventReason;
  export type ChangeEventDetails = ListboxRootChangeEventDetails;
  export type HighlightEventReason = ListboxRootHighlightEventReason;
  export type HighlightEventDetails = ListboxRootHighlightEventDetails;
}

/** Whether two selections hold the same values, in any order. */
function isSameSelection(a: any[], b: any[]) {
  if (a === b) {
    return true;
  }
  if (a.length !== b.length) {
    return false;
  }
  const selected = getSelectedValueSet(b);
  return a.every((value) => selected.has(value));
}
