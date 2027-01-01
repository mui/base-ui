'use client';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import type { ListboxItemGroup } from '@base-ui/react/listbox';
import { Virtualizer } from '@base-ui/react/virtualizer';
import { tracks } from './data';
import type { Track } from './data';
import { CheckIcon } from './CheckIcon';
import classes from './examples.module.css';

const items = Listbox.createItems(tracks, {
  getValue: (track) => track.id,
  getLabel: (track) => track.title,
  isDisabled: (track) => track.unavailable,
}).groupBy((track) => track.album);

type AlbumGroup = ListboxItemGroup<Track, string>;

export function GroupedListbox() {
  return (
    <Listbox.Root items={items}>
      <Listbox.Label className={classes.Label}>Track by album</Listbox.Label>
      <Listbox.List className={classes.List}>
        <Virtualizer
          getItemKey={(track: Track) => track.id}
          getGroupKey={(album: AlbumGroup) => album.key}
          renderGroupHeader={(album: AlbumGroup) => (
            <Listbox.GroupLabel className={classes.GroupHeader}>{album.key}</Listbox.GroupLabel>
          )}
          className={classes.Scroller}
        >
          {(track) => (
            <Listbox.Item value={track.id} className={classes.Item}>
              {track.title}
              <Listbox.ItemIndicator>
                <CheckIcon />
              </Listbox.ItemIndicator>
            </Listbox.Item>
          )}
        </Virtualizer>
      </Listbox.List>
    </Listbox.Root>
  );
}
