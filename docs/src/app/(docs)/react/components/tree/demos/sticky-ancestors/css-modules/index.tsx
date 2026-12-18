'use client';
import * as React from 'react';
import { Tree } from '@base-ui/react/tree';
import styles from './index.module.css';

const ITEM_HEIGHT = 28;

export default function ExampleStickyAncestorsTree() {
  const actionsRef = React.useRef<Tree.Root.Actions>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const sticky = useStickyAncestors(actionsRef, listRef, ITEM_HEIGHT);

  return (
    <Tree.Root
      items={items}
      defaultExpandedValue={expandedByDefault}
      actionsRef={actionsRef}
      // @highlight-start
      onItemHighlighted={(itemValue) => {
        if (itemValue !== undefined) {
          sticky.revealItem(itemValue);
        }
      }}
      // @highlight-end
    >
      <div className={styles.ScrollWrapper}>
        {/* @focus-start @padding 2 */}
        {/* @highlight-start */}
        {sticky.items.length > 0 && (
          <div className={styles.Sticky} style={{ insetInlineEnd: sticky.gutter }} aria-hidden>
            {sticky.items.map((item, index) => (
              // Keyboard users move through the rows, so the hidden copies only handle clicks.
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
              <div
                key={item.value}
                className={styles.Item}
                data-expandable=""
                style={{ '--tree-item-level': index + 1 } as React.CSSProperties}
                // The copy can't take focus, so it moves focus to the item's row.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => actionsRef.current?.focusItem(item.value)}
              >
                <div className={styles.Summary}>
                  <span className={styles.ExpansionTrigger} data-expanded="">
                    <ChevronIcon />
                  </span>
                  <span className={styles.Icon}>
                    <FolderIcon />
                  </span>
                  <span className={styles.Label}>{item.label}</span>
                </div>
              </div>
            ))}
          </div>
        )}
        {/* @highlight-end */}
        <Tree.List ref={listRef} aria-label="Folders" className={styles.Tree}>
          {renderItem}
        </Tree.List>
        {/* @focus-end */}
      </div>
    </Tree.Root>
  );
}

/**
 * Finds the ancestors to pin above a list of rows of `rowHeight`: the ones of
 * the row each pinned ancestor covers.
 */
function useStickyAncestors(
  actionsRef: React.RefObject<Tree.Root.Actions | null>,
  scrollerRef: React.RefObject<HTMLElement | null>,
  rowHeight: number,
) {
  const [sticky, setSticky] = React.useState<{ items: Tree.DefaultItem[]; gutter: number }>({
    items: [],
    gutter: 0,
  });

  React.useEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller == null) {
      return undefined;
    }
    let frame: number | null = null;
    const update = () => {
      frame = null;
      const actions = actionsRef.current;
      if (actions == null) {
        return;
      }
      const items = actions.getItemModels(getStickyValues(actions, scroller.scrollTop, rowHeight));
      // Keeps the scrollbar clear of the pinned rows.
      const gutter = scroller.offsetWidth - scroller.clientWidth;
      setSticky((previous) =>
        previous.gutter === gutter &&
        previous.items.length === items.length &&
        previous.items.every((item, index) => item === items[index])
          ? previous
          : { items, gutter },
      );
    };
    const scheduleUpdate = () => {
      if (frame == null) {
        frame = requestAnimationFrame(update);
      }
    };
    scheduleUpdate();
    scroller.addEventListener('scroll', scheduleUpdate, { passive: true });
    // Expanding and collapsing items moves the rows without a scroll.
    const observer = new MutationObserver(scheduleUpdate);
    observer.observe(scroller, { childList: true, subtree: true });
    return () => {
      if (frame != null) {
        cancelAnimationFrame(frame);
      }
      scroller.removeEventListener('scroll', scheduleUpdate);
      observer.disconnect();
    };
  }, [actionsRef, scrollerRef, rowHeight]);

  // Scrolls a focused row out from under the ancestors pinned above it.
  const revealItem = (itemValue: Tree.ItemValue) => {
    const actions = actionsRef.current;
    const scroller = scrollerRef.current;
    const index = actions == null ? -1 : getRowValues(actions).indexOf(itemValue);
    if (actions == null || scroller == null || index === -1) {
      return;
    }
    const top = (index - actions.getAncestorValues(itemValue).length) * rowHeight;
    if (scroller.scrollTop > top) {
      scroller.scrollTop = top;
    }
  };

  return { ...sticky, revealItem };
}

function getStickyValues(actions: Tree.Root.Actions, scrollTop: number, rowHeight: number) {
  const rows = getRowValues(actions);
  const topRow = Math.floor(scrollTop / rowHeight);
  const values: Tree.ItemValue[] = [];
  for (let depth = 0; ; depth += 1) {
    // The row the ancestor pinned at this depth would cover.
    const itemValue = rows[topRow + depth];
    if (itemValue === undefined) {
      return values;
    }
    const chain = [...actions.getAncestorValues(itemValue), itemValue];
    const candidate = chain[depth];
    const nextRowValue = rows[topRow + depth + 1];
    if (
      candidate === undefined ||
      (depth > 0 && chain[depth - 1] !== values[depth - 1]) ||
      // A parent is pinned once its own row starts to scroll under the pinned rows.
      (candidate === itemValue &&
        (scrollTop % rowHeight === 0 ||
          nextRowValue === undefined ||
          actions.getParentValue(nextRowValue) !== itemValue))
    ) {
      return values;
    }
    values.push(candidate);
  }
}

/** The values of the items the list renders, in order. */
function getRowValues(
  actions: Tree.Root.Actions,
  parentValue: Tree.ItemValue | null = null,
  rows: Tree.ItemValue[] = [],
) {
  for (const itemValue of actions.getChildValues(parentValue)) {
    rows.push(itemValue);
    if (actions.isItemExpanded(itemValue)) {
      getRowValues(actions, itemValue, rows);
    }
  }
  return rows;
}

function renderItem(item: Tree.DefaultItem) {
  return (
    <Tree.Item value={item.value} className={styles.Item}>
      <Tree.Summary className={styles.Summary}>
        <Tree.ItemExpansionTrigger className={styles.ExpansionTrigger}>
          <ChevronIcon />
        </Tree.ItemExpansionTrigger>
        <Tree.ItemGroupIndicator className={styles.Icon}>
          <FolderIcon />
        </Tree.ItemGroupIndicator>
        <span className={styles.Label}>{item.label}</span>
      </Tree.Summary>
    </Tree.Item>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" fill="currentColor">
      <path
        d="M4.5 2L8.5 6L4.5 10"
        stroke="currentColor"
        strokeWidth="1.5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor">
      <path
        d="M2 4.5C2 3.67 2.67 3 3.5 3H6.38a1 1 0 01.7.29l1.13 1.13a1 1 0 00.7.29H12.5c.83 0 1.5.67 1.5 1.5V12c0 .83-.67 1.5-1.5 1.5h-9A1.5 1.5 0 012 12V4.5z"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// A single deep chain so sticky is visible on first scroll.
function generateItems(): Tree.DefaultItem[] {
  const levels = 6;
  const leavesPerLevel = 6;

  function build(depth: number, path: string): Tree.DefaultItem[] {
    const result: Tree.DefaultItem[] = [];
    for (let i = 0; i < leavesPerLevel; i += 1) {
      result.push({ value: `${path}.leaf-${i}`, label: `Leaf ${i + 1}` });
    }
    if (depth < levels) {
      const nestedValue = `${path}.level-${depth + 1}`;
      result.push({
        value: nestedValue,
        label: `Level ${depth + 1}`,
        children: build(depth + 1, nestedValue),
      });
    }
    return result;
  }

  return [
    {
      value: 'level-1',
      label: 'Level 1',
      children: build(1, 'level-1'),
    },
  ];
}

function collectExpandedValues(nodes: readonly Tree.DefaultItem[]): string[] {
  const values: string[] = [];
  for (const node of nodes) {
    if (node.children) {
      values.push(String(node.value));
      values.push(...collectExpandedValues(node.children));
    }
  }
  return values;
}

const items = generateItems();
const expandedByDefault = collectExpandedValues(items);
