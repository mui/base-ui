'use client';
import * as React from 'react';

/**
 * Recomputes the scrollbar measurements whenever the element resizes. Returns a cleanup.
 */
export type ScrollAreaViewportContext = (element: HTMLElement | null) => (() => void) | undefined;

export const ScrollAreaViewportContext = React.createContext<ScrollAreaViewportContext | undefined>(
  undefined,
);

export function useScrollAreaViewportContext() {
  const context = React.useContext(ScrollAreaViewportContext);
  if (context === undefined) {
    throw new Error(
      'ScrollAreaViewportContext missing. ScrollAreaViewport parts must be placed within <ScrollArea.Viewport>.',
    );
  }
  return context;
}
