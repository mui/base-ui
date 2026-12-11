'use client';
import * as React from 'react';
import { FocusGuard } from '../../utils/popups/focus/FocusGuard';
import type { TreeGridPlugin } from './plugins/TreeGridPlugin';

/**
 * Renders the list of a tree grid between the focus guards that Tab enters and leaves it
 * through. They sit outside the list, which only owns rows.
 */
export function TreeGridFocusGuards(props: {
  grid: TreeGridPlugin<any>;
  children: React.ReactNode;
}) {
  const grid = props.grid;
  return (
    <React.Fragment>
      <FocusGuard ref={grid.beforeGuardRef} onFocus={grid.handleGuardFocus} />
      {props.children}
      <FocusGuard ref={grid.afterGuardRef} onFocus={grid.handleGuardFocus} />
    </React.Fragment>
  );
}
