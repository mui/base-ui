'use client';
import { Combobox } from '@base-ui/react/combobox';
import { Virtualizer } from '@base-ui/react/virtualizer';
import comboboxClasses from '../../../combobox/combobox.module.css';
import { albums } from './data';
import type { Album, Track } from './data';
import { CheckIcon } from './CheckIcon';
import classes from './examples.module.css';

const items = Combobox.createItems(albums, {
  getValue: (track) => track.id,
  getLabel: (track) => track.title,
  isDisabled: (track) => track.unavailable,
});

export function GroupedCombobox() {
  return (
    <Combobox.Root items={items}>
      <label className={comboboxClasses.Field}>
        Track by album
        <Combobox.Input placeholder="e.g. Silver Rain" className={comboboxClasses.Input} />
      </label>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={4} className={comboboxClasses.Positioner}>
          <Combobox.Popup className={comboboxClasses.Popup}>
            <Combobox.Empty className={comboboxClasses.Empty}>No tracks found.</Combobox.Empty>
            <Combobox.List>
              <Virtualizer
                getItemKey={(track: Track) => track.id}
                getGroupKey={(album: Album) => album.title}
                renderGroupHeader={(album: Album) => (
                  <Combobox.GroupLabel className={classes.GroupHeader}>
                    {album.title}
                  </Combobox.GroupLabel>
                )}
                className={comboboxClasses.List}
              >
                {(track) => (
                  <Combobox.Item value={track.id} className={comboboxClasses.Item}>
                    <Combobox.ItemIndicator className={comboboxClasses.ItemIndicator}>
                      <CheckIcon />
                    </Combobox.ItemIndicator>
                    <span className={comboboxClasses.ItemText}>{track.title}</span>
                  </Combobox.Item>
                )}
              </Virtualizer>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
