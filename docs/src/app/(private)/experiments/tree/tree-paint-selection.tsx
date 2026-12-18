'use client';
import * as React from 'react';
import { Tree } from '@base-ui/react/tree';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { closest, contains, getTarget } from '@base-ui/utils/shadowDom';

import styles from './tree-paint-selection.module.css';

type Actions = Tree.Root.Actions;

/**
 * Paint selection built on the public Tree API: press a checkbox with a mouse or
 * pen, then drag across other checkboxes to give them the state the first one
 * toggles to. Dragging back restores the checkboxes painted after the one the
 * pointer returns to. Touch keeps scrolling.
 *
 * The list is flat: in a hierarchy, checking a folder also checks its contents,
 * so painting across nested rows would keep fighting the selection propagation.
 */
export default function TreePaintSelection() {
  const actionsRef = React.useRef<Actions>(null);
  const [changeCount, setChangeCount] = React.useState(0);
  const handlePointerDown = usePaintSelection(actionsRef);

  return (
    <div className={styles.Page}>
      <Tree.Root
        items={ITEMS}
        multiple
        actionsRef={actionsRef}
        onSelectedValueChange={() => setChangeCount((count) => count + 1)}
      >
        <Tree.List aria-label="Files" className={styles.Tree} onPointerDown={handlePointerDown}>
          {renderItem}
        </Tree.List>
      </Tree.Root>
      <p className={styles.Log}>
        <code>onSelectedValueChange</code> calls: {changeCount}
      </p>
    </div>
  );
}

/**
 * Returns the `onPointerDown` handler of a `Tree.List` that paints the checkboxes
 * of its rows. Each painted checkbox goes through `actionsRef.setItemSelection()`,
 * so it calls `onSelectedValueChange` on its own.
 */
function usePaintSelection(actionsRef: React.RefObject<Actions | null>) {
  const cleanupRef = React.useRef<(() => void) | null>(null);
  React.useEffect(() => () => cleanupRef.current?.(), []);

  return (event: React.PointerEvent<HTMLElement>) => {
    const actions = actionsRef.current;
    const list = event.currentTarget;
    const first = findCheckbox(list, getTarget(event.nativeEvent) as Element | null);
    if (
      actions == null ||
      first == null ||
      event.defaultPrevented ||
      event.button !== 0 ||
      !event.isPrimary ||
      // Touch keeps scrolling the list.
      (event.pointerType !== 'mouse' && event.pointerType !== 'pen') ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }
    cleanupRef.current?.();

    const doc = ownerDocument(list);
    const { pointerId } = event;
    // Every painted checkbox takes the state the first one toggles to.
    const checked = !first.checkbox.hasAttribute('data-checked');
    // Retraced checkboxes return to their state from before the gesture.
    const original = actions.getSelectedValues();
    // The painted items, in the order the pointer crossed them.
    const trail: Tree.ItemValue[] = [];
    const origin = { x: event.clientX, y: event.clientY };
    let previous = origin;
    let painting = false;

    const paint = (itemValue: Tree.ItemValue) => {
      const index = trail.indexOf(itemValue);
      if (index === -1) {
        trail.push(itemValue);
        actions.setItemSelection(itemValue, checked);
        return;
      }
      // Moving back over a painted checkbox restores the ones painted after it.
      for (const restoredId of trail.splice(index + 1)) {
        actions.setItemSelection(restoredId, original.has(restoredId));
      }
    };

    const move = (nativeEvent: PointerEvent) => {
      if (nativeEvent.pointerId !== pointerId) {
        return;
      }
      if (nativeEvent.buttons % 2 === 0) {
        cleanup();
        return;
      }
      const point = { x: nativeEvent.clientX, y: nativeEvent.clientY };
      if (!painting) {
        // A press that barely moves stays a click.
        if (Math.hypot(point.x - origin.x, point.y - origin.y) < 4) {
          return;
        }
        painting = true;
        paint(first.itemValue);
      }
      nativeEvent.preventDefault();
      // Samples the segment since the last move, so a fast pointer doesn't skip a row.
      const steps = Math.ceil(Math.hypot(point.x - previous.x, point.y - previous.y) / 4);
      for (let step = 1; step <= steps; step += 1) {
        const crossed = findCheckbox(
          list,
          doc.elementFromPoint(
            previous.x + ((point.x - previous.x) * step) / steps,
            previous.y + ((point.y - previous.y) * step) / steps,
          ),
        );
        if (crossed != null) {
          paint(crossed.itemValue);
        }
      }
      previous = point;
    };

    const end = (nativeEvent: PointerEvent) => {
      if (nativeEvent.pointerId !== pointerId) {
        return;
      }
      removeGestureListeners();
      // A press that didn't paint leaves its click to toggle the checkbox.
      if (!painting) {
        cleanup();
      }
    };

    // The click that ends a gesture would toggle the checkbox it ends on.
    const preventClick = (nativeEvent: MouseEvent) => {
      if (painting) {
        nativeEvent.preventDefault();
        nativeEvent.stopPropagation();
      }
      cleanup();
    };

    const preventDefault = (nativeEvent: Event) => nativeEvent.preventDefault();

    const removeGestureListeners = mergeCleanups(
      addEventListener(doc, 'pointermove', move, { passive: false }),
      addEventListener(doc, 'pointerup', end),
      addEventListener(doc, 'pointercancel', () => cleanup()),
      addEventListener(doc, 'selectstart', preventDefault),
      addEventListener(ownerWindow(list), 'blur', () => cleanup()),
    );
    // Kept until the click that follows the release, or the next press if none does.
    const removeClickGuard = mergeCleanups(
      addEventListener(doc, 'click', preventClick, true),
      addEventListener(doc, 'pointerdown', () => cleanup(), true),
    );
    function cleanup() {
      removeGestureListeners();
      removeClickGuard();
      if (cleanupRef.current === cleanup) {
        cleanupRef.current = null;
      }
    }
    cleanupRef.current = cleanup;
  };
}

/** The enabled checkbox of a row of `list` that contains `target`. */
function findCheckbox(list: HTMLElement, target: Element | null) {
  const checkbox = closest<HTMLElement>(target, '[data-paint-checkbox]');
  const row = closest<HTMLElement>(checkbox, '[role="treeitem"]');
  const itemValue = row?.dataset.itemValue;
  if (
    checkbox == null ||
    itemValue == null ||
    !contains(list, checkbox) ||
    checkbox.hasAttribute('data-disabled')
  ) {
    return null;
  }
  return { checkbox, itemValue };
}

function renderItem(item: Tree.DefaultItem) {
  return (
    <Tree.Item value={item.value} className={styles.Item}>
      <Tree.Checkbox className={styles.Checkbox} data-paint-checkbox="">
        <Tree.CheckboxIndicator className={styles.CheckboxIndicator} keepMounted>
          <CheckIcon className={styles.CheckIcon} />
        </Tree.CheckboxIndicator>
      </Tree.Checkbox>
      <Tree.Summary className={styles.Label}>{item.label}</Tree.Summary>
    </Tree.Item>
  );
}

const ITEMS: Tree.DefaultItem[] = [
  { value: 'sunset', label: 'Sunset.jpg' },
  { value: 'mountains', label: 'Mountains.png' },
  { value: 'beach', label: 'Beach.jpg' },
  { value: 'family-dinner', label: 'Family Dinner.jpg', disabled: true },
  { value: 'forest', label: 'Forest.jpg' },
  { value: 'city-lights', label: 'City Lights.png' },
  { value: 'desert', label: 'Desert.jpg' },
  { value: 'harbor', label: 'Harbor.jpg' },
  { value: 'snowfall', label: 'Snowfall.png' },
  { value: 'meadow', label: 'Meadow.jpg' },
  { value: 'canyon', label: 'Canyon.jpg' },
  { value: 'lighthouse', label: 'Lighthouse.png' },
  { value: 'waterfall', label: 'Waterfall.jpg' },
  { value: 'aurora', label: 'Aurora.jpg' },
  { value: 'vineyard', label: 'Vineyard.png' },
  { value: 'bridge', label: 'Bridge.jpg' },
];

function CheckIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 12 12" fill="currentColor" {...props}>
      <path d="M9.854 3.146a.5.5 0 010 .708l-4.5 4.5a.5.5 0 01-.708 0l-2-2a.5.5 0 01.708-.708L5 7.293l4.146-4.147a.5.5 0 01.708 0z" />
    </svg>
  );
}
