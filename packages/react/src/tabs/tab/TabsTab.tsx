'use client';
import * as React from 'react';
import { ownerDocument } from '@base-ui/utils/owner';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import { useBaseUiId } from '../../internals/useBaseUiId';
import { resolveRenderedId } from '../../internals/resolveRenderedId';
import { useRenderElement } from '../../internals/useRenderElement';
import type { BaseUIComponentProps, NativeButtonProps } from '../../internals/types';
import { useButton } from '../../internals/use-button';
import { isValidLinkElement } from '../../internals/use-button/useButton';
import { ACTIVE_COMPOSITE_ITEM } from '../../internals/composite/constants';
import { useCompositeItem } from '../../internals/composite/item/useCompositeItem';
import { useCompositeRootContext } from '../../internals/composite/root/CompositeRootContext';
import type { TabsRoot } from '../root/TabsRoot';
import { useTabsRootContext } from '../root/TabsRootContext';
import { tabsStateAttributesMapping } from '../root/stateAttributesMapping';
import { useTabsListContext } from '../list/TabsListContext';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';

/**
 * An individual interactive tab button that toggles the corresponding panel.
 * Renders a `<button>` element.
 *
 * Documentation: [Base UI Tabs](https://base-ui.com/react/components/tabs)
 */
export const TabsTab = React.forwardRef(function TabsTab(
  componentProps: TabsTab.Props,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) {
  const {
    disabled = false,
    value,
    id: idProp,
    nativeButton = true,
    ...elementProps
  } = componentProps;

  const {
    value: activeTabValue,
    mountedTabPanels,
    onValueChange,
    orientation,
    tabActivationDirection,
  } = useTabsRootContext();

  const { activateOnFocus, tabsListElement } = useTabsListContext();

  const { highlightedIndex, onHighlightedIndexChange } = useCompositeRootContext();

  const defaultId = useBaseUiId(idProp);
  const id = resolveRenderedId(componentProps, defaultId) || undefined;

  const tabMetadata = React.useMemo(() => ({ disabled, id, value }), [disabled, id, value]);

  const {
    compositeProps,
    compositeRef,
    index,
    // hook is used instead of the CompositeItem component
    // because the index is needed for Tab internals
  } = useCompositeItem<TabsTab.Metadata>({
    metadata: tabMetadata,
  });

  const active = value === activeTabValue;

  const isNavigatingRef = React.useRef(false);
  // Keep the highlighted item in sync with the currently active tab
  // when the value prop changes externally (controlled mode)
  useIsoLayoutEffect(() => {
    if (isNavigatingRef.current) {
      isNavigatingRef.current = false;
      return;
    }

    if (!(active && index > -1 && highlightedIndex !== index)) {
      return;
    }

    // If focus is currently within the tabs list, don't override the roving
    // focus highlight. This keeps keyboard navigation relative to the focused
    // item after an external/asynchronous selection change.
    if (
      tabsListElement != null &&
      contains(tabsListElement, activeElement(ownerDocument(tabsListElement)))
    ) {
      return;
    }

    // Don't highlight disabled tabs to prevent them from interfering with keyboard navigation.
    // Keyboard focus (tabIndex) should remain on an enabled tab even when a disabled tab is selected.
    if (!disabled) {
      onHighlightedIndexChange(index);
    }
  }, [active, index, highlightedIndex, onHighlightedIndexChange, disabled, tabsListElement]);

  const { getButtonProps, buttonRef } = useButton({
    disabled,
    native: nativeButton,
    focusableWhenDisabled: true,
  });

  const tabPanelId = mountedTabPanels.get(value);

  // Secondary presses (context menu, middle click, modified link click) may focus the tab,
  // but must not activate it with `activateOnFocus`.
  const isSecondaryPressRef = React.useRef(false);
  // Track whether a primary pointer press is in progress and whether focus already
  // activated the tab during that press, so the subsequent click does not activate twice
  // when the controlled value remains unchanged.
  const isPrimaryPressRef = React.useRef(false);
  const activatedOnFocusDuringPressRef = React.useRef(false);

  // Both callers guard on `!active`, so the current value is never re-committed.
  function activate(event: React.SyntheticEvent) {
    onValueChange(
      value,
      createChangeEventDetails(REASONS.none, event.nativeEvent, undefined, {
        activationDirection: 'none',
      }),
    );
  }

  function onClick(event: React.MouseEvent<HTMLButtonElement>) {
    if (activatedOnFocusDuringPressRef.current) {
      activatedOnFocusDuringPressRef.current = false;
      if (event.detail > 0) {
        return;
      }
    }

    if (active || disabled || isModifiedLinkPress(event)) {
      return;
    }

    activate(event);
  }

  function onFocus(event: React.FocusEvent<HTMLButtonElement>) {
    if (active || disabled) {
      return;
    }

    if (activateOnFocus && !isSecondaryPressRef.current) {
      if (isPrimaryPressRef.current) {
        activatedOnFocusDuringPressRef.current = true;
      }
      activate(event);
    }
  }

  function onBlur() {
    if (!isPrimaryPressRef.current) {
      activatedOnFocusDuringPressRef.current = false;
    }
  }

  function onMouseDown(event: React.MouseEvent<HTMLButtonElement>) {
    if (!isPrimaryPressRef.current) {
      activatedOnFocusDuringPressRef.current = false;
    }

    if (active || disabled || event.button !== 0 || isModifiedLinkPress(event)) {
      return;
    }

    isPrimaryPressRef.current = true;

    const doc = ownerDocument(event.currentTarget);

    function handleMouseUp() {
      isPrimaryPressRef.current = false;
      doc.removeEventListener('mouseup', handleMouseUp);
    }

    doc.addEventListener('mouseup', handleMouseUp);
  }

  function onPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    activatedOnFocusDuringPressRef.current = false;

    if (active || disabled) {
      return;
    }

    const isSecondaryPress = event.button !== 0 || isModifiedLinkPress(event);
    isSecondaryPressRef.current = isSecondaryPress;
    isPrimaryPressRef.current = !isSecondaryPress;

    // Registered for every button so a secondary press doesn't leave the tab
    // stuck in the pressing state, which would suppress later focus activation.
    const doc = ownerDocument(event.currentTarget);

    function handlePointerUp() {
      isSecondaryPressRef.current = false;
      isPrimaryPressRef.current = false;
      doc.removeEventListener('pointerup', handlePointerUp);
      doc.removeEventListener('pointercancel', handlePointerCancel);
    }

    function handlePointerCancel() {
      isSecondaryPressRef.current = false;
      isPrimaryPressRef.current = false;
      activatedOnFocusDuringPressRef.current = false;
      doc.removeEventListener('pointerup', handlePointerUp);
      doc.removeEventListener('pointercancel', handlePointerCancel);
    }

    doc.addEventListener('pointerup', handlePointerUp);
    doc.addEventListener('pointercancel', handlePointerCancel);
  }

  const state: TabsTabState = {
    disabled,
    active,
    orientation,
    tabActivationDirection,
  };

  const element = useRenderElement('button', elementProps, {
    state,
    ref: [forwardedRef, buttonRef, compositeRef],
    props: [
      compositeProps,
      {
        role: 'tab',
        'aria-controls': tabPanelId,
        'aria-selected': active,
        id,
        onClick,
        onFocus,
        onBlur,
        onMouseDown,
        onPointerDown,
        [ACTIVE_COMPOSITE_ITEM as string]: active ? '' : undefined,
        onKeyDownCapture() {
          isNavigatingRef.current = true;
          activatedOnFocusDuringPressRef.current = false;
        },
      },
      elementProps,
      getButtonProps,
    ],
    stateAttributesMapping: tabsStateAttributesMapping,
  });

  return element;
});

// With a modifier key held, the browser opens the link elsewhere or downloads it, so the current
// page keeps its selected tab.
function isModifiedLinkPress(event: React.MouseEvent) {
  return (
    (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) &&
    isValidLinkElement(event.currentTarget)
  );
}

export type TabsTabValue = any | null;

export type TabsTabActivationDirection = 'left' | 'right' | 'up' | 'down' | 'none';

export interface TabsTabPosition {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface TabsTabSize {
  width: number;
  height: number;
}

export interface TabsTabMetadata {
  disabled: boolean;
  id: string | undefined;
  value: TabsTab.Value | undefined;
}

export interface TabsTabState {
  /**
   * Whether the component should ignore user interaction.
   */
  disabled: boolean;
  /**
   * Whether the component is active.
   */
  active: boolean;
  /**
   * The component orientation.
   */
  orientation: TabsRoot.Orientation;
  /**
   * The direction used for tab activation.
   */
  tabActivationDirection: TabsTab.ActivationDirection;
}

export interface TabsTabProps
  extends NativeButtonProps, BaseUIComponentProps<'button', TabsTabState> {
  /**
   * The value of the Tab.
   */
  value: TabsTab.Value;
  /**
   * Whether the Tab is disabled.
   *
   * Automatic selection skips disabled tabs. An explicit `defaultValue` or controlled
   * `value` on `<Tabs.Root>` can select a disabled tab.
   *
   * During server rendering, the root doesn't know which tabs are disabled.
   * Set `defaultValue` or `value` to an enabled tab's value to select it before hydration.
   */
  disabled?: boolean | undefined;
}

export namespace TabsTab {
  export type Value = TabsTabValue;
  export type ActivationDirection = TabsTabActivationDirection;
  export type Position = TabsTabPosition;
  export type Size = TabsTabSize;
  export type Metadata = TabsTabMetadata;
  export type State = TabsTabState;
  export type Props = TabsTabProps;
}
