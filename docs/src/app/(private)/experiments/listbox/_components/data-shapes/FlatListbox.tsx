'use client';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import listboxClasses from '../../listbox.module.css';
import { flatTracks } from './data';
import { TrackItem } from './TrackItem';
import type { DemoProps } from './DemoProps';

// Flat data without groups. Every track is rendered, so the items describe the list themselves.
export function FlatListbox(props: DemoProps) {
  return (
    <Listbox.Root {...props}>
      <div className={listboxClasses.Panel}>
        <div className={listboxClasses.Header}>
          <Listbox.Label className={listboxClasses.Label}>Flat</Listbox.Label>
        </div>
        <Listbox.List className={listboxClasses.List}>
          {flatTracks.map((track) => (
            <TrackItem key={track.id} track={track} disabled={track.explicit} />
          ))}
        </Listbox.List>
      </div>
    </Listbox.Root>
  );
}
