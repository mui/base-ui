import type * as React from 'react';
import { activeElement, contains, getTarget } from '@base-ui/utils/shadowDom';
import { ownerDocument } from '@base-ui/utils/owner';
import { platform } from '@base-ui/utils/platform';
import { isElement } from '@floating-ui/utils/dom';
import { REASONS } from '../../internals/reasons';
import type { MaybeBaseUIEvent } from '../../internals/types';
import { stopEvent } from '../../utils/popups/event';
import { dispatchClickWithModifiers } from '../../utils/dispatchClickWithModifiers';
import type { UseTypeaheadReturnValue } from '../../utils/popups/interactions/useTypeahead';
import type { TreeItemValue, TreeMultiple, TreeDefaultItem } from '../store/types';

import type { TreeStore } from '../store/TreeStore';
import { selectors } from '../store/selectors';
import type { RowKey } from './TreeRowNavigation';
import { getFocusLocation } from './TreeFocusPlugin';
import { isWithinInteractiveContent } from '../utils/isWithinInteractiveContent';
import { getItemValue, ITEM_KEY_ATTRIBUTE } from '../utils/itemKey';
import {
  getFirstNavigableChild,
  getFirstNavigableItem,
  getLastNavigableItem,
  getNextNavigableItem,
  getPreviousNavigableItem,
} from '../store/treeNavigation';

type TreeTypeahead = Pick<UseTypeaheadReturnValue, 'onKeyDown' | 'endSession'>;

function isPrintableKey(key: string): boolean {
  return key.length === 1 && !!key.match(/\S/);
}

export class TreeInteractionPlugin<TItem = TreeDefaultItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  private typeahead: TreeTypeahead | null = null;

  private typing = false;

  private keyboardClick = false;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
  }

  public registerTypeahead(typeahead: TreeTypeahead) {
    this.typeahead = typeahead;
    return () => {
      if (this.typeahead === typeahead) {
        this.typeahead = null;
        this.typing = false;
      }
    };
  }

  public readonly setTyping = (typing: boolean) => {
    this.typing = typing;
  };

  public readonly handleTypeaheadMatch = (index: number, event: React.KeyboardEvent) => {
    // The key did something, so it doesn't also trigger a shortcut outside the tree.
    stopEvent(event);
    const itemValue = selectors.flatList(this.store.state)[index];
    // Shift can type an uppercase letter, so it doesn't suppress activation here.
    this.navigateTo(itemValue, event.nativeEvent);
  };

  private handleKeyDown(
    event: React.KeyboardEvent,
    itemValue: TreeItemValue,
    inRow?: RowKey['inRow'],
  ) {
    this.store.focus.handleKeyDown(event);
    const ctrlPressed = event.ctrlKey || event.metaKey;
    const key = event.key;
    const { multiple, activateOnFocus } = this.store.state;
    const mac = platform.os.mac;
    // With multiple selection, Option+Space toggles the focused item on macOS, which
    // reserves Ctrl+Space and Cmd+Space. Option+Space types a non-breaking space, so
    // the physical key is matched.
    const macToggle =
      mac &&
      multiple !== false &&
      event.altKey &&
      !ctrlPressed &&
      event.nativeEvent.code === 'Space';
    const verticalArrow = key === 'ArrowDown' || key === 'ArrowUp';
    // Ctrl+Arrow moves focus without moving the selection.
    // macOS reserves Ctrl+Arrow, so Option+Arrow does it there.
    const moveFocusOnly =
      verticalArrow &&
      multiple &&
      (multiple === 'opt-in' || activateOnFocus) &&
      !event.shiftKey &&
      (mac ? event.altKey && !ctrlPressed : ctrlPressed && !event.altKey);
    // Alt on any key, and Ctrl/Cmd on an arrow, are left to the browser unless
    // they make one of the gestures above.
    const arrow = verticalArrow || key === 'ArrowLeft' || key === 'ArrowRight';
    if (!moveFocusOnly && ((event.altKey && !macToggle) || (ctrlPressed && arrow))) {
      return;
    }
    const isRtl = this.store.state.direction === 'rtl';
    const expandKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
    const collapseKey = isRtl ? 'ArrowRight' : 'ArrowLeft';

    // Ignore key auto-repeat so holding Space or Enter doesn't rapidly re-toggle the item.
    if (event.repeat && (key === ' ' || key === 'Enter' || macToggle)) {
      event.preventDefault();
      return;
    }

    // While a typeahead is in progress, an unmodified Space belongs to a multi-word label
    // ("New Folder") and falls through to it below. Ctrl+Space, and Shift+Space with multiple
    // selection, never type.
    const modifiedSpace = ctrlPressed || (event.shiftKey && multiple !== false);
    if (macToggle || (key === ' ' && (modifiedSpace || !this.typing))) {
      this.activateItem(itemValue, event, ctrlPressed, macToggle);
      // Even on an item that can't be selected, so the page doesn't scroll.
      event.preventDefault();
    } else if (
      key === 'Enter' &&
      // As on a button, a keydown whose default was prevented does nothing.
      !event.defaultPrevented
    ) {
      if (
        this.store.focus.actOnItem(itemValue, event, () =>
          this.store.expansion.toggleItemExpansion(itemValue, REASONS.itemPress, event.nativeEvent),
        )
      ) {
        event.preventDefault();
      } else if (!this.activateItem(itemValue, event, ctrlPressed)) {
        this.store.rowNavigation.followLink(itemValue, event);
      }
    } else if (verticalArrow) {
      event.preventDefault();
      const targetItem = (key === 'ArrowDown' ? getNextNavigableItem : getPreviousNavigableItem)(
        this.store.state,
        itemValue,
      );
      if (targetItem != null) {
        this.handleNavigationKey(targetItem, event, inRow);
        if (multiple && event.shiftKey) {
          this.store.selection.extendTo(
            targetItem,
            itemValue,
            REASONS.listNavigation,
            event.nativeEvent,
          );
        }
      }
    } else if (key === expandKey) {
      const expanded = selectors.isItemExpanded(this.store.state, itemValue);
      if (!expanded && this.store.expansion.canToggleItemExpansion(itemValue)) {
        this.store.focus.actOnItem(itemValue, event, () =>
          this.store.expansion.setItemExpansion(
            itemValue,
            true,
            REASONS.listNavigation,
            event.nativeEvent,
          ),
        );
      } else {
        this.store.rowNavigation.enter(itemValue, event, () => {
          const firstFocusableChild = selectors.isItemExpanded(this.store.state, itemValue)
            ? getFirstNavigableChild(this.store.state, itemValue)
            : null;
          if (firstFocusableChild != null) {
            this.handleNavigationKey(firstFocusableChild, event);
          }
        });
      }
      event.preventDefault();
    } else if (key === collapseKey) {
      if (
        this.store.expansion.canToggleItemExpansion(itemValue) &&
        selectors.isItemExpanded(this.store.state, itemValue)
      ) {
        this.store.focus.actOnItem(itemValue, event, () =>
          this.store.expansion.setItemExpansion(
            itemValue,
            false,
            REASONS.listNavigation,
            event.nativeEvent,
          ),
        );
      } else {
        const parent = selectors.itemParentValue(this.store.state, itemValue);
        if (parent != null) {
          this.handleNavigationKey(parent, event);
        }
      }
      event.preventDefault();
    } else if (key === 'Home' || key === 'End') {
      const edgeItem = (key === 'Home' ? getFirstNavigableItem : getLastNavigableItem)(
        this.store.state,
      );
      if (edgeItem != null) {
        if (!this.store.state.disabled && multiple && ctrlPressed && event.shiftKey) {
          this.store.selection.selectRangeTo(
            itemValue,
            edgeItem,
            REASONS.listNavigation,
            event.nativeEvent,
          );
        }
        this.handleNavigationKey(edgeItem, event, inRow);
      }
      event.preventDefault();
    } else if ((key === 'PageDown' || key === 'PageUp') && !ctrlPressed && !event.shiftKey) {
      const pageSize = this.store.rows.getPageSize(itemValue);
      if (pageSize > 0) {
        const step = key === 'PageDown' ? getNextNavigableItem : getPreviousNavigableItem;
        let targetItem = itemValue;
        for (let i = 0; i < pageSize; i += 1) {
          const nextItem = step(this.store.state, targetItem);
          if (nextItem == null) {
            break;
          }
          targetItem = nextItem;
        }
        this.handleNavigationKey(targetItem, event);
        event.preventDefault();
      }
    } else if (key === '*') {
      this.store.focus.actOnItem(itemValue, event, () =>
        this.store.expansion.expandAllSiblings(
          itemValue,
          REASONS.listNavigation,
          event.nativeEvent,
        ),
      );
      event.preventDefault();
    } else if (
      ctrlPressed &&
      multiple &&
      // On a layout without Latin letters, the key in the position of A selects everything.
      (key === 'a' || key === 'A' || (event.nativeEvent.code === 'KeyA' && !/^[a-z]$/i.test(key)))
    ) {
      this.store.selection.selectAll(REASONS.listNavigation, event.nativeEvent);
      event.preventDefault();
    }

    // Shift isn't excluded, as it types uppercase letters.
    else if (!ctrlPressed && (isPrintableKey(key) || key === ' ')) {
      // With a filter input, typing on a row continues the query instead: focus
      // moves before the key's default action, which then types into the input.
      if (isPrintableKey(key) && this.store.filtering?.focusInput()) {
        return;
      }
      this.typeahead?.onKeyDown(event);
    }
  }

  private activateItem(
    itemValue: TreeItemValue,
    event: React.KeyboardEvent,
    ctrlPressed: boolean,
    macToggle = false,
  ) {
    if (!selectors.canItemBeSelected(this.store.state, itemValue)) {
      return false;
    }
    if (event.defaultPrevented) {
      return true;
    }
    event.preventDefault();
    const element = this.store.rows.getItemDOMElement(itemValue);
    // The list holds focus for a row that isn't rendered: the key acts on the item directly, as
    // in Listbox, and the row's handlers don't run.
    if (element == null) {
      this.store.focus.actOnItem(itemValue, event, () =>
        this.store.selection.press(
          itemValue,
          { shiftKey: event.shiftKey, ctrlKey: ctrlPressed || macToggle },
          REASONS.itemPress,
          event.nativeEvent,
        ),
      );
      return true;
    }
    // The key presses the row through its click, as on a button, so the item's `onClick` runs
    // first and can call `preventBaseUIHandler()`. Option+Space toggles the row like a Cmd+click.
    this.keyboardClick = true;
    try {
      dispatchClickWithModifiers(
        element,
        macToggle
          ? { shiftKey: event.shiftKey, ctrlKey: false, altKey: event.altKey, metaKey: true }
          : event,
      );
    } finally {
      this.keyboardClick = false;
    }
    return true;
  }

  private handleNavigationKey(
    itemValue: TreeItemValue,
    event: React.KeyboardEvent,
    inRow?: RowKey['inRow'],
  ) {
    // A navigation key ends the search, so Space selects the row it reaches.
    this.typeahead?.endSession();
    // Modified keys move focus only or handle a range separately.
    if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) {
      this.store.focus.focusItem(itemValue, event.nativeEvent, inRow);
      return;
    }
    this.navigateTo(itemValue, event.nativeEvent, inRow);
  }

  public navigateTo(itemValue: TreeItemValue, event: KeyboardEvent, inRow?: RowKey['inRow']) {
    const previous = this.store.state.focusedItemValue;
    this.store.focus.focusItem(itemValue, event, inRow);
    const { activateOnFocus, focusedItemValue } = this.store.state;
    if (activateOnFocus && previous !== itemValue && focusedItemValue === itemValue) {
      this.store.selection.moveTo(itemValue, REASONS.listNavigation, event);
    }
  }

  private getItemIdFromEvent(event: React.SyntheticEvent): TreeItemValue | null {
    const itemKey = (event.currentTarget as HTMLElement).getAttribute(ITEM_KEY_ATTRIBUTE);
    if (itemKey == null) {
      return null;
    }
    const itemValue = getItemValue(itemKey);
    return selectors.hasItem(this.store.state, itemValue) ? itemValue : null;
  }

  private isEventFromInteractiveDescendant(event: React.SyntheticEvent): boolean {
    const target = getTarget(event.nativeEvent);
    return (
      isElement(target) &&
      isWithinInteractiveContent(target, event.currentTarget as Element, (node) =>
        this.store.rowNavigation.ownsEvents(node),
      )
    );
  }

  /** React events bubble through the row from portaled content, such as a popup. */
  private isEventFromOutsideItem(event: React.SyntheticEvent): boolean {
    const target = getTarget(event.nativeEvent);
    return isElement(target) && !contains(event.currentTarget as Element, target);
  }

  private readonly handleItemFocus = (event: React.FocusEvent) => {
    const itemValue = this.getItemIdFromEvent(event);
    if (itemValue == null || this.isEventFromOutsideItem(event)) {
      return;
    }
    this.store.focus.handleRowFocus(itemValue, event);
  };

  private readonly handleItemMouseDown = (event: React.MouseEvent) => {
    const itemValue = this.getItemIdFromEvent(event);
    if (itemValue == null || this.isEventFromOutsideItem(event)) {
      return;
    }
    const itemDisabled = selectors.isItemDisabled(this.store.state, itemValue);

    // The tree can't track focus inside a row that can't be focused, so a press
    // focuses nothing in it, not even a control that stays focusable while disabled.
    if (itemDisabled && !selectors.canItemBeFocused(this.store.state, itemValue)) {
      event.preventDefault();
      return;
    }

    const fromInteractiveDescendant = this.isEventFromInteractiveDescendant(event);
    // `mousedown` fires before the native focus event. `onClick` would be too late for
    // `onItemHighlighted`. A press on a disabled row itself is prevented below, so no focus
    // follows it, and the recorded press would be read by whatever moved focus next. A control
    // in that row still takes focus.
    if (!itemDisabled || fromInteractiveDescendant) {
      this.store.focus.recordPress(event.nativeEvent);
    }
    // The control owns its press, such as a shift-click selecting text.
    if (fromInteractiveDescendant) {
      return;
    }

    const hasModifier = event.shiftKey || event.ctrlKey || event.metaKey;

    // Prevents selecting text with a modifier press, and the browser from focusing a disabled
    // item.
    if (hasModifier || itemDisabled) {
      event.preventDefault();
    }

    // preventDefault above blocks the browser's native focus, so a modifier press focuses the row
    // itself, as a plain press would.
    if (hasModifier && !itemDisabled) {
      const rootElement = this.store.context.rootRef.current;
      if (rootElement != null) {
        const active = activeElement(ownerDocument(rootElement));
        const itemElement = this.store.rows.getItemDOMElement(itemValue);
        if (active !== itemElement) {
          (itemElement ?? rootElement).focus();
        }
      }
    }
  };

  public readonly rootEventHandlers = {
    onBlur: (event: React.FocusEvent) => {
      if (!contains(event.currentTarget, event.relatedTarget as Element | null)) {
        this.typeahead?.endSession();
        this.store.focus.handleFocusLeave(event);
      }
    },
    onKeyDown: (event: MaybeBaseUIEvent<React.KeyboardEvent>) => {
      // A row or control handler that calls `preventBaseUIHandler()` opts out of
      // the tree's handling, which is delegated to the root.
      if (event.baseUIHandlerPrevented) {
        return;
      }
      const target = getTarget(event.nativeEvent);
      if (!isElement(target) || this.handleExpansionAction(event, target)) {
        return;
      }
      // The list holds focus for a row that isn't rendered, so it takes the row's keys.
      // After a press on the list, nothing is highlighted, and the keys start from the tab stop.
      const onList = target === event.currentTarget;
      const focusedId =
        this.store.state.focusedItemValue ??
        (onList ? selectors.tabbableItemValue(this.store.state) : null);
      const row = onList || focusedId == null ? null : this.store.rows.getItemDOMElement(focusedId);
      // What the row renders outside it, such as a popup, keeps all of its keys.
      if (!onList && (row == null || !contains(row, target))) {
        if (!contains(event.currentTarget, target)) {
          this.store.rowNavigation.handlePopupKeyDown(event, null);
        }
        return;
      }
      const rowKey = this.store.rowNavigation.handleKeyDown(event, focusedId, row, target);
      if (rowKey != null && focusedId != null) {
        this.handleKeyDown(event, focusedId, rowKey.inRow);
      }
    },
  };

  /**
   * TalkBack's Expand and Collapse actions reach a row as an Arrow Right or Arrow Left key press
   * that Chrome sends without focusing it, whatever the text direction. A keyboard's key press goes
   * to the focused element, so one on a row that doesn't have focus is such an action. On the
   * focused row, the two can't be told apart, so the keys follow the text direction there.
   */
  private handleExpansionAction(event: React.KeyboardEvent, target: Element): boolean {
    if (
      (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return false;
    }
    const itemKey = target.getAttribute(ITEM_KEY_ATTRIBUTE);
    if (itemKey == null || target === activeElement(ownerDocument(target))) {
      return false;
    }
    const itemValue = getItemValue(itemKey);
    // A nested tree's row is handled by its own root.
    if (this.store.rows.getItemDOMElement(itemValue) !== target) {
      return false;
    }
    event.preventDefault();
    const expand = event.key === 'ArrowRight';
    if (
      this.store.expansion.canToggleItemExpansion(itemValue) &&
      selectors.isItemExpanded(this.store.state, itemValue) !== expand
    ) {
      this.store.expansion.setItemExpansion(
        itemValue,
        expand,
        REASONS.listNavigation,
        event.nativeEvent,
      );
    }
    // Focus follows the screen reader to the row, unless it is outside the tree, such
    // as in a filter input.
    const rootElement = this.store.context.rootRef.current;
    if (rootElement != null && getFocusLocation(rootElement) !== 'outside') {
      this.store.focus.focusItem(itemValue, event.nativeEvent);
    }
    return true;
  }

  private readonly handleItemPointerDown = (): void => {
    // A press ends the search, so Space selects the row it reaches. Not on `mousedown`,
    // which a press on the expansion trigger cancels.
    this.typeahead?.endSession();
  };

  private readonly handleItemClick = (event: React.MouseEvent): void => {
    if (this.isEventFromOutsideItem(event) || this.isEventFromInteractiveDescendant(event)) {
      return;
    }
    const itemValue = this.getItemIdFromEvent(event);
    if (itemValue == null) {
      return;
    }
    const { multiple } = this.store.state;
    const ctrlKey = event.ctrlKey || event.metaKey;
    const pressed = this.store.selection.press(
      itemValue,
      { shiftKey: event.shiftKey, ctrlKey },
      REASONS.itemPress,
      event.nativeEvent,
    );
    if (pressed && multiple && (event.shiftKey || ctrlKey)) {
      return;
    }

    // The second click of a double-click must not toggle the row straight back.
    // Space only selects, and Enter tried to expand before it clicked.
    if (this.store.state.expandOnClick && event.detail <= 1 && !this.keyboardClick) {
      this.store.expansion.toggleItemExpansion(itemValue, REASONS.itemPress, event.nativeEvent);
    }
  };

  private readonly handleItemKeyDown = (event: React.KeyboardEvent) => {
    if (!this.isEventFromOutsideItem(event)) {
      return;
    }
    const itemValue = this.getItemIdFromEvent(event);
    if (itemValue != null) {
      this.store.rowNavigation.handlePopupKeyDown(event, itemValue);
    }
  };

  public readonly itemEventHandlers = {
    onKeyDown: this.handleItemKeyDown,
    onMouseDown: this.handleItemMouseDown,
    onPointerDown: this.handleItemPointerDown,
    onClick: this.handleItemClick,
    onFocus: this.handleItemFocus,
  };
}
