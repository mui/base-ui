'use client';
import { Select } from '@base-ui/react/select';
import { Virtualizer } from '@base-ui/react/virtualizer';
import { albums } from './data';
import type { Album, Track } from './data';
import { CheckIcon } from './CheckIcon';
import classes from './examples.module.css';
import selectClasses from './select.module.css';

export function GroupedSelect() {
  return (
    <Select.Root
      items={albums}
      itemToStringLabel={(track: Track) => track.title}
      isItemDisabled={(track) => track.unavailable}
    >
      <Select.Label className={selectClasses.Label}>Track by album</Select.Label>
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
                getGroupKey={(album: Album) => album.title}
                renderGroupHeader={(album: Album) => (
                  <Select.GroupLabel className={classes.GroupHeader}>
                    {album.title}
                  </Select.GroupLabel>
                )}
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
