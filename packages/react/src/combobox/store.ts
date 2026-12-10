import type { HTMLProps } from '../internals/types';
import { compareItemEquality, findItemIndex, findSelectionIndex } from '../internals/itemEquality';
import { hasNullItemLabel } from '../internals/resolveValueLabel';
import type { AriaCombobox } from './root/AriaCombobox';
import type { AdaptiveOriginMiddleware } from '../utils/popups/positioning/adaptiveOriginConstants';
import type {
  PopupInteractionReader,
  PositioningInteractionStore,
  ReferenceType,
} from '../utils/popups/types';
import { popupStoreSelectors } from '../utils/popups/store';
import { ValuePopupStore, valuePopupSelectors } from '../utils/popups/value-popup/ValuePopupStore';
import type {
  ValuePopupContext,
  ValuePopupState,
} from '../utils/popups/value-popup/ValuePopupStore';

export type State = ValuePopupState & {
  items: readonly any[] | undefined;

  inline: boolean;

  listProps: HTMLProps;
  inputProps: HTMLProps;
  // Root values every item reads, combined so each item needs a single subscription for them.
  itemRoot: {
    props: HTMLProps;
    id: string | undefined;
    selectionMode: 'single' | 'multiple' | 'none';
    disabled: boolean;
    readOnly: boolean;
  };

  /**
   * The id of the popup element, which the trigger points at with `aria-controls` while the input
   * is inside the popup.
   */
  popupElementId: string | undefined;
  inputElement: HTMLInputElement | null;
  inputGroupElement: HTMLDivElement | null;

  inputInsidePopup: boolean;
  inputOwnsFormValue: boolean;

  name: string | undefined;
  form: string | undefined;
  grid: boolean;
  virtualized: boolean;
  openOnInputClick: boolean;
  autoHighlight: false | 'always' | 'input-change';
  submitOnItemClick: boolean;
  hasInputValue: boolean;

  // The shared positioner reads this. A combobox has no adaptive origin, so it stays `undefined`.
  adaptiveOrigin: AdaptiveOriginMiddleware | undefined;

  /**
   * The values of the filtered `items` or `filteredItems`, in list order. The root writes it, and
   * leaves it `undefined` when the items are rendered directly.
   */
  filteredValues: readonly any[] | undefined;
  /**
   * The values of the directly rendered items, in list order. `Combobox.List` publishes it from the
   * items' composite registrations.
   */
  renderedValues: readonly any[];
  /**
   * Whether a query filters the list. The selection doesn't anchor list navigation while it does.
   */
  filtering: boolean;
  /**
   * The value `selectedIndex` locates. It follows `selectedValue` while closed. While open it moves
   * to the current value only when the list publishes a new item that holds it.
   */
  selectionAnchor: unknown;
};

/**
 * Non-reactive values shared with the combobox parts. Nothing here is observable through
 * `selectors`, so writing to a ref never notifies subscribers.
 */
export type ComboboxStoreContext = ValuePopupContext<AriaCombobox.OpenChangeEventDetails> & {
  /** The popup element. */
  readonly popupRef: React.RefObject<HTMLDivElement | null>;
  /** The empty-state element. */
  readonly emptyRef: React.RefObject<HTMLDivElement | null>;
  /** The input element that owns the combobox role. */
  readonly inputRef: React.RefObject<HTMLInputElement | null>;
  /** Internal dismiss button rendered before the popup content. */
  readonly startDismissRef: React.RefObject<HTMLSpanElement | null>;
  /** Internal dismiss button rendered after the popup content. */
  readonly endDismissRef: React.RefObject<HTMLSpanElement | null>;
  /** Container holding the selection chips. */
  readonly chipsContainerRef: React.RefObject<HTMLDivElement | null>;
  /** The clear button. */
  readonly clearRef: React.RefObject<HTMLButtonElement | null>;
  /** Item element that received the last pointerdown, to pair it with a mouseup. */
  readonly pointerDownItemRef: React.RefObject<Element | null>;
  /** Native event that triggered the in-flight selection. */
  readonly selectionEventRef: React.RefObject<MouseEvent | PointerEvent | KeyboardEvent | null>;

  // Commands. Seeded with `NOOP` when the store is constructed and assigned during the root's
  // first render, so they are not `readonly`.

  /** Clears what the open session left behind once the popup unmounts. */
  handleUnmount: () => void;
  /** Sets the input value. */
  setInputValue: (value: string, eventDetails: AriaCombobox.ChangeEventDetails) => void;
  /** Sets the selected value. */
  setSelectedValue: (value: any, eventDetails: AriaCombobox.ChangeEventDetails) => void;
  /** Sets the active index. */
  setIndices: (indices: {
    activeIndex?: number | null | undefined;
    type?: AriaCombobox.HighlightEventReason | undefined;
    event?: Event | undefined;
  }) => void;
  /** Mounts the popup subtree without opening it, to resolve derived item labels. */
  forceMount: () => void;
  /** Applies a selection originating from an item. */
  handleSelection: (event: MouseEvent | PointerEvent | KeyboardEvent, itemValue: any) => void;
  /** Requests submission of the owning form. */
  requestSubmit: () => void;
};

export const selectors = {
  ...valuePopupSelectors,
  items: (state: State) => state.items,
  hasNullItemLabel: (state: State, enabled: boolean) =>
    enabled ? hasNullItemLabel(state.items) : false,

  hasSelectionChips: (state: State) => {
    const selectedValue = state.selectedValue;
    return Array.isArray(selectedValue) && selectedValue.length > 0;
  },

  hasSelectedValue: (state: State) => {
    const { selectedValue, selectionMode } = state;
    if (selectedValue == null) {
      return false;
    }
    if (selectionMode === 'multiple' && Array.isArray(selectedValue)) {
      return selectedValue.length > 0;
    }
    return true;
  },

  inline: (state: State) => state.inline,
  // The values of the listed items, in list order.
  itemValues: getItemValues,

  isSelected: (state: State, itemValue: any) => {
    const comparer = state.isItemEqualToValue;
    const selectedValue = state.selectedValue;
    if (Array.isArray(selectedValue)) {
      return selectedValue.some((selectedItem) =>
        compareItemEquality(itemValue, selectedItem, comparer),
      );
    }
    return compareItemEquality(itemValue, selectedValue, comparer);
  },

  listProps: (state: State) => state.listProps,
  inputProps: (state: State) => state.inputProps,
  itemRoot: (state: State) => state.itemRoot,

  popupElementId: (state: State) => state.popupElementId,
  inputElement: (state: State) => state.inputElement,
  inputGroupElement: (state: State) => state.inputGroupElement,
  // See `interactions`.
  interactionOpen: (state: State) => popupStoreSelectors.open(state) || state.inline,
  // The shared selector hides the positioner while an opening popup mounts, which list navigation
  // reads as the list going away, resetting the highlight that typing just set.
  interactionPositionerElement: (state: State) => state.positionerElement,

  inputInsidePopup: (state: State) => state.inputInsidePopup,
  inputOwnsFormValue: (state: State) => state.inputOwnsFormValue,

  name: (state: State) => state.name,
  form: (state: State) => state.form,
  grid: (state: State) => state.grid,
  virtualized: (state: State) => state.virtualized,
  autoHighlight: (state: State) => state.autoHighlight,
  adaptiveOrigin: (state: State) => state.adaptiveOrigin,
};

export class ComboboxStore extends ValuePopupStore<
  State,
  ComboboxStoreContext,
  typeof selectors,
  AriaCombobox.OpenChangeEventDetails
> {
  /**
   * The store the interaction hooks read. An inline list renders for as long as it's in the tree,
   * so the hooks see it as open (`interactionOpen`) even while the open state is `false`. They also
   * see the positioner element for as long as it's in the DOM. Everything else is the store itself.
   */
  readonly interactions: PositioningInteractionStore = createInteractionView(this);

  // `selectedIndex` is derived here, in the same update that changes its inputs, so it has one
  // writer and every reader in a commit sees one consistent index.
  override setState(newState: Readonly<State>): void {
    const previous = this.state;
    const selectionAnchor = getSelectionAnchor(previous, newState);
    const itemValues = getItemValues(newState);
    const previousItemValues = getItemValues(previous);
    const selectionInputsUnchanged =
      selectionAnchor === previous.selectionAnchor &&
      itemValues === previousItemValues &&
      newState.filtering === previous.filtering &&
      newState.isItemEqualToValue === previous.isItemEqualToValue &&
      newState.selectionMode === previous.selectionMode;
    if (selectionInputsUnchanged) {
      super.setState(newState);
      return;
    }

    const selectedIndex = getSelectedIndex(previous, newState, selectionAnchor);
    super.setState({ ...newState, selectionAnchor, selectedIndex });
  }

  // The input, or the trigger when the input is inside the popup.
  protected getAnchorElement(state: Readonly<State>) {
    return state.inputInsidePopup ? state.triggerElement : state.inputElement;
  }

  // The input requests an open on every keystroke and press; only an actual change is one.
  protected isOpenChangeIgnored(nextOpen: boolean) {
    return nextOpen === this.select('open');
  }

  protected prepareUnmount() {
    this.context.handleUnmount();
    return {};
  }
}

function getItemValues(state: Readonly<State>): readonly any[] {
  return state.filteredValues ?? state.renderedValues;
}

function getSelectionAnchor(previous: Readonly<State>, next: Readonly<State>): unknown {
  if (!popupStoreSelectors.open(next)) {
    return next.selectedValue;
  }

  const itemValues = getItemValues(next);
  const previousItemValues = getItemValues(previous);
  if (itemValues === previousItemValues) {
    return next.selectionAnchor;
  }

  // A selection made while open moves the anchor only once a newly listed item holds it, as when
  // an app selects a result that loads afterwards. Items that were already listed keep it, even
  // when the list reorders them, so selecting while open doesn't move list navigation.
  const comparer = next.isItemEqualToValue;
  const multiple = next.selectionMode === 'multiple';
  const selectsNewItem = itemValues.some(
    (itemValue) =>
      findSelectionIndex([itemValue], next.selectedValue, comparer, multiple) !== null &&
      findItemIndex(previousItemValues, itemValue, comparer) === -1,
  );
  return selectsNewItem ? next.selectedValue : next.selectionAnchor;
}

function getSelectedIndex(
  previous: Readonly<State>,
  next: Readonly<State>,
  selectionAnchor: unknown,
): number | null {
  // List navigation highlights the item at a new selected index. So once an open list has items,
  // the index only moves with the anchor or the filter. It never follows the selected item as the
  // list reorders, or replaces a highlight when an item that was already listed comes to hold it.
  const keepsIndex =
    popupStoreSelectors.open(next) &&
    popupStoreSelectors.open(previous) &&
    getItemValues(previous).length > 0 &&
    selectionAnchor === previous.selectionAnchor &&
    next.filtering === previous.filtering;
  if (keepsIndex) {
    return previous.selectedIndex;
  }

  // A typed query filters the list, so the selection doesn't anchor navigation through it.
  if (next.selectionMode === 'none' || next.filtering) {
    return null;
  }

  const itemValues = getItemValues(next);
  return findSelectionIndex(
    itemValues,
    selectionAnchor,
    next.isItemEqualToValue,
    next.selectionMode === 'multiple',
  );
}

type InteractionKey =
  'open' | 'transitionStatus' | 'anchorElement' | 'anchor' | 'positionerElement' | 'defaultPopupId';

function createInteractionView(store: ComboboxStore): PositioningInteractionStore {
  const getKey = (key: InteractionKey): keyof typeof selectors => {
    if (key === 'open') {
      return 'interactionOpen';
    }
    return key === 'positionerElement' ? 'interactionPositionerElement' : key;
  };

  return {
    select: ((key: InteractionKey) => store.select(getKey(key))) as PopupInteractionReader,
    useState: ((key: InteractionKey) => store.useState(getKey(key))) as PopupInteractionReader,
    set: (key: 'anchorOverride' | 'anchorElement', value: ReferenceType | null) =>
      store.set(key, value),
    setOpen: store.setOpen,
    context: store.context,
    clearPositioning: () => store.clearPositioning(),
  };
}
