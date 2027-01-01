'use client';
import * as React from 'react';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { warn } from '@base-ui/utils/warn';
import { inertValue } from '@base-ui/utils/inertValue';
import { activeElement } from '@base-ui/utils/shadowDom';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useSelectRootContext } from '../root/SelectRootContext';
import { CompositeList } from '../../internals/composite/list/CompositeList';
import type { BaseUIComponentProps } from '../../internals/types';
import { useAnchorPositioning } from '../../internals/useAnchorPositioning';
import type {
  Align,
  Side,
  UseAnchorPositioningSharedParameters,
} from '../../internals/useAnchorPositioning';
import { SelectPositionerContext } from './SelectPositionerContext';
import { AnchoredBackdrop } from '../../utils/popups/AnchoredBackdrop';
import { AVAILABLE_SIZE_SEEDS, DROPDOWN_COLLISION_AVOIDANCE } from '../../internals/constants';
import { clearStyles } from '../popup/utils';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import {
  compareItemEquality,
  findItemIndex,
  findSelectionIndex,
} from '../../internals/itemEquality';
import { isElementVisible } from '../../internals/composite/listIndex';
import type { CompositeMetadata } from '../../internals/composite/list/CompositeList';
import type { SelectItemMetadata } from '../store';
import { getItemValue } from '../../internals/resolveValueLabel';
import { getSelectCollection, getSelectItemLabel } from '../utils/getSelectCollection';
import { usePositioner } from '../../utils/popups/positioning/usePositioner';
import { useAnchoredPopupScrollLock } from '../../utils/popups/useAnchoredPopupScrollLock';

const ALIGNED_STYLES: React.CSSProperties = { position: 'fixed', ...AVAILABLE_SIZE_SEEDS };

/**
 * Positions the select popup.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Select](https://base-ui.com/react/components/select)
 */
export const SelectPositioner = React.forwardRef(function SelectPositioner(
  componentProps: SelectPositioner.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    anchor,
    // `useAnchorPositioning` applies the same defaults to the undefined values; the names
    // remain destructured to exclude the props from `elementProps`.
    positionMethod,
    side,
    align,
    sideOffset,
    alignOffset,
    collisionBoundary,
    collisionPadding,
    arrowPadding,
    sticky,
    disableAnchorTracking,
    alignItemWithTrigger: alignItemWithTriggerProp,
    collisionAvoidance = DROPDOWN_COLLISION_AVOIDANCE,
    ...elementProps
  } = componentProps;

  const store = useSelectRootContext();

  // A filterable popup holds an input above the list, so it never overlaps the trigger.
  const { filterable } = store.context;
  const alignItemWithTrigger = !filterable && (alignItemWithTriggerProp ?? true);

  const open = store.useState('open');
  const mounted = store.useState('mounted');
  const modal = store.useField('modal');
  const openMethod = store.useField('openMethod');
  const instantType = store.useField('instantType');
  const positionerElement = store.useState('positionerElement');
  const triggerElement = store.useField('triggerElement');
  const transitionStatus = store.useState('transitionStatus');

  const items = store.useField('items');
  const itemToStringLabel = store.useField('itemToStringLabel');
  const collection = React.useMemo(() => getSelectCollection(items), [items]);

  // A `<Virtualizer>` registers in a layout effect, so this is `true` from the render that follows,
  // before the browser paints. Effects and handlers read the registry, which is already up to date.
  const { virtualizationRegistry } = store.context;
  const [virtualized, setVirtualized] = React.useState(false);

  useIsoLayoutEffect(() => {
    const syncVirtualized = () => setVirtualized(virtualizationRegistry.virtualizer !== null);
    virtualizationRegistry.onVirtualizerChange = syncVirtualized;
    syncVirtualized();
    return () => {
      virtualizationRegistry.onVirtualizerChange = undefined;
    };
  }, [virtualizationRegistry]);

  const [controlledAlignItemWithTrigger, setControlledAlignItemWithTrigger] =
    React.useState(alignItemWithTrigger);
  const alignItemWithTriggerActive =
    mounted &&
    controlledAlignItemWithTrigger &&
    openMethod !== 'touch' &&
    // The virtualizer is what scrolls then, and it renders only some of the items to align with.
    !virtualized;

  if (!mounted && controlledAlignItemWithTrigger !== alignItemWithTrigger) {
    setControlledAlignItemWithTrigger(alignItemWithTrigger);
  }

  React.useImperativeHandle(
    store.context.alignItemWithTriggerActiveRef,
    () => alignItemWithTriggerActive,
  );

  useAnchoredPopupScrollLock(
    (alignItemWithTriggerActive || modal) && open,
    openMethod === 'touch',
    positionerElement,
    triggerElement,
  );

  const positioning = useAnchorPositioning({
    anchor,
    interactionStore: store,
    positionMethod,
    mounted,
    side,
    sideOffset,
    align,
    alignOffset,
    arrowPadding,
    collisionBoundary,
    collisionPadding,
    sticky,
    disableAnchorTracking: disableAnchorTracking ?? alignItemWithTriggerActive,
    collisionAvoidance,
  });

  const renderedSide = alignItemWithTriggerActive ? 'none' : positioning.side;
  const positionerStyles = alignItemWithTriggerActive
    ? ALIGNED_STYLES
    : positioning.positionerStyles;

  const state: SelectPositionerState = {
    open,
    side: renderedSide,
    align: positioning.align,
    anchorHidden: positioning.anchorHidden,
    instant: instantType,
  };

  useIsoLayoutEffect(() => {
    store.set('popupSide', positioning.side);
  }, [store, positioning.side]);

  const setPositionerElement = store.useStateSetter('positionerElement');

  const element = usePositioner(elementProps, state, {
    styles: positionerStyles,
    transitionStatus,
    refs: [forwardedRef, setPositionerElement],
    hidden: !mounted,
    inert: !open,
  });

  const { listRef, labelsRef, valuesRef, itemTextRefsRef } = store.context;
  const setItemValues = store.useStateSetter('itemValues');
  const itemElementsRef = React.useRef<Element[]>(EMPTY_ARRAY);

  /**
   * Publishes the values of the items, from which the store derives the selected index. Returns the
   * index to move the highlight to when the current value only now has an item, otherwise `null`.
   */
  function publishItemValues(
    itemValues: readonly any[],
    itemTextRefs: typeof itemTextRefsRef.current,
  ) {
    const previousValues = store.state.itemValues;
    const { value, multiple } = store.context.getSelection();
    const { isItemEqualToValue } = store.context;
    const isNewItem = (itemValue: unknown, index: number) =>
      index >= previousValues.length ||
      !compareItemEquality(itemValue, previousValues[index], isItemEqualToValue);
    const itemsChanged = previousValues.length !== itemValues.length || itemValues.some(isNewItem);
    // An item that newly holds the current value takes the selected index, as when the
    // selected option mounts after the value changed. Items that were already there keep it,
    // so a selection or a controlled change while open doesn't move list navigation.
    const selectsNewItem =
      itemsChanged &&
      itemValues.some(
        (itemValue, index) =>
          isNewItem(itemValue, index) &&
          findSelectionIndex([itemValue], value, isItemEqualToValue, multiple) !== null,
      );

    valuesRef.current = itemValues;
    itemTextRefsRef.current = itemTextRefs;
    store.update({
      // Equal items keep the published array, so the selection isn't compared with each of them
      // again. Interactions read the latest values from `valuesRef`.
      itemValues: itemsChanged ? itemValues : previousValues,
      selectionAnchor: selectsNewItem ? value : store.state.selectionAnchor,
    });

    // The store has already resolved the index in the new list.
    const { selectedIndex } = store.state;
    const newlyAvailableIndex =
      selectsNewItem &&
      selectedIndex !== null &&
      findItemIndex(previousValues, itemValues[selectedIndex], isItemEqualToValue) === -1
        ? selectedIndex
        : null;
    return { selectsNewItem, newlyAvailableIndex };
  }

  /** Resets the value when the items it selects are gone. */
  function pruneSelection(itemValues: readonly any[]) {
    const { value, multiple } = store.context.getSelection();
    const { isItemEqualToValue } = store.context;
    const eventDetails = createChangeEventDetails(REASONS.none);
    const hasItem = (itemValue: any) =>
      findItemIndex(itemValues, itemValue, isItemEqualToValue) !== -1;

    if (!multiple && value != null && !hasItem(value)) {
      const { initialValue } = store.context;
      const nextValue = initialValue != null && hasItem(initialValue) ? initialValue : null;
      store.context.setValue(nextValue, eventDetails);
    }

    if (multiple && Array.isArray(value)) {
      const nextValue = value.filter(hasItem);
      if (nextValue.length !== value.length) {
        store.context.setValue(nextValue, eventDetails);
      }
    }
  }

  const onMapChange = useStableCallback(
    (map: ReadonlyMap<Element, CompositeMetadata<SelectItemMetadata>>) => {
      const previousElements = itemElementsRef.current;
      const elements = [...map.keys()];
      itemElementsRef.current = elements;

      // The mounted items are only some of the items then, and change as the list scrolls.
      if (virtualizationRegistry.virtualizer) {
        return;
      }

      // The list also republishes when only an item's value changes, such as a value object
      // recreated on every render. Removal and layout depend on the item elements alone.
      const elementsChanged =
        previousElements.length !== elements.length ||
        elements.some((element, index) => element !== previousElements[index]);
      // Select items are indexed automatically, so the map holds them in list order.
      const publishedItems = [...map.values()];
      const itemValues = publishedItems.map((item) => item.value);
      const itemTextRefs = publishedItems.map((item) => item.textRef);

      const { activeIndex } = store.state;
      const focusedItem = activeIndex === null ? null : previousElements[activeIndex];
      const { selectsNewItem, newlyAvailableIndex } = publishItemValues(itemValues, itemTextRefs);
      // Keep focus on the same option when items move. Only a newly available selection
      // can take it.
      if (
        (elementsChanged || selectsNewItem) &&
        focusedItem &&
        focusedItem === activeElement(focusedItem)
      ) {
        if (
          newlyAvailableIndex !== null &&
          // Such as a placeholder option.
          isElementVisible(elements[newlyAvailableIndex])
        ) {
          store.set('activeIndex', newlyAvailableIndex);
          (elements[newlyAvailableIndex] as HTMLElement).focus({ preventScroll: true });
        } else {
          const index = elements.indexOf(focusedItem);
          if (index !== -1) {
            store.set('activeIndex', index);
          }
        }
      }
      store.context.syncHighlight();

      // Filtering unmounts options without removing them from the select: the value stays, and
      // `Select.Value` resolves its label from `items` rather than from a mounted option.
      if (filterable) {
        return;
      }

      // Removing the selected items resets the value. The first publish of a mount only
      // reports the items that are there.
      if (elementsChanged && previousElements.length !== 0) {
        pruneSelection(itemValues);
      }

      if (elementsChanged && open && alignItemWithTriggerActive) {
        store.update({
          scrollUpArrowVisible: false,
          scrollDownArrowVisible: false,
        });

        const stylesToClear: React.CSSProperties = { height: '' };
        clearStyles(positionerElement, stylesToClear);
        clearStyles(store.context.popupRef.current, stylesToClear);
      }
    },
  );

  /** The last `items` that weren't empty, while a virtualizer renders the list. */
  const virtualizedItemsRef = React.useRef<ReadonlyArray<unknown> | null>(null);

  const publishCollection = useStableCallback(() => {
    const itemValues = collection.items.map(getItemValue);
    const { newlyAvailableIndex } = publishItemValues(itemValues, EMPTY_ARRAY);

    // Keep focus on the same option when items move, as in a list that isn't virtualized.
    const focusedIndex = listRef.current.findIndex(
      (element) => element !== null && element === activeElement(element),
    );
    if (focusedIndex !== -1) {
      store.setActiveIndex(newlyAvailableIndex ?? focusedIndex, REASONS.none);
    }
    store.context.syncHighlight();

    // Empty items haven't loaded yet, such as when they're fetched again. The first items may not
    // include the selected one either, such as when it's on a page that hasn't loaded.
    if (itemValues.length === 0) {
      return;
    }
    const previousItems = virtualizedItemsRef.current;
    virtualizedItemsRef.current = collection.items;
    if (previousItems !== null && previousItems !== collection.items) {
      pruneSelection(itemValues);
    }
  });

  // Most items of a virtualized list aren't mounted to publish their value and label, so both come
  // from `items`.
  useIsoLayoutEffect(() => {
    if (virtualized) {
      publishCollection();
    } else {
      virtualizedItemsRef.current = null;
    }
  }, [collection, publishCollection, virtualized]);

  useIsoLayoutEffect(() => {
    if (!virtualized) {
      return undefined;
    }

    const labels = collection.items.map((item) => getSelectItemLabel(item, itemToStringLabel));
    if (process.env.NODE_ENV !== 'production' && !itemToStringLabel) {
      const unlabeledIndex = labels.findIndex(
        (label, index) => label === '' && typeof collection.items[index] === 'object',
      );
      if (unlabeledIndex !== -1 && collection.items[unlabeledIndex] !== null) {
        warn(
          `The item at index ${unlabeledIndex} has no label, so typeahead cannot match it. ` +
            'Give items a `label` property, or pass `itemToStringLabel` to <Select.Root>.',
        );
      }
    }
    labelsRef.current = labels;
    return () => {
      labelsRef.current = [];
    };
  }, [collection, itemToStringLabel, labelsRef, virtualized]);

  // The list doesn't publish when it unmounts with this positioner, so the items it published
  // are cleared here.
  useIsoLayoutEffect(
    () => () => {
      valuesRef.current = EMPTY_ARRAY;
      itemTextRefsRef.current = EMPTY_ARRAY;
      itemElementsRef.current = EMPTY_ARRAY;
      setItemValues(EMPTY_ARRAY);
    },
    [valuesRef, itemTextRefsRef, setItemValues],
  );

  const contextValue: SelectPositionerContext = React.useMemo(
    () => ({
      ...positioning,
      side: renderedSide,
      alignItemWithTriggerActive,
      alignItemWithTriggerExplicit: alignItemWithTriggerProp === true,
      setControlledAlignItemWithTrigger,
      collection,
      virtualized,
    }),
    [
      positioning,
      renderedSide,
      alignItemWithTriggerActive,
      alignItemWithTriggerProp,
      setControlledAlignItemWithTrigger,
      collection,
      virtualized,
    ],
  );

  return (
    <CompositeList
      elementsRef={store.context.listRef}
      // The mounted items of a virtualized list are only some of the items.
      itemCount={virtualized ? collection.items.length : undefined}
      labelsRef={virtualized ? undefined : store.context.labelsRef}
      onMapChange={onMapChange}
    >
      <SelectPositionerContext.Provider value={contextValue}>
        {mounted && modal && <AnchoredBackdrop inert={inertValue(!open)} cutout={triggerElement} />}
        {element}
      </SelectPositionerContext.Provider>
    </CompositeList>
  );
});

export interface SelectPositionerState {
  /**
   * Whether the component is open.
   */
  open: boolean;
  /**
   * The side of the anchor the component is placed on.
   */
  side: Side | 'none';
  /**
   * The alignment of the component relative to the anchor.
   */
  align: Align;
  /**
   * Whether the anchor element is hidden.
   */
  anchorHidden: boolean;
  /**
   * Whether CSS transitions should be disabled.
   */
  instant: 'click' | 'dismiss' | undefined;
}

export interface SelectPositionerProps
  extends UseAnchorPositioningSharedParameters, BaseUIComponentProps<'div', SelectPositionerState> {
  /**
   * Whether the positioner overlaps the trigger to align the selected item's text
   * with the trigger's value text. This applies to mouse and keyboard interactions.
   * Alignment is disabled for touch input, filterable and virtualized
   * selects, and when space is limited.
   * @default true
   */
  alignItemWithTrigger?: boolean | undefined;
}

export namespace SelectPositioner {
  export type State = SelectPositionerState;
  export type Props = SelectPositionerProps;
}
