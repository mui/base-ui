'use client';
import * as React from 'react';
import { isElement } from '@floating-ui/utils/dom';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useScrollLock } from '@base-ui/utils/useScrollLock';
import { contains, getTarget } from '@base-ui/utils/shadowDom';
import { useDismiss } from '../../utils/popups/interactions/useDismiss';
import type { DialogStore } from '../store/DialogStore';
import { usePopupInteractionProps } from '../../utils/popups/popupStoreUtils';

const EMPTY_NESTED_OPEN_COUNTS: ReadonlyMap<
  DialogStore<any>,
  readonly [number, number]
> = new Map();

export function DialogInteractions({
  store,
  parentContext,
  isDrawer,
}: {
  store: DialogStore<any>;
  parentContext: DialogStore<unknown>['context'] | undefined;
  isDrawer: boolean;
}) {
  const open = store.useState('open');
  const mounted = store.useState('mounted');
  const disablePointerDismissal = store.useState('disablePointerDismissal');
  const modal = store.useState('modal');
  const popupElement = store.useState('popupElement');

  // Each open nested root's own counts, keyed by its store. A parent can have several nested roots
  // open at once, so it sums them instead of keeping only the latest report.
  const [nestedOpenCounts, setNestedOpenCounts] = React.useState(EMPTY_NESTED_OPEN_COUNTS);
  let ownNestedOpenDialogs = 0;
  let ownNestedOpenDrawers = 0;
  nestedOpenCounts.forEach(([dialogCount, drawerCount]) => {
    ownNestedOpenDialogs += dialogCount;
    ownNestedOpenDrawers += drawerCount;
  });
  const isTopmost = ownNestedOpenDialogs === 0;

  const dismiss = useDismiss(store, {
    outsidePressEvent() {
      if (store.context.internalBackdropRef.current || store.context.backdropRef.current) {
        return 'intentional';
      }
      // Ensure `aria-hidden` on outside elements is removed immediately
      // on outside press when trapping focus.
      return {
        mouse: modal === 'trap-focus' ? 'sloppy' : 'intentional',
        touch: 'sloppy',
      };
    },
    outsidePress(event) {
      if (!store.context.outsidePressEnabledRef.current) {
        return false;
      }

      // For mouse events, only accept left button (button 0)
      // For touch events, a single touch is equivalent to left button
      if ('button' in event && event.button !== 0) {
        return false;
      }
      if ('touches' in event) {
        // Outside press can be handled on `touchend`, where the lifted point is
        // reported in `changedTouches` and `touches` contains any remaining
        // active points. Treat it as a single-finger tap only when exactly one
        // touch ended and no other fingers are still down.
        if (event.type === 'touchend') {
          if (event.changedTouches.length !== 1 || event.touches.length !== 0) {
            return false;
          }
        } else if (event.touches.length !== 1) {
          return false;
        }
      }

      const target = getTarget(event) as Element | null;
      if (isTopmost && !disablePointerDismissal) {
        // Only close if the click occurred on the dialog's owning backdrop.
        // This supports multiple modal dialogs that aren't nested in the React tree:
        // https://github.com/mui/base-ui/issues/1320
        if (modal) {
          const internalBackdrop = store.context.internalBackdropRef.current;
          const backdrop = store.context.backdropRef.current;
          return internalBackdrop || backdrop
            ? internalBackdrop === target ||
                backdrop === target ||
                // `target` can be the document, which contains the popup but isn't an element.
                (contains(target, popupElement) &&
                  !(isElement(target) && target.hasAttribute('data-base-ui-portal')))
            : true;
        }
        return true;
      }
      return false;
    },
    escapeKey: isTopmost,
  });

  useScrollLock(open && modal === true, popupElement);

  // Listen for nested open/close events on this store to maintain the counts.
  // A close notification is an open notification with zeroed counts.
  store.useContextCallback('onNestedDialogOpen', (childStore, dialogCount, drawerCount) => {
    // A handle-backed root keeps these interactions mounted while closed. Ignore nested roots that
    // open meanwhile so their counts don't carry into the next open session.
    if (!store.select('open') && !store.select('mounted')) {
      return;
    }
    setNestedOpenCounts((previous) => {
      const next = new Map(previous);
      if (dialogCount === 0 && drawerCount === 0) {
        next.delete(childStore);
      } else {
        next.set(childStore, [dialogCount, drawerCount]);
      }
      return next;
    });
  });

  useIsoLayoutEffect(() => {
    if (!open && !mounted) {
      setNestedOpenCounts(EMPTY_NESTED_OPEN_COUNTS);
    }
  }, [open, mounted]);

  // Notify parent of our open/close state using parent callbacks, if any
  useIsoLayoutEffect(() => {
    if (!open) {
      return undefined;
    }

    parentContext?.onNestedDialogOpen?.(
      store,
      ownNestedOpenDialogs + 1,
      ownNestedOpenDrawers + (isDrawer ? 1 : 0),
    );
    return () => parentContext?.onNestedDialogOpen?.(store, 0, 0);
  }, [isDrawer, open, ownNestedOpenDialogs, ownNestedOpenDrawers, parentContext, store]);

  usePopupInteractionProps(store, {
    // `enabled` is not passed to `useDismiss`, so its props are always defined,
    // and `trigger` is the same object as `reference`.
    activeTriggerProps: dismiss.reference!,
    inactiveTriggerProps: dismiss.trigger!,
    // DialogPopup and DrawerPopup spread `FOCUSABLE_POPUP_PROPS` directly, so
    // this only needs to carry the dismiss handlers.
    popupProps: dismiss.floating!,
    nestedOpenDialogCount: ownNestedOpenDialogs,
    nestedOpenDrawerCount: ownNestedOpenDrawers,
  });

  return null;
}
