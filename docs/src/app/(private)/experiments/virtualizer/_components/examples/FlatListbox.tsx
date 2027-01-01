'use client';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { Virtualizer } from '@base-ui/react/virtualizer';
import { tracks } from './data';
import type { Track } from './data';
import { CheckIcon } from './CheckIcon';
import classes from './examples.module.css';

const items = Listbox.createItems(tracks, {
  getValue: (track) => track.id,
  getLabel: (track) => track.title,
  isDisabled: (track) => track.unavailable,
});

export function FlatListbox() {
  return (
    <Listbox.Root items={items}>
      <Listbox.Label className={classes.Label}>Track</Listbox.Label>
      <Listbox.List className={classes.List}>
        <Virtualizer getItemKey={(track: Track) => track.id} className={classes.Scroller}>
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
