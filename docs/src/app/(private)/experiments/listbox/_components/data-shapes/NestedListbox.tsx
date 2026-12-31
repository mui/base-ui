'use client';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import listboxClasses from '../../listbox.module.css';
import { nestedAlbums } from './data';
import { TrackItem } from './TrackItem';
import type { DemoProps } from './DemoProps';

// Nested data. Every track is rendered, straight from the albums.
export function NestedListbox(props: DemoProps) {
  return (
    <Listbox.Root {...props}>
      <div className={listboxClasses.Panel}>
        <div className={listboxClasses.Header}>
          <Listbox.Label className={listboxClasses.Label}>Nested</Listbox.Label>
        </div>
        <Listbox.List className={listboxClasses.List}>
          {nestedAlbums.map((album) => (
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
