'use client';
import * as React from 'react';
import { useContextCallback, useSyncedValues } from '@base-ui/utils/store';
import { visuallyHiddenInput, visuallyHiddenInputPinned } from '@base-ui/utils/visuallyHidden';
import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { useOnFirstRender } from '@base-ui/utils/useOnFirstRender';
import { activeElement } from '@base-ui/utils/shadowDom';
import { useControlled } from '@base-ui/utils/useControlled';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { EMPTY_ARRAY, EMPTY_OBJECT } from '@base-ui/utils/empty';
import { useClick } from '../../utils/popups/interactions/useClick';
import { useDismiss } from '../../utils/popups/interactions/useDismiss';
import { useListNavigation } from '../../utils/popups/interactions/useListNavigation';
import { usePopupTypeahead } from '../../utils/popups/interactions/usePopupTypeahead';
import { SelectDisabledContext, SelectRootContext } from './SelectRootContext';
import { useFieldRootContext } from '../../internals/field-root-context/FieldRootContext';
import { useRegisterFieldControl } from '../../internals/field-register-control/useRegisterFieldControl';
import { useLabelableId } from '../../internals/labelable-provider/useLabelableId';
import { SelectStore, selectors } from '../store';
import {
  createChangeEventDetails,
  createGenericEventDetails,
} from '../../internals/createBaseUIEventDetails';
import type {
  BaseUIChangeEventDetails,
  BaseUIHighlightEventDetails,
} from '../../internals/createBaseUIEventDetails';
import { getHighlightReason } from '../../utils/getHighlightReason';
import { REASONS } from '../../internals/reasons';
import { FOCUSABLE_POPUP_PROPS } from '../../utils/popups/popupStoreUtils';
import { useFormContext } from '../../internals/form-context/FormContext';
import { useDisabledIndex } from '../../internals/list/useDisabledIndex';
import { shouldScrollItemIntoView } from '../../internals/list/scrollActivation';
import {
  createVirtualizerRegistry,
  VirtualizerHostProvider,
  VirtualizerOwnerContext,
} from '../../virtualizer/host';
import type { VirtualizerOwner } from '../../virtualizer/host';
import { stringifyAsLabel, stringifyAsValue } from '../../internals/resolveValueLabel';
import type { Group } from '../../internals/resolveValueLabel';
import {
  compareItemEquality,
  defaultItemEquality,
  isSelectedValueDirty,
} from '../../internals/itemEquality';
import { useValueChanged } from '../../internals/useValueChanged';
import { useOpenMethodTriggerProps } from '../../utils/popups/interactions/useOpenInteractionType';
import { mergeProps } from '../../merge-props';
import { NOOP } from '../../internals/noop';
import { getHiddenInputType } from '../../internals/getHiddenInputType';
import { useSingleAnchorPopupRoot } from '../../utils/popups/popupRoot';
import { createInitialPopupStoreState, createPopupStoreContext } from '../../utils/popups/store';
import { handleHiddenInputInvalid } from '../../internals/handleHiddenInputInvalid';
import { SelectFilterProviderContext } from '../filter-provider/SelectFilterProviderContext';

const VIRTUALIZER_OWNER: VirtualizerOwner = {
  componentName: 'Select',
  listPartName: 'Select.List',
};

/** Set by the filter root, which keeps real focus on its input inside the popup. */
interface SelectRootInternalProps<
  Value,
  Multiple extends boolean | undefined,
> extends SelectRoot.Props<Value, Multiple> {
  /**
   * Whether the select is wrapped in `Select.FilterProvider`. Real focus stays on `Select.Input`
   * while the list is navigated with `aria-activedescendant`.
   */
  filterable?: boolean | undefined;
  allowEscape?: boolean | undefined;
  resetOnPointerLeave?: boolean | undefined;
}

export function SelectRootInternal<Value, Multiple extends boolean | undefined = false>(
  props: SelectRootInternalProps<Value, Multiple>,
): React.JSX.Element {
  const {
    id,
    value: valueProp,
    defaultValue = null,
    onValueChange,
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    name: nameProp,
    form,
    autoComplete,
    disabled: disabledProp = false,
    readOnly = false,
    required = false,
    modal = true,
    actionsRef,
    inputRef,
    onOpenChangeComplete,
    items,
    multiple = false,
    itemToStringLabel,
    itemToStringValue,
    isItemDisabled,
    isItemEqualToValue = defaultItemEquality,
    highlightItemOnHover = true,
    onItemHighlighted,
    children,
    filterable = false,
    allowEscape,
    resetOnPointerLeave,
  } = props;

  const { clearErrors } = useFormContext();
  const {
    setDirty,
    setTouched,
    setFocused,
    validityData,
    setFilled,
    name: fieldName,
    disabled: fieldDisabled,
    validation,
    validationMode,
    setValidityData,
  } = useFieldRootContext();

  const generatedId = useLabelableId({ id });

  const disabled = fieldDisabled || disabledProp;
  const name = fieldName ?? nameProp;

  const [value, setValueUnwrapped] = useControlled({
    controlled: valueProp,
    default: multiple ? (defaultValue ?? EMPTY_ARRAY) : defaultValue,
    name: 'Select',
    state: 'value',
  });

  // Calls `onOpenChange` for every open change that isn't ignored, then applies the select's own
  // handling of an accepted change before the store commits it.
  const handleOpenChange = useStableCallback(
    (nextOpen: boolean, eventDetails: SelectRoot.OpenChangeEventDetails) => {
      onOpenChange?.(nextOpen, eventDetails);

      if (eventDetails.isCanceled) {
        return;
      }

      if (
        !nextOpen &&
        (eventDetails.reason === REASONS.focusOut || eventDetails.reason === REASONS.outsidePress)
      ) {
        setTouched(true);
        setFocused(false);

        if (validationMode === 'onBlur') {
          validation.commit(value);
        }
      }
    },
  );

  const rootState = {
    id: generatedId,
    modal,
    selectionMode: multiple ? ('multiple' as const) : ('single' as const),
    disabled,
    readOnly,
    required,
    highlightItemOnHover,
    selectedValue: value,
    items,
    itemToStringLabel,
    itemToStringValue,
    isItemEqualToValue,
  };

  const { store, open } = useSingleAnchorPopupRoot(
    {
      open: openProp,
      defaultOpen,
      onOpenChange: handleOpenChange,
      onOpenChangeComplete,
      actionsRef,
    },
    (initialState, defaultPopupId) =>
      new SelectStore(
        {
          ...createInitialPopupStoreState(defaultPopupId),
          ...initialState,
          ...rootState,
          labelId: undefined,
          forceMounted: false,
          openMethod: null,
          instantType: undefined,
          activeIndex: null,
          selectedIndex: null,
          highlightType: 'none',
          itemRoot: {
            props: EMPTY_OBJECT,
            multiple,
            disabled,
            readOnly,
            isItemEqualToValue,
            isItemDisabled,
          },
          triggerElement: null,
          listElement: null,
          popupSide: null,
          scrollUpArrowVisible: false,
          scrollDownArrowVisible: false,
          hasScrollArrows: false,
          keyboardOpen: false,
          navigateFromSelected: false,
          inputProps: EMPTY_OBJECT,
          highlightedItem: undefined,
          itemValues: EMPTY_ARRAY,
          selectionAnchor: value,
        },
        {
          ...createPopupStoreContext(),
          isItemEqualToValue,
          getSelection: () => ({ value, multiple }),
          setValue: NOOP,
          onItemToggle: NOOP,
          syncHighlight: NOOP,
          virtualizationRegistry: createVirtualizerRegistry(),
          scrollArrowCount: 0,
          scrollHandlerRef: { current: null },
          listRef: { current: [] },
          labelsRef: { current: [] },
          valueRef: { current: null },
          valuesRef: { current: EMPTY_ARRAY },
          itemTextRefsRef: { current: EMPTY_ARRAY },
          selectionRef: {
            current: { allowSelectedMouseUp: false, allowUnselectedMouseUp: false, dragY: 0 },
          },
          alignItemWithTriggerActiveRef: { current: false },
          initialValue: value,
          filterable,
          virtualPress: false,
        },
        selectors,
      ),
  );

  const { listRef, labelsRef, valuesRef, virtualizationRegistry } = store.context;

  const interactionTypeProps = useOpenMethodTriggerProps(open, (interactionType) => {
    store.set('openMethod', interactionType);
  });

  const activeIndex = store.useField('activeIndex');
  const selectedIndex = store.useField('selectedIndex');
  const keyboardOpen = store.useField('keyboardOpen');
  const navigateFromSelected = store.useField('navigateFromSelected');
  const triggerElement = store.useField('triggerElement');

  const fieldStringValue = React.useMemo(() => {
    if (multiple && Array.isArray(value)) {
      return value.map((currentValue) => stringifyAsValue(currentValue, itemToStringValue));
    }
    return stringifyAsValue(value, itemToStringValue);
  }, [multiple, value, itemToStringValue]);

  // In multiple mode the shared input is nameless; per-value entries are submitted via
  // `hiddenInputs`, so its value is irrelevant.
  const serializedValue = multiple ? '' : (fieldStringValue as string);

  const controlRef = useValueAsRef(triggerElement);
  const getStringifiedValueForForm = useStableCallback(() => fieldStringValue);

  useRegisterFieldControl(controlRef, value, getStringifiedValueForForm, !disabled, nameProp);

  // Mirror the `hasSelectedValue` store selector so the Field's filled state agrees with the
  // trigger/value placeholder semantics (a value serializing to `''` counts as empty).
  const hasSelectedValue = multiple
    ? Array.isArray(value) && value.length > 0
    : value != null && serializedValue !== '';

  useIsoLayoutEffect(() => {
    setFilled(hasSelectedValue);
  }, [hasSelectedValue, setFilled]);

  useValueChanged(value, () => {
    clearErrors(name);
    setDirty(isSelectedValueDirty(value, validityData.initialValue, isItemEqualToValue));

    validation.change(value);
  });

  const setValue = useStableCallback(
    (
      nextValue: any,
      eventDetails: SelectRoot.ChangeEventDetails,
      toggledItem?: { value: unknown },
    ) => {
      onValueChange?.(nextValue, eventDetails);

      if (eventDetails.isCanceled) {
        return;
      }

      setValueUnwrapped(nextValue);
      if (toggledItem) {
        store.context.onItemToggle(toggledItem.value, eventDetails);
      }
    },
  );

  // `readOnly` locks the value, not the interaction: the popup can be opened and browsed so the
  // user can see the available options and which one is selected. Committing a value is blocked
  // separately in `SelectItem` and in the hidden input's autofill handler.
  const click = useClick(store, {
    enabled: !disabled,
    event: 'mousedown',
  });

  const dismiss = useDismiss(store);

  // The navigation event behind the next highlight change, reported as its reason.
  const highlightEventRef = React.useRef<Event | undefined>(undefined);
  const reportedHighlightRef = React.useRef<{ index: number | null; value: any }>({
    index: null,
    value: undefined,
  });

  // Runs when `activeIndex` commits and when the items settle: filtering can move another item
  // into the highlighted index, so the value is compared too.
  function syncHighlight() {
    const index = store.state.activeIndex;
    const item = index === null ? undefined : listRef.current[index];
    // An item removed in this commit stays registered until the list flushes, and syncs again then.
    if (item?.isConnected === false) {
      return;
    }
    // A filterable select points its input's `aria-activedescendant` at the element.
    if (filterable) {
      store.set('highlightedItem', item ?? undefined);
    }
    const value = index === null ? undefined : valuesRef.current[index];
    const reported = reportedHighlightRef.current;
    // A hole is an index whose item hasn't registered its value yet; it syncs once it does.
    if (
      (index !== null && value === undefined) ||
      (index === reported.index && compareItemEquality(value, reported.value, isItemEqualToValue))
    ) {
      return;
    }
    const event = highlightEventRef.current;
    highlightEventRef.current = undefined;
    reportedHighlightRef.current = { index, value };
    onItemHighlighted?.(
      value,
      createGenericEventDetails(getHighlightReason(event), event, { index: index ?? -1 }),
    );
  }

  useIsoLayoutEffect(() => store.context.syncHighlight(), [activeIndex, store]);

  const { isIndexDisabled } = useDisabledIndex({
    isDisabled: isItemDisabled
      ? (index) => isItemDisabled(valuesRef.current[index], index)
      : undefined,
    hasItemCollection: items != null,
    listRef,
  });

  const navigatedValuesRef = React.useRef<readonly any[]>(EMPTY_ARRAY);

  const navigationSelectedIndex = filterable && !navigateFromSelected ? null : selectedIndex;

  const listNavigation = useListNavigation(store, {
    enabled: !disabled,
    listRef,
    activeIndex,
    selectedIndex: navigationSelectedIndex,
    // Without `isItemDisabled`, disabled items can be highlighted, except on open.
    disabledIndices: isItemDisabled ? isIndexDisabled : EMPTY_ARRAY,
    scrollItemIntoView: () => shouldScrollItemIntoView(virtualizationRegistry),
    virtual: filterable,
    // A filterable select keeps DOM focus on its input. Like an ordinary select, it opens on the
    // selected option; without one, keyboard opens highlight the first option, or the last with
    // ArrowUp. The input remains part of the arrow-key loop.
    focusItemOnOpen: filterable ? keyboardOpen || navigationSelectedIndex !== null : undefined,
    loopFocus: filterable,
    allowEscape,
    resetOnPointerLeave,
    onNavigate(nextActiveIndex, event) {
      // Retain the highlight while transitioning out.
      if (nextActiveIndex === null && !open) {
        // Items that changed before closing must not stop a reopen from moving to the selected one.
        navigatedValuesRef.current = store.state.itemValues;
        return;
      }

      const { activeIndex: currentIndex, itemValues } = store.state;

      if (!event && nextActiveIndex !== null) {
        const itemsChanged = itemValues !== navigatedValuesRef.current;
        navigatedValuesRef.current = itemValues;

        // The positioner keeps the highlight on the focused item when the items change, even if
        // that moves the selected index.
        const highlightedItem = currentIndex === null ? null : listRef.current[currentIndex];
        if (itemsChanged && highlightedItem && highlightedItem === activeElement(highlightedItem)) {
          return;
        }
      }

      if (nextActiveIndex !== currentIndex) {
        highlightEventRef.current = event?.nativeEvent;
      }
      store.setActiveIndex(nextActiveIndex, getHighlightReason(event));
    },
    focusItemOnHover: highlightItemOnHover,
  });

  const typeahead = usePopupTypeahead(store, {
    // Typeahead on an open popup only moves the highlight, so it remains available while
    // `readOnly`. The closed-trigger variant commits a value instead, so it doesn't. In an open
    // filterable select the input owns typing, so typeahead would race the filter query.
    enabled: !disabled && (open ? !filterable : !readOnly && !multiple),
    listRef: labelsRef,
    activeIndex,
    selectedIndex,
    // Skip disabled items while matching so typeahead advances to the next selectable item
    // (a click can never select a disabled item and native `<select>` skips them too). The disabled
    // state comes from `isItemDisabled` and the element's attributes, not its visibility, so the
    // hidden, force-mounted items used for closed-trigger typeahead aren't dropped by the
    // `elementsRef`/visibility filter that `disabledIndices` deliberately sidesteps.
    disabledIndices: isIndexDisabled,
    onMatch(index, event) {
      if (open) {
        if (index !== store.state.activeIndex) {
          highlightEventRef.current = event.nativeEvent;
        }
        store.setActiveIndex(index, REASONS.keyboard);
      } else {
        setValue(valuesRef.current[index], createChangeEventDetails(REASONS.none));
      }
    },
  });

  // `Select.Trigger` applies the id itself from the store, so it's deliberately not merged here.
  const mergedTriggerProps = React.useMemo(
    () =>
      mergeProps(
        typeahead.reference,
        listNavigation.reference,
        dismiss.reference,
        click.reference,
        interactionTypeProps,
      ),
    [
      click.reference,
      typeahead.reference,
      listNavigation.reference,
      dismiss.reference,
      interactionTypeProps,
    ],
  );

  const popupProps = React.useMemo(
    () =>
      mergeProps(
        FOCUSABLE_POPUP_PROPS,
        // Keys typed in a filterable select's input bubble to the popup, including while it
        // animates out, when typeahead is enabled for the closed trigger.
        filterable ? EMPTY_OBJECT : typeahead.floating,
        listNavigation.floating,
        dismiss.floating,
      ),
    [filterable, typeahead.floating, listNavigation.floating, dismiss.floating],
  );

  const itemProps = React.useMemo(
    () => mergeProps(typeahead.item, listNavigation.item),
    [typeahead.item, listNavigation.item],
  );

  const itemRoot = React.useMemo(
    () => ({
      props: itemProps,
      multiple,
      disabled,
      readOnly,
      isItemEqualToValue,
      isItemDisabled,
    }),
    [itemProps, multiple, disabled, readOnly, isItemEqualToValue, isItemDisabled],
  );

  useContextCallback(store.context, 'isItemEqualToValue', isItemEqualToValue);
  useContextCallback(store.context, 'getSelection', () => ({ value, multiple }));
  useContextCallback(store.context, 'setValue', setValue);
  useContextCallback(store.context, 'syncHighlight', syncHighlight);

  // The prop bags must be in the store before the parts render. `useSyncedValues` writes in a
  // layout effect, after all descendants have rendered.
  useOnFirstRender(() => {
    store.update({
      popupProps,
      activeTriggerProps: mergedTriggerProps,
      itemRoot,
    });
  });

  useSyncedValues(store, {
    ...rootState,
    // In a filterable select the input holds real focus, so it takes the navigation's reference
    // props too.
    inputProps: listNavigation.reference ?? EMPTY_OBJECT,
    popupProps,
    activeTriggerProps: mergedTriggerProps,
    itemRoot,
  });

  const ref = useMergedRefs(inputRef, validation.inputRef);

  const hiddenInputName = multiple ? undefined : name;

  const hiddenInputs = React.useMemo(() => {
    if (!multiple || !Array.isArray(fieldStringValue) || !name) {
      return null;
    }

    return fieldStringValue.map((v) => (
      <input key={v} type="hidden" form={form} name={name} value={v} disabled={disabled} />
    ));
  }, [multiple, fieldStringValue, form, name, disabled]);

  return (
    <SelectRootContext.Provider value={store}>
      <SelectDisabledContext.Provider value={disabled}>
        <VirtualizerOwnerContext.Provider value={VIRTUALIZER_OWNER}>
          {/* A select in a virtualized item of another list must not read that item's metadata. */}
          <VirtualizerHostProvider host={undefined} state={undefined}>
            {children}
          </VirtualizerHostProvider>
        </VirtualizerOwnerContext.Provider>
      </SelectDisabledContext.Provider>
      <input
        {...validation.getValidationProps(disabled, {
          onFocus() {
            // Move focus to the trigger element when the hidden input is focused.
            store.state.triggerElement?.focus({
              // Supported in Chrome from 144 (January 2026)
              focusVisible: true,
            });
          },
          // Handle browser autofill.
          onChange(event: React.ChangeEvent<HTMLInputElement>) {
            // Workaround for https://github.com/react/react/issues/9023
            if (event.nativeEvent.defaultPrevented || disabled || readOnly) {
              return;
            }

            const nextValue = event.currentTarget.value;
            const details = createChangeEventDetails(REASONS.none, event.nativeEvent);

            function handleChange() {
              if (multiple) {
                // Browser autofill only writes a single scalar value.
                return;
              }

              // Preserve the original serialized matching, then fall back to rendered text,
              // which browsers can autofill for primitive values like
              // `value="US">United States`.
              const nextValueLower = nextValue.toLowerCase();
              const itemValues = valuesRef.current;
              let matchingIndex = itemValues.findIndex(
                (candidate) =>
                  stringifyAsValue(candidate, itemToStringValue).toLowerCase() === nextValueLower ||
                  stringifyAsLabel(candidate, itemToStringLabel).toLowerCase() === nextValueLower,
              );

              if (matchingIndex === -1) {
                matchingIndex = itemValues.findIndex(
                  (_, index) => labelsRef.current[index]?.toLowerCase() === nextValueLower,
                );
              }

              const matchingValue = itemValues[matchingIndex];
              if (matchingValue != null) {
                // `setValue` may be canceled by `onValueChange`; rely on `useValueChanged` to
                // mark the field dirty and run validation only when the value actually changes.
                setValue(matchingValue, details);
              }
            }

            store.set('forceMounted', true);
            queueMicrotask(handleChange);
          },
        })}
        id={generatedId && hiddenInputName == null ? `${generatedId}-hidden-input` : undefined}
        form={form}
        name={hiddenInputName}
        type={getHiddenInputType(setValidityData !== NOOP, name, autoComplete, required, inputRef)}
        autoComplete={autoComplete}
        value={serializedValue}
        disabled={disabled}
        required={required && !(multiple && hasSelectedValue)}
        readOnly={readOnly}
        ref={ref}
        style={name ? visuallyHiddenInput : visuallyHiddenInputPinned}
        onInvalid={handleHiddenInputInvalid}
        tabIndex={-1}
        aria-hidden
        suppressHydrationWarning
      />
      {hiddenInputs}
    </SelectRootContext.Provider>
  );
}

/**
 * Groups all parts of the select.
 * Doesn't render its own HTML element.
 *
 * Documentation: [Base UI Select](https://base-ui.com/react/components/select)
 */
export function SelectRoot<Value, Multiple extends boolean | undefined = false>(
  props: SelectRoot.Props<Value, Multiple>,
): React.JSX.Element {
  const filter = React.useContext(SelectFilterProviderContext);
  if (filter === null) {
    return <SelectRootInternal {...props} />;
  }

  // Kept apart from the root's props, where the query's `value` would clash.
  return <filter.Root {...props} filterOptions={filter.options} />;
}

type SelectInputValue<Value, Multiple extends boolean | undefined> = Multiple extends true
  ? readonly Value[]
  : Value;

type SelectOutputValue<Value, Multiple extends boolean | undefined> = Multiple extends true
  ? Value[]
  : Value;

export interface SelectRootProps<Value, Multiple extends boolean | undefined = false> {
  children?: React.ReactNode;
  /**
   * A ref to access the hidden input element.
   */
  inputRef?: React.Ref<HTMLInputElement> | undefined;
  /**
   * Identifies the field when a form is submitted.
   */
  name?: string | undefined;
  /**
   * Identifies the form that owns the hidden input.
   * Useful when the select is rendered outside the form.
   */
  form?: string | undefined;
  /**
   * Provides a hint to the browser for autofill.
   * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/autocomplete
   */
  autoComplete?: string | undefined;
  /**
   * The id of the Select.
   */
  id?: string | undefined;
  /**
   * Whether the user must choose a value before submitting a form.
   * @default false
   */
  required?: boolean | undefined;
  /**
   * Whether the user should be unable to choose a different option from the select popup.
   * @default false
   */
  readOnly?: boolean | undefined;
  /**
   * Whether the component should ignore user interaction.
   * @default false
   */
  disabled?: boolean | undefined;
  /**
   * Whether multiple items can be selected.
   * @default false
   */
  multiple?: Multiple | undefined;
  /**
   * Whether moving the pointer over items should highlight them.
   * Disabling this prop allows CSS `:hover` to be differentiated from the `:focus` (`data-highlighted`) state.
   * @default true
   */
  highlightItemOnHover?: boolean | undefined;
  /**
   * Callback fired when an item is highlighted or unhighlighted.
   * Receives the highlighted item value (or `undefined` if no item is highlighted) and event details with a `reason` property describing why the highlight changed.
   * The `reason` can be:
   * - `'keyboard'`: the highlight changed due to keyboard navigation or typeahead.
   * - `'pointer'`: the highlight changed due to pointer hovering. The event may be a `MouseEvent`
   *   rather than a `PointerEvent`.
   * - `'none'`: the highlight changed for another reason, such as filtering, the item list
   *   changing, or the popup opening or closing.
   */
  onItemHighlighted?:
    | ((itemValue: Value | undefined, eventDetails: SelectRoot.HighlightEventDetails) => void)
    | undefined;
  /**
   * Whether the select popup is initially open.
   *
   * To render a controlled select popup, use the `open` prop instead.
   * @default false
   */
  defaultOpen?: boolean | undefined;
  /**
   * Event handler called when the select popup is opened or closed.
   */
  onOpenChange?:
    ((open: boolean, eventDetails: SelectRootOpenChangeEventDetails) => void) | undefined;
  /**
   * Event handler called after any animations complete when the select popup is opened or closed.
   */
  onOpenChangeComplete?: ((open: boolean) => void) | undefined;
  /**
   * Whether the select popup is currently open.
   */
  open?: boolean | undefined;
  /**
   * Determines if the select enters a modal state when open.
   * - `true`: user interaction is limited to the select: document page scroll is locked and pointer interactions on outside elements are disabled.
   * - `false`: user interaction with the rest of the document is allowed.
   *
   * On touch devices, a `true` modal blocks outside taps but leaves the page scrollable unless the popup spans nearly the full viewport width, matching native iOS behavior.
   * @default true
   */
  modal?: boolean | undefined;
  /**
   * A ref to imperative actions.
   * - `unmount`: Ends the closing phase of the select after an externally controlled closing animation finishes.
   * Call `preventUnmountOnClose()` in `onOpenChange` first, otherwise the select completes closing on its own.
   * Whether it leaves the DOM is decided by `keepMounted` on the portal.
   * - `close`: Closes the select imperatively when called.
   */
  actionsRef?: React.RefObject<SelectRootActions | null> | undefined;
  /**
   * Data structure of the items rendered in the select popup.
   * When specified, `<Select.Value>` renders the label of the selected item instead of the raw value.
   * To virtualize the list, pass an array of items or groups.
   * @example
   * ```tsx
   * const items = {
   *   sans: 'Sans-serif',
   *   serif: 'Serif',
   *   mono: 'Monospace',
   *   cursive: 'Cursive',
   * };
   * <Select.Root items={items} />
   * ```
   */
  items?:
    | Record<string, React.ReactNode>
    | ReadonlyArray<{ label: React.ReactNode; value: any }>
    | ReadonlyArray<Group<any>>
    | ReadonlyArray<unknown>
    | undefined;
  /**
   * When the item values are objects (`<Select.Item value={object}>`), this function converts the object value to a string representation for display in the trigger.
   * If the shape of the object is `{ value, label }`, the label will be used automatically without needing to specify this prop.
   * When the list is virtualized, pass a stable function: a new one derives the label of every item again.
   */
  itemToStringLabel?: ((itemValue: Value) => string) | undefined;
  /**
   * When the item values are objects (`<Select.Item value={object}>`), this function converts the object value to a string representation for form submission.
   * If the shape of the object is `{ value, label }`, the value will be used automatically without needing to specify this prop.
   */
  itemToStringValue?: ((itemValue: Value) => string) | undefined;
  /**
   * Determines whether an item is disabled from its value and its index in the list.
   *
   * Use this prop when the disabled state must be known before an item is rendered, such as when
   * virtualizing the list. The `disabled` prop only marks a rendered item; this callback is what
   * makes keyboard navigation and typeahead skip disabled items, and gives rendered items their
   * disabled state.
   */
  isItemDisabled?: ((itemValue: Value, index: number) => boolean) | undefined;
  /**
   * Custom comparison logic used to determine if a select item value matches the current selected value. Useful when item values are objects without matching referentially.
   * Defaults to `Object.is` comparison.
   */
  isItemEqualToValue?: ((itemValue: Value, value: Value) => boolean) | undefined;
  /**
   * The uncontrolled value of the select when it's initially rendered.
   *
   * To render a controlled select, use the `value` prop instead.
   */
  defaultValue?: SelectInputValue<Value, Multiple> | null | undefined;
  /**
   * The value of the select. Use when controlled.
   */
  value?: SelectInputValue<Value, Multiple> | null | undefined;
  /**
   * Event handler called when the value of the select changes.
   */
  onValueChange?:
    | ((
        value: SelectOutputValue<Value, Multiple> | (Multiple extends true ? never : null),
        eventDetails: SelectRootChangeEventDetails,
      ) => void)
    | undefined;
}

export interface SelectRootState {}

export interface SelectRootActions {
  unmount: () => void;
  close: () => void;
}

export type SelectRootChangeEventReason =
  | typeof REASONS.triggerPress
  | typeof REASONS.outsidePress
  | typeof REASONS.escapeKey
  | typeof REASONS.windowResize
  | typeof REASONS.itemPress
  | typeof REASONS.focusOut
  | typeof REASONS.listNavigation
  | typeof REASONS.cancelOpen
  | typeof REASONS.imperativeAction
  | typeof REASONS.none;

export type SelectRootOpenChangeEventDetails = SelectRootChangeEventDetails & {
  /** Prevents the popup from unmounting until the `unmount` action is called. */
  preventUnmountOnClose: () => void;
};

export type SelectRootChangeEventDetails = BaseUIChangeEventDetails<SelectRootChangeEventReason>;

export type SelectRootHighlightEventReason =
  typeof REASONS.keyboard | typeof REASONS.pointer | typeof REASONS.none;

export type SelectRootHighlightEventDetails = BaseUIHighlightEventDetails<
  SelectRootHighlightEventReason,
  {
    /**
     * The index of the highlighted item among the rendered items, or `-1` when no item is
     * highlighted. In a filterable select, only the items that match the query are rendered. In a
     * virtualized select, it's the index among all items.
     */
    index: number;
  }
>;

export namespace SelectRoot {
  export type Props<Value, Multiple extends boolean | undefined = false> = SelectRootProps<
    Value,
    Multiple
  >;
  export type State = SelectRootState;
  export type Actions = SelectRootActions;
  export type ChangeEventReason = SelectRootChangeEventReason;
  export type ChangeEventDetails = SelectRootChangeEventDetails;
  export type OpenChangeEventDetails = SelectRootOpenChangeEventDetails;
  export type HighlightEventReason = SelectRootHighlightEventReason;
  export type HighlightEventDetails = SelectRootHighlightEventDetails;
}
