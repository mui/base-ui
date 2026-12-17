'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { FocusGuard } from '../../utils/popups/focus/FocusGuard';
import { disableFocusInside, enableFocusInside } from '../../utils/popups/focus/tabbable';
import { useTreeRootContext } from '../root/TreeRootContext';
import type { TreeGridPlugin } from './plugins/TreeGridPlugin';

/**
 * Renders the list of a tree grid between the focus guards that Tab enters and leaves it
 * through. They sit outside the list, which only owns rows.
 */
export function TreeGridFocusGuards(props: {
  grid: TreeGridPlugin<any>;
  disabled: boolean;
  children: React.ReactNode;
}) {
  const { grid, disabled } = props;
  const store = useTreeRootContext();
  useIsoLayoutEffect(() => {
    const root = store.context.rootRef.current;
    if (!disabled || root == null) {
      return undefined;
    }
    // Leave Tab to the browser, including at the edges of the document. While
    // the guards are hidden, skip any controls still enabled or added later.
    disableFocusInside(root);
    const observer = new MutationObserver(() => disableFocusInside(root));
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributeFilter: ['tabindex', 'disabled', 'hidden', 'inert', 'href', 'contenteditable'],
    });
    return () => {
      observer.disconnect();
      enableFocusInside(root);
    };
  }, [disabled, store]);
  return (
    <React.Fragment>
      <FocusGuard hidden={disabled} ref={grid.beforeGuardRef} onFocus={grid.handleGuardFocus} />
      {props.children}
      <FocusGuard hidden={disabled} ref={grid.afterGuardRef} onFocus={grid.handleGuardFocus} />
    </React.Fragment>
  );
}
