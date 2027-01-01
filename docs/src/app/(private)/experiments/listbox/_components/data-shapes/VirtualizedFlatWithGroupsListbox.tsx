'use client';
import clsx from 'clsx';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import type { ListboxItemGroup } from '@base-ui/react/listbox';
import { Virtualizer } from '@base-ui/react/virtualizer';
import listboxClasses from '../../listbox.module.css';
import { manyAlbumRows, manyTrackRows } from './data';
import type { TrackWithAlbum } from './data';
import { TrackItem } from './TrackItem';
import type { DemoProps } from './DemoProps';

// Flat rows that refer to their group, passed as they are. The rows are grouped by the album's
// ID, and the application looks the album up to render its title.
const albumsById = new Map(manyAlbumRows.map((album) => [album.id, album]));

const tracksByAlbum = Listbox.createItems(manyTrackRows, {
  getValue: (track) => track.id,
  getLabel: (track) => track.title,
  isDisabled: (track) => track.explicit,
}).groupBy((track) => track.albumId);

type TrackGroup = ListboxItemGroup<TrackWithAlbum, string>;

export function VirtualizedFlatWithGroupsListbox(props: DemoProps) {
  return (
    <Listbox.Root items={tracksByAlbum} {...props}>
      <div className={listboxClasses.Panel}>
        <div className={listboxClasses.Header}>
          <Listbox.Label className={listboxClasses.Label}>
            Flat with groups, virtualized
          </Listbox.Label>
        </div>
        <Listbox.List className={clsx(listboxClasses.List, listboxClasses.VirtualList)}>
          <Virtualizer
            className={listboxClasses.Scroller}
            getItemKey={(track: TrackWithAlbum) => track.id}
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
