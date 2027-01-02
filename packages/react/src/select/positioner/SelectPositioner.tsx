'use client';
import * as React from 'react';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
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
import { DROPDOWN_COLLISION_AVOIDANCE } from '../../internals/constants';
import { clearStyles } from '../popup/utils';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import {
  compareItemEquality,
  defaultItemEquality,
  findItemIndex,
  findSelectionIndex,
} from '../../internals/itemEquality';
import { isElementVisible } from '../../internals/composite/listIndex';
import type { CompositeMetadata } from '../../internals/composite/list/CompositeList';
import type { SelectItemMetadata } from '../store';
import { usePositioner } from '../../utils/popups/positioning/usePositioner';
import { useAnchoredPopupScrollLock } from '../../utils/popups/useAnchoredPopupScrollLock';

const FIXED: React.CSSProperties = { position: 'fixed' };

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
    alignItemWithTrigger: alignItemWithTriggerProp = true,
    collisionAvoidance = DROPDOWN_COLLISION_AVOIDANCE,
    ...elementProps
  } = componentProps;

  const store = useSelectRootContext();

  // A filterable popup holds an input above the list, so it never overlaps the trigger.
  const { filterable } = store.context;
  const alignItemWithTrigger = !filterable && alignItemWithTriggerProp;

  const open = store.useState('open');
  const mounted = store.useState('mounted');
  const modal = store.useField('modal');
  const openMethod = store.useField('openMethod');
  const instantType = store.useField('instantType');
  const positionerElement = store.useState('positionerElement');
  const triggerElement = store.useField('triggerElement');
  const transitionStatus = store.useState('transitionStatus');

  const [controlledAlignItemWithTrigger, setControlledAlignItemWithTrigger] =
    React.useState(alignItemWithTrigger);
  const alignItemWithTriggerActive =
    mounted && controlledAlignItemWithTrigger && openMethod !== 'touch';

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
  const positionerStyles = alignItemWithTriggerActive ? FIXED : positioning.positionerStyles;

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

  const { valuesRef, itemTextRefsRef } = store.context;
  const setItemValues = store.useStateSetter('itemValues');
  const itemElementsRef = React.useRef<Element[]>(EMPTY_ARRAY);

  const onMapChange = useStableCallback(
    (map: ReadonlyMap<Element, CompositeMetadata<SelectItemMetadata>>) => {
      const previousValues = store.state.itemValues;
      const previousElements = itemElementsRef.current;
      const elements = [...map.keys()];
      itemElementsRef.current = elements;
      // The list also republishes when only an item's value changes, such as a value object
      // recreated on every render. Removal and layout depend on the item elements alone.
      const elementsChanged =
        previousElements.length !== elements.length ||
        elements.some((element, index) => element !== previousElements[index]);
      // Select items are indexed automatically, so the map holds them in list order.
      const publishedItems = [...map.values()];
      const itemValues = publishedItems.map((item) => item.value);
      const itemTextRefs = publishedItems.map((item) => item.textRef);

      const { value, multiple } = store.context.getSelection();
      const { isItemEqualToValue } = store.context;
      const isNewItem = (itemValue: unknown, index: number) =>
        index >= previousValues.length ||
        !compareItemEquality(itemValue, previousValues[index], isItemEqualToValue);
      const itemsChanged =
        previousValues.length !== itemValues.length || itemValues.some(isNewItem);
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

      const { activeIndex } = store.state;
      const focusedItem = activeIndex === null ? null : previousElements[activeIndex];
      valuesRef.current = itemValues;
      itemTextRefsRef.current = itemTextRefs;
      store.update({
        // Equal items keep the published array, so the selection isn't compared with each of them
        // again. Interactions read the latest values from `valuesRef`.
        itemValues: itemsChanged ? itemValues : previousValues,
        selectionAnchor: selectsNewItem ? value : store.state.selectionAnchor,
      });
      // Keep focus on the same option when items move. Only a newly available selection
      // can take it. The store has already resolved its index in the new list.
      if (
        (elementsChanged || selectsNewItem) &&
        focusedItem &&
        focusedItem === activeElement(focusedItem)
      ) {
        const { selectedIndex } = store.state;
        if (
          selectsNewItem &&
          selectedIndex !== null &&
          findItemIndex(previousValues, itemValues[selectedIndex], isItemEqualToValue) === -1 &&
          // Such as a placeholder option.
          isElementVisible(elements[selectedIndex])
        ) {
          store.set('activeIndex', selectedIndex);
          (elements[selectedIndex] as HTMLElement).focus({ preventScroll: true });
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
      if ((elementsChanged || itemsChanged) && previousElements.length !== 0) {
        const eventDetails = createChangeEventDetails(REASONS.none);
        const hasItem = (itemValue: any) =>
          findItemIndex(itemValues, itemValue, isItemEqualToValue) !== -1;
        // In a list keyed by index, an item can be replaced while its element stays. Then only a
        // value that was in the list counts as removed. An object compared by identity doesn't,
        // as it may be the same option recreated. The context wraps the comparer, so its identity
        // is read from the state.
        const comparesIdentity = store.state.isItemEqualToValue === defaultItemEquality;
        const isRemoved = (itemValue: any) =>
          !hasItem(itemValue) &&
          (elementsChanged ||
            (!(comparesIdentity && Object(itemValue) === itemValue) &&
              findItemIndex(previousValues, itemValue, isItemEqualToValue) !== -1));

        if (!multiple && value != null && isRemoved(value)) {
          const { initialValue } = store.context;
          const nextValue = initialValue != null && hasItem(initialValue) ? initialValue : null;
          store.context.setValue(nextValue, eventDetails);
        }

        if (multiple && Array.isArray(value)) {
          const nextValue = value.filter((itemValue) => !isRemoved(itemValue));
          if (nextValue.length !== value.length) {
            store.context.setValue(nextValue, eventDetails);
          }
        }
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
      setControlledAlignItemWithTrigger,
    }),
    [positioning, renderedSide, alignItemWithTriggerActive, setControlledAlignItemWithTrigger],
  );

  return (
    <CompositeList
      elementsRef={store.context.listRef}
      labelsRef={store.context.labelsRef}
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
   * Alignment is disabled for touch input, filterable selects, and when space is limited.
   * @default true
   */
  alignItemWithTrigger?: boolean | undefined;
}

export namespace SelectPositioner {
  export type State = SelectPositionerState;
  export type Props = SelectPositionerProps;
}
