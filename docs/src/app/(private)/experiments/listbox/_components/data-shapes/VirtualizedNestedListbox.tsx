'use client';
import clsx from 'clsx';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import type { ListboxItemGroup } from '@base-ui/react/listbox';
import { Virtualizer } from '@base-ui/react/virtualizer';
import listboxClasses from '../../listbox.module.css';
import { manyNestedAlbums } from './data';
import type { Track } from './data';
import { TrackItem } from './TrackItem';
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

type TrackGroup = ListboxItemGroup<Track, string>;

export function VirtualizedNestedListbox(props: DemoProps) {
  return (
    <Listbox.Root items={tracksByAlbum} {...props}>
      <div className={listboxClasses.Panel}>
        <div className={listboxClasses.Header}>
          <Listbox.Label className={listboxClasses.Label}>Nested, virtualized</Listbox.Label>
        </div>
        <Listbox.List className={clsx(listboxClasses.List, listboxClasses.VirtualList)}>
          <Virtualizer
            className={listboxClasses.Scroller}
            getItemKey={(track: Track) => track.id}
            getGroupKey={(group: TrackGroup) => group.key}
            renderGroupHeader={(group: TrackGroup) => (
              <Listbox.GroupLabel className={listboxClasses.GroupLabel}>
                {albumsById.get(group.key)!.title}
              </Listbox.GroupLabel>
            )}
          >
            {(track) => <TrackItem track={track} />}
          </Virtualizer>
        </Listbox.List>
      </div>
    </Listbox.Root>
  );
}
