'use client';
import * as React from 'react';
import { inertValue } from '@base-ui/utils/inertValue';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { isHTMLElement } from '@floating-ui/utils/dom';
import { REASONS } from '../../internals/reasons';
import type { MenuStore } from '../store/MenuStore';

export const DRILLDOWN_CONTENTS_STYLE: React.CSSProperties = { display: 'contents' };
export const DRILLDOWN_HIDDEN_STYLE: React.CSSProperties = { display: 'none' };

export interface RegisteredDrilldownEntry {
  id: string;
  depth: number;
  store: MenuStore<unknown>;
  parentStore: MenuStore<unknown>;
}

export interface DrilldownStackEntry {
  id: string;
  depth: number;
  store: MenuStore<unknown>;
  parentStore: MenuStore<unknown>;
  triggerElement: HTMLElement | null;
}

export interface MenuDrilldownContextValue {
  hasDrilldownSubmenus: boolean;
  registerDrilldownSubmenu: () => () => void;
  registerEntry: (entry: RegisteredDrilldownEntry) => () => void;
  stack: ReadonlyArray<DrilldownStackEntry>;
  activeDepth: number;
  lastDirection: 'forward' | 'backward' | null;
  hostElement: HTMLElement | null;
  setHostElement: (element: HTMLElement | null) => void;
  viewportOwnsHost: boolean;
  setViewportOwnsHost: (owns: boolean) => void;
}

export const MenuDrilldownContext = React.createContext<MenuDrilldownContextValue | undefined>(
  undefined,
);

export const MenuDrilldownDepthContext = React.createContext(0);

export function useMenuDrilldownContext(optional?: false): MenuDrilldownContextValue;
export function useMenuDrilldownContext(optional: true): MenuDrilldownContextValue | undefined;
export function useMenuDrilldownContext(optional?: boolean) {
  const context = React.useContext(MenuDrilldownContext);
  if (context === undefined && !optional) {
    throw new Error('Base UI: <Menu.SubmenuPanel> must be rendered inside a <Menu.Popup>.');
  }
  return context;
}

export function useMenuDrilldownDepth() {
  return React.useContext(MenuDrilldownDepthContext);
}

interface DrilldownSnapshot {
  stack: ReadonlyArray<DrilldownStackEntry>;
  lastDirection: 'forward' | 'backward' | null;
}

const EMPTY_SNAPSHOT: DrilldownSnapshot = {
  stack: [],
  lastDirection: null,
};

function isSameStack(a: ReadonlyArray<DrilldownStackEntry>, b: ReadonlyArray<DrilldownStackEntry>) {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].id !== b[i].id || a[i].depth !== b[i].depth || a[i].store !== b[i].store) {
      return false;
    }
  }
  return true;
}

export interface MenuDrilldownProviderProps {
  rootStore: MenuStore<unknown>;
  children: React.ReactNode;
}

export function MenuDrilldownProvider(props: MenuDrilldownProviderProps) {
  const { rootStore, children } = props;

  const submenuCountRef = React.useRef(0);
  const [hasDrilldownSubmenus, setHasDrilldownSubmenus] = React.useState(false);
  const [hostElement, setHostElement] = React.useState<HTMLElement | null>(null);
  const [viewportOwnsHost, setViewportOwnsHostState] = React.useState(false);

  const entriesRef = React.useRef<Map<string, RegisteredDrilldownEntry>>(new Map());
  const subscriptionsRef = React.useRef<Map<string, () => void>>(new Map());
  const prevDepthRef = React.useRef(0);
  const prevStackRef = React.useRef<ReadonlyArray<DrilldownStackEntry>>([]);
  const [snapshot, setSnapshot] = React.useState<DrilldownSnapshot>(EMPTY_SNAPSHOT);

  const setViewportOwnsHost = useStableCallback((owns: boolean) => {
    setViewportOwnsHostState(owns);
  });

  const recompute = useStableCallback(() => {
    const nextStack: DrilldownStackEntry[] = [];
    entriesRef.current.forEach((entry) => {
      if (entry.store.select('open')) {
        const triggerEl = entry.store.state.activeTriggerElement;
        nextStack.push({
          id: entry.id,
          depth: entry.depth,
          store: entry.store,
          parentStore: entry.parentStore,
          triggerElement: isHTMLElement(triggerEl) ? triggerEl : null,
        });
      }
    });
    nextStack.sort((a, b) => a.depth - b.depth);

    const nextDepth = nextStack.length === 0 ? 0 : nextStack[nextStack.length - 1].depth;
    const prevDepth = prevDepthRef.current;

    // Sync `drilldownChildOpen` on root and every registered submenu store so occluded ancestors
    // disable list navigation and typeahead without extra context above Menu.Root.
    rootStore.set('drilldownChildOpen', nextDepth > 0);
    entriesRef.current.forEach((entry) => {
      entry.store.set('drilldownChildOpen', entry.store.select('open') && entry.depth < nextDepth);
    });

    setSnapshot((prev) => {
      if (isSameStack(prev.stack, nextStack)) {
        return prev;
      }
      let nextDirection = prev.lastDirection;
      if (nextDepth > prevDepth) {
        nextDirection = 'forward';
      } else if (nextDepth < prevDepth) {
        nextDirection = 'backward';
      }
      prevDepthRef.current = nextDepth;
      return {
        stack: nextStack,
        lastDirection: nextDirection,
      };
    });
  });

  const registerDrilldownSubmenu = useStableCallback(() => {
    submenuCountRef.current += 1;
    if (submenuCountRef.current === 1) {
      setHasDrilldownSubmenus(true);
    }
    return () => {
      submenuCountRef.current -= 1;
      if (submenuCountRef.current === 0) {
        setHasDrilldownSubmenus(false);
      }
    };
  });

  const registerEntry = useStableCallback((entry: RegisteredDrilldownEntry) => {
    entriesRef.current.set(entry.id, entry);

    let lastOpen = entry.store.select('open');
    const unsubscribe = entry.store.subscribe(() => {
      const nextOpen = entry.store.select('open');
      if (nextOpen !== lastOpen) {
        lastOpen = nextOpen;
        recompute();
      }
    });
    subscriptionsRef.current.set(entry.id, unsubscribe);

    recompute();

    return () => {
      const unsub = subscriptionsRef.current.get(entry.id);
      if (unsub) {
        unsub();
        subscriptionsRef.current.delete(entry.id);
      }
      entriesRef.current.delete(entry.id);
      entry.store.set('drilldownChildOpen', false);
      recompute();
    };
  });

  const activeDepth =
    snapshot.stack.length === 0 ? 0 : snapshot.stack[snapshot.stack.length - 1].depth;

  // Restore focus and parent highlight when returning from a drilldown submenu while the root menu
  // remains open. Runs in layout effect after the newly exposed parent layer drops `display: none`
  // and `inert`.
  useIsoLayoutEffect(() => {
    const prevStack = prevStackRef.current;
    const currStack = snapshot.stack;
    prevStackRef.current = currStack;

    const prevDepth = prevStack.length === 0 ? 0 : prevStack[prevStack.length - 1].depth;
    if (activeDepth >= prevDepth || !rootStore.select('open')) {
      return;
    }

    // Pick the shallowest closed entry (handles multi-level closeParentOnEsc bubbling).
    const currIds = new Set(currStack.map((entry) => entry.id));
    const closedEntry = prevStack.find(
      (entry) => !currIds.has(entry.id) && entry.depth > activeDepth,
    );
    if (!closedEntry) {
      return;
    }

    const reason = closedEntry.store.select('lastOpenChangeReason');
    if (
      reason === REASONS.itemPress ||
      reason === REASONS.outsidePress ||
      reason === REASONS.siblingOpen ||
      reason === REASONS.cancelOpen
    ) {
      return;
    }

    const { triggerElement, parentStore } = closedEntry;
    if (!triggerElement || !triggerElement.isConnected) {
      return;
    }

    const itemIndex = parentStore.context.itemDomElements.current.indexOf(triggerElement);
    if (itemIndex > -1) {
      parentStore.setActiveIndex(itemIndex, REASONS.none);
    }
    triggerElement.focus({ preventScroll: true });
  }, [snapshot.stack, activeDepth, rootStore]);

  // Reset `drilldownChildOpen` on unmount so a reused root store isn't left stuck.
  useIsoLayoutEffect(() => {
    return () => {
      rootStore.set('drilldownChildOpen', false);
    };
  }, [rootStore]);

  const value = React.useMemo<MenuDrilldownContextValue>(
    () => ({
      hasDrilldownSubmenus,
      registerDrilldownSubmenu,
      registerEntry,
      stack: snapshot.stack,
      activeDepth,
      lastDirection: snapshot.lastDirection,
      hostElement,
      setHostElement,
      viewportOwnsHost,
      setViewportOwnsHost,
    }),
    [
      hasDrilldownSubmenus,
      registerDrilldownSubmenu,
      registerEntry,
      snapshot.stack,
      activeDepth,
      snapshot.lastDirection,
      hostElement,
      viewportOwnsHost,
      setViewportOwnsHost,
    ],
  );

  // Zero extra DOM nodes for regular menus or when Menu.Viewport owns the drilldown wrappers.
  if (!hasDrilldownSubmenus || viewportOwnsHost) {
    return <MenuDrilldownContext.Provider value={value}>{children}</MenuDrilldownContext.Provider>;
  }

  return (
    <MenuDrilldownContext.Provider value={value}>
      <div
        style={activeDepth > 0 ? DRILLDOWN_HIDDEN_STYLE : DRILLDOWN_CONTENTS_STYLE}
        inert={inertValue(activeDepth > 0)}
      >
        {children}
      </div>
      <div ref={setHostElement} style={DRILLDOWN_CONTENTS_STYLE} />
    </MenuDrilldownContext.Provider>
  );
}
