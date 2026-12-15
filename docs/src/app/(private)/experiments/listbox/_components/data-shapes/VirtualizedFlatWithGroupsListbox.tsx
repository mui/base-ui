'use client';
import type { VirtualItem } from '@tanstack/react-virtual';
import clsx from 'clsx';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import listboxClasses from '../../listbox.module.css';
import { manyAlbumRows, manyTrackRows } from './data';
import type { AlbumWithTracks, Track } from './data';
import { TrackItem } from './TrackItem';
import { useRowVirtualizer } from './useRowVirtualizer';
import type { DemoProps } from './DemoProps';

// Flat rows that refer to their group. This API takes groups that hold their items, so the
// application nests the rows first.
const albums: AlbumWithTracks[] = manyAlbumRows.map((album) => ({
  ...album,
  tracks: manyTrackRows.filter((track) => track.albumId === album.id),
}));

const tracksByAlbum = Listbox.createItems(albums)
  .withGroups({ getChildren: (album) => album.tracks })
  .withMetadata({
    getValue: (track) => track.id,
    getLabel: (track) => track.title,
    isDisabled: (track) => track.explicit,
  });

// The virtualizer lays out one row per album label and one per track.
const rows: { album: AlbumWithTracks; track: Track | null }[] = albums.flatMap((album) => [
  { album, track: null },
  ...album.tracks.map((track) => ({ album, track })),
]);

// The row of each track, by its position in the collection.
const rowOfTrack = rows.flatMap((row, index) => (row.track ? [index] : []));

export function VirtualizedFlatWithGroupsListbox(props: DemoProps) {
  const { listRef, virtualizer, keepRowRendered } = useRowVirtualizer(rows.length);

  // Collect the rendered rows of each album, so that its items are inside its group.
  const renderedAlbums = new Map<AlbumWithTracks, VirtualItem[]>();
  virtualizer.getVirtualItems().forEach((row) => {
    const { album } = rows[row.index];
    renderedAlbums.set(album, [...(renderedAlbums.get(album) ?? []), row]);
  });

  return (
    <Listbox.Root
      items={tracksByAlbum}
      {...props}
      onItemHighlighted={(_, eventDetails) => {
        // Scroll the item the keyboard moved to into view.
        if (eventDetails.reason !== 'pointer' && eventDetails.index !== -1) {
          virtualizer.scrollToIndex(rowOfTrack[eventDetails.index]);
        }
      }}
    >
      <div className={listboxClasses.Panel}>
        <div className={listboxClasses.Header}>
          <Listbox.Label className={listboxClasses.Label}>
            Flat with groups, virtualized
          </Listbox.Label>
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
            {Array.from(renderedAlbums, ([album, albumRows]) => (
              <Listbox.Group key={album.id} aria-label={album.title}>
                {albumRows.map((row) => {
                  const { track } = rows[row.index];
                  const style = { transform: `translateY(${row.start}px)` };
                  if (!track) {
                    return (
                      <Listbox.GroupLabel
                        key={album.id}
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
                      onFocus={() => keepRowRendered(row.index)}
                      aria-setsize={album.tracks.length}
                      aria-posinset={album.tracks.indexOf(track) + 1}
                      className={listboxClasses.Row}
                      style={style}
                    />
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
