'use client';
import * as React from 'react';
import type { CompositeMetadata } from '../../internals/composite/list/CompositeList';
import type { TabsTab } from '../tab/TabsTab';
import type { TabsRoot } from './TabsRoot';

export type TabMap = Map<Node, CompositeMetadata<TabsTab.Metadata>>;

export interface MountedTabPanel {
  key: string;
  id: string | undefined;
}

export interface TabsRootContext {
  /**
   * The currently active tab's value.
   */
  value: TabsTab.Value;
  /**
   * Callback for setting new value.
   */
  onValueChange: (value: TabsTab.Value, eventDetails: TabsRoot.ChangeEventDetails) => void;
  /**
   * The component orientation (layout flow direction).
   */
  orientation: 'horizontal' | 'vertical';
  /**
   * The registered Tab elements and their metadata, in DOM order.
   */
  tabMap: TabMap;
  setTabMap: (map: TabMap) => void;
  /**
   * The registered panel for each value, keyed by its generated id for ownership checks.
   */
  mountedTabPanels: ReadonlyMap<TabsTab.Value, MountedTabPanel>;
  registerMountedTabPanel: (value: TabsTab.Value, key: string) => () => void;
  updateMountedTabPanelId: (value: TabsTab.Value, key: string, id: string | undefined) => void;
  /**
   * The position of the active tab relative to the previously active tab.
   */
  tabActivationDirection: TabsTab.ActivationDirection;
}

/**
 * @internal
 */
export const TabsRootContext = React.createContext<TabsRootContext | undefined>(undefined);

/**
 * Returns the `[element, metadata]` entry of the Tab with the given value.
 */
export function findTab(tabMap: TabMap, value: TabsTab.Value) {
  for (const entry of tabMap) {
    if (value === entry[1].value) {
      return entry as [HTMLElement, CompositeMetadata<TabsTab.Metadata>];
    }
  }
  return undefined;
}

export function useTabsRootContext() {
  const context = React.useContext(TabsRootContext);
  if (context === undefined) {
    throw new Error('TabsRootContext is missing. Tabs parts must be placed within <Tabs.Root>.');
  }

  return context;
}
