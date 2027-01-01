'use client';
import * as React from 'react';
import { ownerDocument } from '@base-ui/utils/owner';
import { platform } from '@base-ui/utils/platform';
import { activeElement, contains, getTarget } from '@base-ui/utils/shadowDom';
import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { FilterDropdownList } from '../../filter-dropdown/list/FilterDropdownList';
import {
  useFilterDropdownItemContext,
  useFilterDropdownRootContext,
  useFilterDropdownValueContext,
} from '../../filter-dropdown/root/FilterDropdownRootContext';
import { refocusOwner } from '../../filter-dropdown/utils/refocusOwner';
import { useCompositeListContext } from '../../internals/composite/list/CompositeListContext';
import { useLabelableContext } from '../../internals/labelable-provider/LabelableContext';
import { resolveAriaLabelledBy } from '../../utils/resolveAriaLabelledBy';
import { resolvePopupLabel } from '../../internals/resolvePopupLabel';
import { isEventFromNestedPopup } from '../../utils/popups/element';
import { styleDisableScrollbar } from '../../utils/styles';
import { dispatchClickWithModifiers } from '../../utils/dispatchClickWithModifiers';
import type { HTMLProps } from '../../internals/types';
import { useSelectRootContext } from '../root/SelectRootContext';
import type { SelectListProps } from '../list/SelectList';
import { useSelectFilterKeyDown } from './useSelectFilterKeyDown';
import { getNavigationKey } from '../../utils/popups/event';

/**
 * The option list of a filterable select: a listbox inside the popup dialog that holds the
 * input. Keys that land on an option are handed back to the input. A screen reader can focus the
 * list itself, which then navigates in place.
 */
export const SelectFilterList = React.forwardRef(function SelectFilterList(
  componentProps: SelectListProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const store = useSelectRootContext();
  const { labelId: fieldLabelId } = useLabelableContext();
  const { onItemsChange, focusOwnerRef } = useFilterDropdownRootContext();
  const { listRef } = useFilterDropdownItemContext();
  const { subscribeMapChange } = useCompositeListContext();

  const id = store.useField('id');
  const labelId = store.useField('labelId');
  const multiple = store.useState('multiple');
  const readOnly = store.useField('readOnly');
  const hasScrollArrows = store.useField('hasScrollArrows');
  const openMethod = store.useField('openMethod');
  const setListElement = store.useStateSetter('listElement');
  const highlightedItemId = store.useState('highlightedItemId');

  const [listFocused, setListFocused] = React.useState(false);

  const value = useFilterDropdownValueContext();
  const handleInputKeyDown = useSelectFilterKeyDown(value !== '');

  const handleKeyDown = useStableCallback((event: React.KeyboardEvent<HTMLElement>) => {
    const owner = focusOwnerRef.current;
    if (
      owner == null ||
      activeElement(ownerDocument(owner)) === owner ||
      !contains(event.currentTarget, getTarget(event.nativeEvent) as Element) ||
      isEventFromNestedPopup(event) ||
      // An option that already acted on the key keeps it.
      event.defaultPrevented
    ) {
      return;
    }

    // Safari VoiceOver focuses the list as its cursor moves onto it, and only reads the options
    // through the focused list's `aria-activedescendant`. Navigate in place there, like a
    // standalone listbox, until the highlight steps back out to the input.
    if (getTarget(event.nativeEvent) === event.currentTarget) {
      const key = getNavigationKey(event);
      // On Apple platforms, Control on its own starts the Ctrl+N and Ctrl+P chords, which
      // navigate in place too. Other Ctrl chords go to the input like any other key.
      if (key === 'Control' && platform.os.apple) {
        return;
      }
      if (key !== event.key || !event.ctrlKey) {
        if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End') {
          event.stopPropagation();
          store.state.inputProps.onKeyDown?.(event as React.KeyboardEvent<any>);
          if (store.state.activeIndex === null) {
            refocusOwner(owner);
          }
          return;
        }
        const activeItem = store.state.highlightedItem;
        if ((key === 'Enter' || key === ' ') && activeItem) {
          event.preventDefault();
          dispatchClickWithModifiers(activeItem, event);
          return;
        }
      }
    }

    // Real focus can land inside the list while the input still owns the keyboard: a scrollbar
    // press focuses the list itself, and a screen reader following `aria-activedescendant`
    // focuses the highlighted option. Hand focus back and route the key as the input would; a
    // typing key's default action follows the moved focus into the input.
    refocusOwner(owner);
    handleInputKeyDown(event);
  });

  // `null` distinguishes the initial registration from a list emptied by filtering.
  const previousItemsRef = React.useRef<readonly (HTMLElement | null)[] | null>(null);

  const handleItemMapChange = useStableCallback(() => {
    const items = [...listRef.current];
    const previousItems = previousItemsRef.current;
    const changed =
      previousItems === null ||
      previousItems.length !== items.length ||
      items.some((item, index) => item !== previousItems[index]);
    if (!changed) {
      return;
    }
    previousItemsRef.current = items;

    if (previousItems !== null) {
      // A positional highlight must not silently move to another option when live items are
      // inserted, removed, or reordered.
      onItemsChange(previousItems);
      // The list's scroll range changed with its content.
      const listElement = store.state.listElement;
      if (listElement) {
        store.syncScrollArrows(listElement);
      }
    }
  });

  useIsoLayoutEffect(() => {
    return subscribeMapChange(handleItemMapChange);
  }, [subscribeMapChange, handleItemMapChange]);

  const ariaLabelledBy = resolvePopupLabel(
    componentProps,
    null,
    resolveAriaLabelledBy(fieldLabelId, labelId) ?? null,
  );

  const internalProps: HTMLProps = {
    role: 'listbox',
    'aria-multiselectable': multiple || undefined,
    'aria-readonly': readOnly || undefined,
    'aria-labelledby': ariaLabelledBy,
    'aria-activedescendant': listFocused ? highlightedItemId : undefined,
    onKeyDown: handleKeyDown,
    onFocus(event: React.FocusEvent<HTMLDivElement>) {
      if (getTarget(event.nativeEvent) === event.currentTarget) {
        setListFocused(true);
      }
    },
    onBlur(event: React.FocusEvent<HTMLDivElement>) {
      if (getTarget(event.nativeEvent) === event.currentTarget) {
        setListFocused(false);
      }
    },
    onScroll(event: React.UIEvent<HTMLDivElement>) {
      store.context.scrollHandlerRef.current?.(event.currentTarget);
    },
    className:
      hasScrollArrows && openMethod !== 'touch' ? styleDisableScrollbar.className : undefined,
  };

  const ref = useMergedRefs(forwardedRef, setListElement);

  return (
    <FilterDropdownList
      // The list's id is resolved with the rendered element's, which the input's
      // `aria-controls` follows.
      id={id === undefined ? undefined : `${id}-list`}
      {...componentProps}
      internalProps={internalProps}
      ref={ref}
    />
  );
});
