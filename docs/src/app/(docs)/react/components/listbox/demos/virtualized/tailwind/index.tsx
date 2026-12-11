'use client';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual';
import type { Range, VirtualItem } from '@tanstack/react-virtual';

interface Album {
  title: string;
  size: number;
}

interface Track {
  id: number;
  title: string;
  /** The track's position in its album. */
  position: number;
  album: Album;
}

const albums: Album[] = Array.from({ length: 100 }, (_, albumIndex) => ({
  title: `Album ${String(albumIndex + 1).padStart(3, '0')}`,
  size: 30,
}));

const tracks: Track[] = albums.flatMap((album, albumIndex) =>
  Array.from({ length: album.size }, (_, trackIndex) => {
    const id = albumIndex * album.size + trackIndex + 1;
    return { id, title: `Track ${String(id).padStart(4, '0')}`, position: trackIndex + 1, album };
  }),
);

// Every track, including those that aren't rendered, so keyboard navigation, typeahead and
// selection reach them all.
const items = Listbox.createItems(tracks, {
  getValue: (track) => track.id,
  getLabel: (track) => track.title,
  // For the demo, every tenth track is disabled.
  isDisabled: (track) => track.id % 10 === 0,
  getGroup: (track) => track.album,
});

// The virtualizer lays out one row per album label and one per track.
const rows = items
  .mapGroups((album, albumTracks) => [
    { album, track: null },
    ...albumTracks.map((track) => ({ album, track })),
  ])
  .flat();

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
      <div className="w-64 border border-neutral-950 bg-white text-neutral-950 dark:border-white dark:bg-neutral-950 dark:text-white has-[[role=listbox]:focus-visible]:outline-2 has-[[role=listbox]:focus-visible]:-outline-offset-1 has-[[role=listbox]:focus-visible]:outline-neutral-950 dark:has-[[role=listbox]:focus-visible]:outline-white">
        <div className="border-b border-neutral-200 px-3.5 py-3 dark:border-neutral-800">
          <Listbox.Label className="cursor-default text-sm font-bold">Tracks</Listbox.Label>
        </div>
        <Listbox.List ref={listRef} className="h-80 overflow-y-auto outline-hidden">
          <div
            role="presentation"
            className="relative w-full"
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
                        className="absolute top-0 left-0 flex h-8 w-full items-center border-b border-neutral-200 px-3.5 text-xs leading-4 font-bold tracking-wider uppercase select-none dark:border-neutral-800"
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
                      aria-setsize={album.size}
                      aria-posinset={track.position}
                      className="absolute top-0 left-0 grid h-8 w-full cursor-default grid-cols-[1rem_1fr] items-center gap-3 px-3.5 text-sm outline-0 select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-950 dark:focus-visible:outline-white data-highlighted:bg-neutral-100 dark:data-highlighted:bg-neutral-800 data-disabled:text-neutral-500 dark:data-disabled:text-neutral-400"
                      style={style}
                    >
                      <Listbox.ItemIndicator className="col-start-1">
                        <CheckIcon />
                      </Listbox.ItemIndicator>
                      <span className="col-start-2">{track.title}</span>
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
