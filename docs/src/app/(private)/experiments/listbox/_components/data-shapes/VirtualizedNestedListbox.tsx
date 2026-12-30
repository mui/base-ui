'use client';
import type { VirtualItem } from '@tanstack/react-virtual';
import clsx from 'clsx';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import listboxClasses from '../../listbox.module.css';
import { manyNestedAlbums } from './data';
import { TrackItem } from './TrackItem';
import { useRowVirtualizer } from './useRowVirtualizer';
import type { DemoProps } from './DemoProps';

// Nested data. This API groups a flat array by a key each item gives, so the application flattens
// the albums first and keeps a way from each track to its album's ID.
const albumsById = new Map(manyNestedAlbums.map((album) => [album.id, album]));

const albumIdOfTrack = new Map(
  manyNestedAlbums.flatMap((album) => album.tracks.map((track) => [track, album.id] as const)),
);

const tracksByAlbum = Listbox.createItems(Array.from(albumIdOfTrack.keys()), {
  getValue: (track) => track.id,
  getLabel: (track) => track.title,
  isDisabled: (track) => track.explicit,
}).groupBy((track) => albumIdOfTrack.get(track)!);

// The rows the virtualizer lays out: a heading row before the tracks of each album.
const rows = tracksByAlbum.groups.flatMap((group) => [
  { albumId: group.key, track: null },
  ...group.items.map((track) => ({ albumId: group.key, track })),
]);

// The row of each track, by its position in the collection.
const rowOfTrack = rows.flatMap((row, index) => (row.track ? [index] : []));

export function VirtualizedNestedListbox(props: DemoProps) {
  const { listRef, virtualizer, keepRowRendered } = useRowVirtualizer(rows.length);

  // Collect the rendered rows of each album, so that its items are inside its group.
  const renderedAlbums = new Map<string, VirtualItem[]>();
  virtualizer.getVirtualItems().forEach((virtualRow) => {
    const { albumId } = rows[virtualRow.index];
    renderedAlbums.set(albumId, [...(renderedAlbums.get(albumId) ?? []), virtualRow]);
  });

  return (
    <Listbox.Root
      items={tracksByAlbum}
      {...props}
      onItemHighlighted={(_, eventDetails) => {
        // An item that's already rendered scrolls into view on its own when it receives focus.
        const row = rowOfTrack[eventDetails.index];
        const isRendered = virtualizer.getVirtualItems().some(({ index }) => index === row);
        if (eventDetails.index !== -1 && !isRendered) {
          virtualizer.scrollToIndex(row);
        }
      }}
    >
      <div className={listboxClasses.Panel}>
        <div className={listboxClasses.Header}>
          <Listbox.Label className={listboxClasses.Label}>Nested, virtualized</Listbox.Label>
        </div>
        <Listbox.List
          ref={listRef}
          className={clsx(listboxClasses.List, listboxClasses.VirtualList)}
        >
          <div
            role="presentation"
            className={listboxClasses.Content}
            style={{ blockSize: virtualizer.getTotalSize() }}
          >
            {Array.from(renderedAlbums, ([albumId, virtualRows]) => {
              const album = albumsById.get(albumId)!;
              return (
                <Listbox.Group key={albumId} aria-label={album.title}>
                  {virtualRows.map((virtualRow) => {
                    const { track } = rows[virtualRow.index];
                    const style = { transform: `translateY(${virtualRow.start}px)` };
                    if (!track) {
                      return (
                        <Listbox.GroupLabel
                          key={albumId}
                          className={clsx(listboxClasses.GroupLabel, listboxClasses.Row)}
                          style={style}
                        >
                          {album.title}
                        </Listbox.GroupLabel>
                      );
                    }
                    return (
                      <TrackItem
                        key={track.id}
                        track={track}
                        onFocus={() => keepRowRendered(virtualRow.index)}
                        className={listboxClasses.Row}
                        style={style}
                      />
                    );
                  })}
                </Listbox.Group>
              );
            })}
          </div>
        </Listbox.List>
      </div>
    </Listbox.Root>
  );
}
