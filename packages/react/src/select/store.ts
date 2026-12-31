import type { HTMLProps } from '../internals/types';
import { compareItemEquality, findSelectionIndex } from '../internals/itemEquality';
import { hasNullItemLabel, stringifyAsValue } from '../internals/resolveValueLabel';
import type { Group } from '../internals/resolveValueLabel';
import { popupStoreSelectors } from '../utils/popups/store';
import { isKeyboardOpen } from '../utils/isKeyboardOpen';
import { normalizeScrollOffset } from '../utils/scrollEdges';
import { getMaxScrollTop } from './popup/utils';
import type { ListHighlightReason } from '../internals/list/scrollActivation';
import type { VirtualizerRegistry } from '../virtualizer/host';
import type { SelectRoot } from './root/SelectRoot';
import { ValuePopupStore, valuePopupSelectors } from '../utils/popups/value-popup/ValuePopupStore';
import type {
  ValuePopupContext,
  ValuePopupState,
} from '../utils/popups/value-popup/ValuePopupStore';

/** What each item publishes through the list, in list order. */
export interface SelectItemMetadata {
  value: unknown;
  textRef: React.RefObject<HTMLElement | null>;
}

export type State = ValuePopupState & {
  items:
    | Record<string, React.ReactNode>
    | ReadonlyArray<{ label: React.ReactNode; value: any }>
    | ReadonlyArray<Group<any>>
    | ReadonlyArray<unknown>
    | undefined;
  /** What moved the highlight to `activeIndex`, which decides whether a `<Virtualizer>` scrolls. */
  highlightType: ListHighlightReason;
  highlightItemOnHover: boolean;
  itemToStringValue: ((item: any) => string) | undefined;

  // Root values every item reads, combined so each item needs a single subscription for them.
  itemRoot: {
    props: HTMLProps;
    multiple: boolean;
    disabled: boolean;
    readOnly: boolean;
    isItemEqualToValue: (itemValue: any, selectedValue: any) => boolean;
    isItemDisabled: ((itemValue: any, index: number) => boolean) | undefined;
  };
  listElement: HTMLDivElement | null;

  scrollUpArrowVisible: boolean;
  scrollDownArrowVisible: boolean;

  hasScrollArrows: boolean;

  // A filterable select keeps real focus on its input and navigates the list virtually.
  keyboardOpen: boolean;
  /** Whether list navigation can start from the selected option, which filtering moves. */
  navigateFromSelected: boolean;
  inputProps: HTMLProps;
  highlightedItem: HTMLElement | undefined;
  /**
   * The values of the mounted items in list order, as the list last published them, or of all
   * `items` when a `<Virtualizer>` renders the list.
   */
  itemValues: readonly any[];
  /**
   * The value `selectedIndex` locates. It follows `selectedValue` while closed and opening. Once
   * open it only moves when the list publishes new items, so selecting an item doesn't move
   * navigation.
   */
  selectionAnchor: unknown;
};

/**
 * Non-reactive values shared with the select parts. Nothing here is observable through
 * `selectors`, so writing to a ref never notifies subscribers.
 */
export type SelectStoreContext = ValuePopupContext<SelectRoot.OpenChangeEventDetails> & {
  /** Holds the `<Virtualizer>` that renders the list, if there is one. */
  readonly virtualizationRegistry: VirtualizerRegistry;
  /** Only the presence of scroll arrows affects the list's scrollbar. */
  scrollArrowCount: number;
  readonly scrollHandlerRef: React.RefObject<((scroller: HTMLDivElement) => void) | null>;
  readonly valueRef: React.RefObject<HTMLSpanElement | null>;
  readonly selectionRef: React.RefObject<{
    allowUnselectedMouseUp: boolean;
    allowSelectedMouseUp: boolean;
    dragY: number;
  }>;
  /**
   * The latest values of the items that `itemValues` holds. Unlike `itemValues`, it also follows an
   * item whose value is replaced by an equal one.
   */
  readonly valuesRef: React.RefObject<readonly any[]>;
  /** The text elements of the mounted items in list order, as the list last published them. */
  readonly itemTextRefsRef: React.RefObject<ReadonlyArray<React.RefObject<HTMLElement | null>>>;
  readonly alignItemWithTriggerActiveRef: React.RefObject<boolean>;
  /** The value the select first rendered with. */
  readonly initialValue: any;
  /**
   * Whether the select is wrapped in `Select.FilterProvider`, so real focus stays on
   * `Select.Input` while the list is navigated with `aria-activedescendant`. Fixed for the store's
   * lifetime.
   */
  readonly filterable: boolean;
  /** Whether the trigger was last pressed by a screen reader. Only a filterable select sets it. */
  virtualPress: boolean;

  // Callbacks. Initialized when the store is constructed and assigned during the root's
  // first render, so they are not `readonly`.
  isItemEqualToValue: State['isItemEqualToValue'];
  /**
   * Returns the value and selection mode of the committed render. When options and a controlled
   * value change together, the items are reconciled before the store syncs, and the store's copy
   * would clear the new selection. https://github.com/mui/base-ui/issues/5875
   */
  getSelection: () => { value: any; multiple: boolean };
  /** `toggledItem` is the item a multiple select's press adds or removes. */
  setValue: (
    nextValue: any,
    eventDetails: SelectRoot.ChangeEventDetails,
    toggledItem?: { value: unknown },
  ) => void;
  /** Called with the item a multiple select's press toggled, once the change is accepted. */
  onItemToggle: (itemValue: unknown, eventDetails: SelectRoot.ChangeEventDetails) => void;
  /**
   * Publishes the highlighted element for a filterable select, and reports the highlighted item
   * through `onItemHighlighted` if it changed.
   */
  syncHighlight: () => void;
};

export const selectors = {
  ...valuePopupSelectors,
  hasNullItemLabel: (state: State, enabled: boolean) => enabled && hasNullItemLabel(state.items),
  multiple: (state: State) => state.selectionMode === 'multiple',

  hasSelectedValue: (state: State) => {
    const { selectedValue, itemToStringValue } = state;
    if (selectedValue == null) {
      return false;
    }
    if (state.selectionMode === 'multiple' && Array.isArray(selectedValue)) {
      return selectedValue.length > 0;
    }

    return stringifyAsValue(selectedValue, itemToStringValue) !== '';
  },

  // Whether an item is the active one, as a single value so each item needs one subscription. The
  // highlight stays while the popup closes, but the tab stop doesn't. `open` is the effective open
  // state, so a controlled `open` prop counts.
  itemActivity: (state: State, index: number) => {
    if (state.activeIndex !== index) {
      return undefined;
    }
    return popupStoreSelectors.open(state) ? 'open' : 'closing';
  },

  isSelected: (state: State, itemValue: any) => {
    const comparer = state.isItemEqualToValue;
    const selectedValue = state.selectedValue;

    if (state.selectionMode === 'multiple') {
      return (
        Array.isArray(selectedValue) &&
        selectedValue.some((selectedItem) => compareItemEquality(itemValue, selectedItem, comparer))
      );
    }

    // The value is the source of truth: a stale `selectedIndex` (e.g. the controlled
    // value changes while the popup is open, where the index sync is deferred) must not
    // keep a previously selected item marked as selected.
    return compareItemEquality(itemValue, selectedValue, comparer);
  },
  highlightedItemId: (state: State) => state.highlightedItem?.id || undefined,
};

export class SelectStore extends ValuePopupStore<
  State,
  SelectStoreContext,
  typeof selectors,
  SelectRoot.OpenChangeEventDetails
> {
  protected getAnchorElement(state: Readonly<State>) {
    return state.triggerElement;
  }

  // `selectedIndex` is derived from the published items and the selection anchor in the same
  // update that changes them, so every reader in a commit sees one consistent index.
  override setState(newState: Readonly<State>): void {
    const previous = this.state;
    // A value set as the popup opens, such as from `onOpenChange`, can land a render after it, so
    // the anchor freezes only once the open transition settles. A reopen during the exit
    // animation goes from `'ending'` straight to settled, without `'starting'`.
    const hasOpenTransitionSettled =
      popupStoreSelectors.open(newState) &&
      popupStoreSelectors.transitionStatus(newState) === undefined;
    const selectionAnchor: unknown = hasOpenTransitionSettled
      ? newState.selectionAnchor
      : newState.selectedValue;
    const selectionInputsUnchanged =
      selectionAnchor === previous.selectionAnchor &&
      newState.itemValues === previous.itemValues &&
      newState.isItemEqualToValue === previous.isItemEqualToValue &&
      newState.selectionMode === previous.selectionMode;
    if (selectionInputsUnchanged) {
      super.setState(newState);
      return;
    }

    const selectedIndex = findSelectionIndex(
      newState.itemValues,
      selectionAnchor,
      newState.isItemEqualToValue,
      newState.selectionMode === 'multiple',
    );
    super.setState({ ...newState, selectionAnchor, selectedIndex });
  }

  /** Moves the highlight along with the reason, so that the two never describe different moves. */
  setActiveIndex(activeIndex: number | null, highlightType: ListHighlightReason) {
    // Highlighting an item focuses it, which reports the same index again without a reason.
    if (activeIndex !== this.state.activeIndex || highlightType !== 'none') {
      this.update({ activeIndex, highlightType });
    }
  }

  /**
   * The element that scrolls the items: the `<Virtualizer>` in the list, the list, or the popup
   * when there's no list.
   */
  getScroller(): HTMLElement | null {
    return (
      this.context.virtualizationRegistry.virtualizer?.getScrollElement() ??
      this.state.listElement ??
      this.context.popupRef.current
    );
  }

  /** Shows the scroll arrows on the sides the scroller can still scroll to. */
  syncScrollArrows(scroller: HTMLElement) {
    const maxScrollTop = getMaxScrollTop(scroller);
    const scrollTop = normalizeScrollOffset(scroller.scrollTop, maxScrollTop);

    this.update({
      scrollUpArrowVisible: scrollTop > 0,
      scrollDownArrowVisible: scrollTop < maxScrollTop,
    });
  }

  protected prepareOpenChange(nextOpen: boolean, eventDetails: SelectRoot.OpenChangeEventDetails) {
    return {
      ...super.prepareOpenChange(nextOpen, eventDetails),
      keyboardOpen: nextOpen && isKeyboardOpen(eventDetails.reason, eventDetails.event),
    };
  }

  protected prepareUnmount() {
    return {
      activeIndex: null,
      scrollUpArrowVisible: false,
      scrollDownArrowVisible: false,
    };
  }
}
