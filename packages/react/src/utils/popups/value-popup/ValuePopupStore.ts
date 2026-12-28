import type * as React from 'react';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import type { Side } from '../../../internals/useAnchorPositioning';
import { BasePopupStore, getPressPopupInstantType, popupStoreSelectors } from '../store';
import type {
  PopupOpenChangeEventDetails,
  PopupOpenChangeState,
  PopupStoreContext,
  PopupStoreState,
} from '../store';

/**
 * State common to popups that pick a value from a list of items: Select, Combobox and
 * Autocomplete.
 */
export type ValuePopupState = PopupStoreState<unknown> & {
  id: string | undefined;
  labelId: string | undefined;

  itemToStringLabel?: ((item: any) => string) | undefined;
  isItemEqualToValue: (itemValue: any, selectedValue: any) => boolean;

  selectedValue: any;
  selectionMode: 'single' | 'multiple' | 'none';

  /**
   * Whether the popup subtree is mounted while closed, so the items can register.
   * Combobox sets `'items'` when the labels still come from its `items` prop, not the DOM.
   */
  forceMounted: boolean | 'items';
  openMethod: InteractionType | null;
  instantType: 'click' | 'dismiss' | undefined;

  activeIndex: number | null;
  selectedIndex: number | null;

  triggerElement: HTMLElement | null;
  listElement: HTMLElement | null;
  popupSide: Side | null;

  disabled: boolean;
  readOnly: boolean;
  required: boolean;
  modal: boolean;
};

/**
 * Non-reactive values common to popups that pick a value from a list of items.
 */
export type ValuePopupContext<ChangeEventDetails> = PopupStoreContext<ChangeEventDetails> & {
  /** Item elements in list order. */
  readonly listRef: React.RefObject<Array<HTMLElement | null>>;
  /** Item text labels in list order, used for typeahead. */
  readonly labelsRef: React.RefObject<Array<string | null>>;
  /** Item values in list order. */
  readonly valuesRef: React.RefObject<Array<any>>;
};

type S = ValuePopupState;

export const valuePopupSelectors = {
  ...popupStoreSelectors,

  isActive: (state: S, index: number) => state.activeIndex === index,

  // The popup anchors to the element the Root keeps in `anchorElement` rather than to the element
  // that opened it.
  anchor: (state: S) => state.anchorOverride ?? state.anchorElement,
};

/**
 * The store of a popup that picks a value from a list of items. It has a single anchor (see
 * `getAnchorElement`) and no trigger registry.
 */
export abstract class ValuePopupStore<
  State extends ValuePopupState,
  Context extends ValuePopupContext<ChangeEventDetails>,
  Selectors extends Record<string, (state: Readonly<State>, ...args: any[]) => any>,
  ChangeEventDetails extends PopupOpenChangeEventDetails,
> extends BasePopupStore<State, Context, Selectors, ChangeEventDetails> {
  /**
   * Returns the element the popup belongs to, which the interaction hooks see as its anchor.
   */
  protected abstract getAnchorElement(state: Readonly<State>): Element | null;

  override setState(newState: Readonly<State>): void {
    const previous = this.state;
    // A press on another element and positioning both change `anchorElement`, so it's restored
    // whenever the anchor, the open state or the positioner changes. Deriving it here rather than
    // in an effect keeps it in the same commit as the change.
    const anchorElement = this.getAnchorElement(newState);
    if (
      anchorElement !== this.getAnchorElement(previous) ||
      popupStoreSelectors.open(newState) !== popupStoreSelectors.open(previous) ||
      newState.positionerElement !== previous.positionerElement
    ) {
      super.setState({ ...newState, anchorElement });
      return;
    }
    super.setState(newState);
  }

  protected anchorsToActiveTrigger() {
    return false;
  }

  protected prepareOpenChange(
    nextOpen: boolean,
    eventDetails: ChangeEventDetails,
  ): PopupOpenChangeState<State> {
    // `State` is generic, so TypeScript can't see that `instantType` is one of its keys.
    return {
      instantType: getPressPopupInstantType(nextOpen, eventDetails.reason, eventDetails.event),
    } as PopupOpenChangeState<State>;
  }

  protected prepareOpenPropChange(): PopupOpenChangeState<State> {
    return { instantType: undefined } as PopupOpenChangeState<State>;
  }
}
