'use client';
import clsx from 'clsx';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { Virtualizer } from '@base-ui/react/virtualizer';
import listboxClasses from '../../listbox.module.css';
import { manyFlatTracks } from './data';
import type { Track } from './data';
import { TrackItem } from './TrackItem';
import type { DemoProps } from './DemoProps';

// Flat data without groups. The list renders only the tracks in view, so the listbox needs the
// collection to know the rest.
const tracks = Listbox.createItems(manyFlatTracks, {
  getValue: (track) => track.id,
  getLabel: (track) => track.title,
  isDisabled: (track) => track.explicit,
});

export function VirtualizedFlatListbox(props: DemoProps) {
  return (
    <Listbox.Root items={tracks} {...props}>
      <div className={listboxClasses.Panel}>
        <div className={listboxClasses.Header}>
          <Listbox.Label className={listboxClasses.Label}>Flat, virtualized</Listbox.Label>
        </div>
        <Listbox.List className={clsx(listboxClasses.List, listboxClasses.VirtualList)}>
          <Virtualizer className={listboxClasses.Scroller} getItemKey={(track: Track) => track.id}>
            {(track) => <TrackItem track={track} />}
          </Virtualizer>
        </Listbox.List>
      </div>
    </Listbox.Root>
  );
}
