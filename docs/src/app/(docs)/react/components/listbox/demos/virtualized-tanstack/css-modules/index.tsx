'use client';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual';
import type { Range, VirtualItem } from '@tanstack/react-virtual';
import styles from './index.module.css';

interface Album {
  id: number;
  title: string;
}

interface Track {
  id: number;
  title: string;
  albumId: number;
}

const albums: Album[] = Array.from({ length: 100 }, (_, albumIndex) => ({
  id: albumIndex + 1,
  title: `Album ${String(albumIndex + 1).padStart(3, '0')}`,
}));

const albumsById = new Map(albums.map((album) => [album.id, album]));

const tracks: Track[] = albums.flatMap((album, albumIndex) =>
  Array.from({ length: 30 }, (_, trackIndex) => {
    const id = albumIndex * 30 + trackIndex + 1;
    return { id, title: `Track ${String(id).padStart(4, '0')}`, albumId: album.id };
  }),
);

// Every track, including those that aren't rendered, so keyboard navigation, typeahead and
// selection reach them all.
const items = Listbox.createItems(tracks, {
  getValue: (track) => track.id,
  getLabel: (track) => track.title,
  // For the demo, every tenth track is disabled.
  isDisabled: (track) => track.id % 10 === 0,
}).groupBy((track) => track.albumId);

// The rows the virtualizer lays out: a heading row before the tracks of each album.
const rows = items.groups.flatMap((group) => [
  { albumId: group.key, track: null },
  ...group.items.map((track) => ({ albumId: group.key, track })),
]);

// The row of each track, by its position in `items`.
const trackRows = rows.flatMap((row, index) => (row.track ? [index] : []));

const ITEM_HEIGHT = 32;

export default function ExampleListboxVirtualizedTanStack() {
  const listRef = React.useRef<HTMLDivElement>(null);
  const [focusedRow, setFocusedRow] = React.useState(-1);

  // Keep the focused item rendered, so it keeps focus when the list scrolls away from it.
  const rangeExtractor = React.useCallback(
    (range: Range) => {
      const indexes = defaultRangeExtractor(range);
      if (focusedRow === -1 || indexes.includes(focusedRow)) {
        return indexes;
      }
      return [...indexes, focusedRow].sort((a, b) => a - b);
    },
    [focusedRow],
  );

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => ITEM_HEIGHT,
    overscan: 5,
    rangeExtractor,
  });

  // Collect the rendered rows of each album, so that its items are inside its group.
  const renderedAlbums = new Map<number, VirtualItem[]>();
  virtualizer.getVirtualItems().forEach((virtualRow) => {
    const { albumId } = rows[virtualRow.index];
    renderedAlbums.set(albumId, [...(renderedAlbums.get(albumId) ?? []), virtualRow]);
  });

  return (
    <Listbox.Root
      items={items}
      onItemHighlighted={(_, eventDetails) => {
        // An item that's already rendered scrolls into view on its own when it receives focus.
        const row = trackRows[eventDetails.index];
        const isRendered = virtualizer.getVirtualItems().some(({ index }) => index === row);
        if (eventDetails.index !== -1 && !isRendered) {
          virtualizer.scrollToIndex(row);
        }
      }}
    >
      <div className={styles.Panel}>
        <div className={styles.Header}>
          <Listbox.Label className={styles.Label}>Tracks</Listbox.Label>
        </div>
        <Listbox.List ref={listRef} className={styles.List}>
          <div
            role="presentation"
            className={styles.Content}
            style={{ height: virtualizer.getTotalSize() }}
          >
            {Array.from(renderedAlbums, ([albumId, virtualRows]) => (
              <Listbox.Group key={albumId} aria-label={albumsById.get(albumId)!.title}>
                {virtualRows.map((virtualRow) => {
                  const { track } = rows[virtualRow.index];
                  const style = { transform: `translateY(${virtualRow.start}px)` };
                  if (!track) {
                    return (
                      <Listbox.GroupLabel
                        key={virtualRow.key}
                        className={styles.GroupLabel}
                        style={style}
                      >
                        {albumsById.get(albumId)!.title}
                      </Listbox.GroupLabel>
                    );
                  }
                  return (
                    <Listbox.Item
                      key={virtualRow.key}
                      value={track.id}
                      onFocus={() => setFocusedRow(virtualRow.index)}
                      className={styles.Item}
                      style={style}
                    >
                      <Listbox.ItemIndicator className={styles.ItemIndicator}>
                        <CheckIcon />
                      </Listbox.ItemIndicator>
                      <span className={styles.ItemText}>{track.title}</span>
                    </Listbox.Item>
                  );
                })}
              </Listbox.Group>
            ))}
          </div>
        </Listbox.List>
      </div>
    </Listbox.Root>
  );
}

function CheckIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      {...props}
      style={{ display: 'block', ...props.style }}
    >
      <path d="m2.5 8.5 4 4 7-9" />
    </svg>
  );
}
