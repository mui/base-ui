'use client';
import { Select } from '@base-ui/react/select';
import { Virtualizer } from '@base-ui/react/virtualizer';
import { tracks } from './data';
import type { Track } from './data';
import { CheckIcon } from './CheckIcon';
import selectClasses from './select.module.css';

export function FlatSelect() {
  return (
    <Select.Root
      items={tracks}
      itemToStringLabel={(track: Track) => track.title}
      isItemDisabled={(track) => track.unavailable}
    >
      <Select.Label className={selectClasses.Label}>Track</Select.Label>
      <Select.Trigger className={selectClasses.Trigger}>
        <Select.Value placeholder="Select a track" />
        <Select.Icon>▾</Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner sideOffset={4} className={selectClasses.Positioner}>
          <Select.Popup className={selectClasses.Popup}>
            <Select.List>
              <Virtualizer
                getItemKey={(track: Track) => track.id}
                className={selectClasses.Scroller}
              >
                {(track) => (
                  <Select.Item value={track} className={selectClasses.Item}>
                    <Select.ItemText>{track.title}</Select.ItemText>
                    <Select.ItemIndicator>
                      <CheckIcon />
                    </Select.ItemIndicator>
                  </Select.Item>
                )}
              </Virtualizer>
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
