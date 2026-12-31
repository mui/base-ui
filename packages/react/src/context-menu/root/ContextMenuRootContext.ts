'use client';
import * as React from 'react';
import type { MenuPositionerProps } from '../../menu/positioner/MenuPositioner';
import type {
  CollisionAvoidance,
  UseAnchorPositioningParameters,
} from '../../internals/useAnchorPositioning';
import type { MenuStore } from '../../menu/store/MenuStore';

export interface ContextMenuRootContext {
  anchor: { getBoundingClientRect: () => DOMRect };
  setAnchor: React.Dispatch<React.SetStateAction<ContextMenuRootContext['anchor']>>;
  backdropRef: React.RefObject<HTMLDivElement | null>;
  internalBackdropRef: React.RefObject<HTMLDivElement | null>;
  /** The store of the context menu's own `Menu.Root`, set while it is mounted. */
  storeRef: React.RefObject<MenuStore<unknown> | null>;
  allowMouseUpTriggerRef: React.RefObject<boolean>;
  initialCursorPointRef: React.RefObject<{ x: number; y: number } | null>;
  /** Whether a mouse release over an item belongs to the gesture that opened the menu. */
  isOpeningRelease: (event: React.MouseEvent) => boolean;
  /** Resolves how the root context menu's popup is positioned from its Positioner's props. */
  getPositioning: (
    props: MenuPositionerProps,
    collisionAvoidance: CollisionAvoidance,
  ) => Partial<UseAnchorPositioningParameters>;
  rootId: string | undefined;
}

export const ContextMenuRootContext = React.createContext<ContextMenuRootContext | undefined>(
  undefined,
);

export function useContextMenuRootContext(optional: false): ContextMenuRootContext;
export function useContextMenuRootContext(optional?: true): ContextMenuRootContext | undefined;
export function useContextMenuRootContext(optional = true) {
  const context = React.useContext(ContextMenuRootContext);
  if (context === undefined && !optional) {
    throw new Error(
      'ContextMenuRootContext is missing. ContextMenu parts must be placed within <ContextMenu.Root>.',
    );
  }
  return context;
}
