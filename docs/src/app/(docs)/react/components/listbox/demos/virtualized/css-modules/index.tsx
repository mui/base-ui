'use client';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual';
import type { Range, VirtualItem } from '@tanstack/react-virtual';
import styles from './index.module.css';

interface Track {
  id: number;
  title: string;
}

interface Album {
  title: string;
  tracks: Track[];
}

const albums: Album[] = Array.from({ length: 100 }, (_, albumIndex) => ({
  title: `Album ${String(albumIndex + 1).padStart(3, '0')}`,
  tracks: Array.from({ length: 30 }, (__, trackIndex) => {
    const id = albumIndex * 30 + trackIndex + 1;
    return { id, title: `Track ${String(id).padStart(4, '0')}` };
  }),
}));

// Every track, including those that aren't rendered, so keyboard navigation, typeahead and
// selection reach them all.
const items = Listbox.createItems(albums)
  .withGroups({ getChildren: (album) => album.tracks })
  .withMetadata({
    getValue: (track) => track.id,
    getLabel: (track) => track.title,
    // For the demo, every tenth track is disabled.
    isDisabled: (track) => track.id % 10 === 0,
  });

// The virtualizer lays out one row per album label and one per track.
const rows = albums.flatMap((album) => [
  { album, track: null },
  ...album.tracks.map((track) => ({ album, track })),
]);

// The row of each track, by its position in `items`.
const trackRows = rows.flatMap((row, index) => (row.track ? [index] : []));

const ITEM_HEIGHT = 32;

export default function ExampleListboxVirtualized() {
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
  const renderedAlbums = new Map<Album, VirtualItem[]>();
  virtualizer.getVirtualItems().forEach((virtualRow) => {
    const { album } = rows[virtualRow.index];
    renderedAlbums.set(album, [...(renderedAlbums.get(album) ?? []), virtualRow]);
  });

  return (
    <Listbox.Root
      items={items}
      onItemHighlighted={(_, eventDetails) => {
        // Scroll the highlighted item into view.
        if (eventDetails.reason !== 'pointer' && eventDetails.index !== -1) {
          virtualizer.scrollToIndex(trackRows[eventDetails.index]);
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
            {Array.from(renderedAlbums, ([album, virtualRows]) => (
              <Listbox.Group key={album.title} aria-label={album.title}>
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
                        {album.title}
                      </Listbox.GroupLabel>
                    );
                  }
                  return (
                    <Listbox.Item
                      key={virtualRow.key}
                      value={track.id}
                      onFocus={() => setFocusedRow(virtualRow.index)}
                      aria-setsize={album.tracks.length}
                      aria-posinset={album.tracks.indexOf(track) + 1}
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
