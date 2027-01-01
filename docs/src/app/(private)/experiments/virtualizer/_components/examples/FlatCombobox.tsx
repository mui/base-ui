'use client';
import { Combobox } from '@base-ui/react/combobox';
import { Virtualizer } from '@base-ui/react/virtualizer';
import comboboxClasses from '../../../combobox/combobox.module.css';
import { tracks } from './data';
import type { Track } from './data';
import { CheckIcon } from './CheckIcon';

const items = Combobox.createItems(tracks, {
  getValue: (track) => track.id,
  getLabel: (track) => track.title,
  isDisabled: (track) => track.unavailable,
});

export function FlatCombobox() {
  return (
    <Combobox.Root items={items}>
      <label className={comboboxClasses.Field}>
        Track
        <Combobox.Input placeholder="e.g. Silver Rain" className={comboboxClasses.Input} />
      </label>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={4} className={comboboxClasses.Positioner}>
          <Combobox.Popup className={comboboxClasses.Popup}>
            <Combobox.Empty className={comboboxClasses.Empty}>No tracks found.</Combobox.Empty>
            <Combobox.List>
              <Virtualizer getItemKey={(track: Track) => track.id} className={comboboxClasses.List}>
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
