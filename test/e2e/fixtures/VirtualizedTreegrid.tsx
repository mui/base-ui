import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { Virtualizer } from '@base-ui/react/virtualizer';

/**
 * A windowed `treegrid` assembled from plain elements, standing in for a tree built
 * on the virtualizer. It exists for the screen-reader check that a
 * grid-shaped role still announces row position and count across a window: the rows sit below
 * the virtualizer's scrollport and its `role="presentation"` wrappers rather than directly
 * under the grid.
 *
 * Each row states its position among its siblings, which is what a tree means by position, so
 * `itemAria` is `none` and the virtualizer states nothing of its own.
 */

interface TreeRow {
  id: string;
  name: string;
  level: number;
  /** Position among the row's siblings, and how many there are. */
  positionInSiblings: number;
  siblingCount: number;
  expanded?: boolean | undefined;
}

const FOLDER_COUNT = 20;
const FILES_PER_FOLDER = 50;

function createRows(): TreeRow[] {
  const rows: TreeRow[] = [];

  for (let folder = 0; folder < FOLDER_COUNT; folder += 1) {
    rows.push({
      id: `folder-${folder}`,
      name: `Folder ${folder + 1}`,
      level: 1,
      positionInSiblings: folder + 1,
      siblingCount: FOLDER_COUNT,
      expanded: true,
    });

    for (let file = 0; file < FILES_PER_FOLDER; file += 1) {
      rows.push({
        id: `folder-${folder}-file-${file}`,
        name: `File ${folder + 1}.${file + 1}`,
        level: 2,
        positionInSiblings: file + 1,
        siblingCount: FILES_PER_FOLDER,
      });
    }
  }

  return rows;
}

const rows = createRows();

/**
 * A row the first window never holds, for the screen reader to be taken to in one step rather
 * than through sixty announced key presses: the seventh child of the fifteenth folder. The
 * control that reveals it does not say the row's name, so that name is only ever spoken for the
 * row itself.
 */
const REVEAL_INDEX = 14 * (FILES_PER_FOLDER + 1) + 7;

/**
 * The tree's own item part: it takes the positional data attribute the virtualizer supplies and
 * states the ARIA itself, from the row's place among its siblings.
 */
function TreeItem(props: {
  row: TreeRow;
  index: number;
  itemProps: Virtualizer.ItemProps;
  active: boolean;
  onActivate: () => void;
  onKeyDown: (event: React.KeyboardEvent) => void;
}) {
  const { active, index, itemProps, onActivate, onKeyDown, row } = props;

  return (
    <div
      {...itemProps}
      role="row"
      aria-level={row.level}
      aria-posinset={row.positionInSiblings}
      aria-setsize={row.siblingCount}
      aria-selected={active}
      aria-expanded={row.expanded}
      // Counting the header row the grid does not have: rows are numbered from one.
      aria-rowindex={index + 1}
      tabIndex={active ? 0 : -1}
      onFocus={onActivate}
      onKeyDown={onKeyDown}
      style={{ alignItems: 'center', display: 'flex', height: 28 }}
    >
      <span role="gridcell" style={{ paddingInlineStart: row.level * 16 }}>
        {row.name}
      </span>
    </div>
  );
}

export default function VirtualizedTreegrid() {
  const [activeIndex, setActiveIndex] = React.useState(0);
  const gridRef = React.useRef<HTMLDivElement | null>(null);
  // Whether the roving tabindex should take focus with it. Only keyboard movement does; pointing
  // at a row is already focusing it.
  const focusActiveRef = React.useRef(false);

  // The active row is mounted by the time this runs — passing it as `activeIndex` is what keeps it
  // mounted — so focus lands on the element that now holds the roving tabindex, before paint.
  useIsoLayoutEffect(() => {
    if (!focusActiveRef.current) {
      return;
    }

    focusActiveRef.current = false;
    gridRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)?.focus();
  }, [activeIndex]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }

    event.preventDefault();
    const next = activeIndex + (event.key === 'ArrowDown' ? 1 : -1);

    if (next >= 0 && next < rows.length) {
      focusActiveRef.current = true;
      setActiveIndex(next);
    }
  };

  return (
    <React.Fragment>
      <button
        type="button"
        data-testid="reveal"
        onClick={() => {
          focusActiveRef.current = true;
          setActiveIndex(REVEAL_INDEX);
        }}
      >
        Reveal a deep row
      </button>
      <div
        ref={gridRef}
        role="treegrid"
        aria-label="Files"
        aria-rowcount={rows.length}
        data-testid="treegrid"
      >
        <Virtualizer<TreeRow>
          items={rows}
          activeIndex={activeIndex}
          itemAria="none"
          getItemKey={(row) => row.id}
          itemHeight={28}
          style={{ height: 320, width: 320 }}
        >
          {(row, index, itemProps) => (
            <TreeItem
              row={row}
              index={index}
              itemProps={itemProps}
              active={index === activeIndex}
              onActivate={() => setActiveIndex(index)}
              onKeyDown={handleKeyDown}
            />
          )}
        </Virtualizer>
      </div>
    </React.Fragment>
  );
}
