'use client';
import * as React from 'react';

/**
 * Recomputes the scrollbar measurements from the viewport's current geometry.
 */
export type ScrollAreaViewportContext = () => void;

export const ScrollAreaViewportContext = React.createContext<ScrollAreaViewportContext | undefined>(
  undefined,
);

export function useScrollAreaViewportContext() {
  const context = React.useContext(ScrollAreaViewportContext);
  if (context === undefined) {
    throw new Error(
      'Base UI: ScrollAreaViewportContext missing. ScrollAreaViewport parts must be placed within <ScrollArea.Viewport>.',
    );
  }
  return context;
}
