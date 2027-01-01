'use client';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import listboxClasses from '../../listbox.module.css';
import { albumRows, trackRows } from './data';
import { TrackItem } from './TrackItem';
import type { DemoProps } from './DemoProps';

// Flat rows that refer to their group. Every track is rendered, so the application joins each
// album with its rows itself and renders them by album.
const albums = albumRows.map((album) => ({
  ...album,
  tracks: trackRows.filter((track) => track.albumId === album.id),
}));

export function FlatWithGroupsListbox(props: DemoProps) {
  return (
    <Listbox.Root {...props}>
      <div className={listboxClasses.Panel}>
        <div className={listboxClasses.Header}>
          <Listbox.Label className={listboxClasses.Label}>Flat with groups</Listbox.Label>
        </div>
        <Listbox.List className={listboxClasses.List}>
          {albums.map((album) => (
            <Listbox.Group key={album.id}>
              <Listbox.GroupLabel className={listboxClasses.GroupLabel}>
                {album.title}
              </Listbox.GroupLabel>
              {album.tracks.map((track) => (
                <TrackItem key={track.id} track={track} disabled={track.explicit} />
              ))}
            </Listbox.Group>
          ))}
        </Listbox.List>
      </div>
    </Listbox.Root>
  );
}
