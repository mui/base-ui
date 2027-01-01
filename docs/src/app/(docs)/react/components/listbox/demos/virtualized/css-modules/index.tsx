'use client';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import type { ListboxItemGroup } from '@base-ui/react/listbox';
import { Virtualizer } from '@base-ui/react/virtualizer';
import styles from './index.module.css';

export default function ExampleListboxVirtualized() {
  return (
    <Listbox.Root items={items}>
      <div className={styles.Panel}>
        <div className={styles.Header}>
          <Listbox.Label className={styles.Label}>Tracks</Listbox.Label>
        </div>
        <Listbox.List className={styles.List}>
          <Virtualizer
            className={styles.Scroller}
            getItemKey={(track: Track) => track.id}
            getGroupKey={(album: AlbumTracks) => album.key}
            renderGroupHeader={(album: AlbumTracks) => (
              <Listbox.GroupLabel className={styles.GroupLabel}>{album.key}</Listbox.GroupLabel>
            )}
          >
            {(track) => (
              <Listbox.Item value={track.id} className={styles.Item}>
                <Listbox.ItemIndicator className={styles.ItemIndicator}>
                  <CheckIcon />
                </Listbox.ItemIndicator>
                <span className={styles.ItemText}>{track.title}</span>
              </Listbox.Item>
            )}
          </Virtualizer>
        </Listbox.List>
      </div>
    </Listbox.Root>
  );
}

function CheckIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      {...props}
      style={{ display: 'block', ...props.style }}
    >
      <path d="m2.5 8.5 4 4 7-9" />
    </svg>
  );
}

interface Track {
  id: number;
  title: string;
  album: string;
}

type AlbumTracks = ListboxItemGroup<Track, string>;

const tracks: Track[] = Array.from({ length: 3000 }, (_, index) => {
  const id = index + 1;
  const albumNumber = Math.floor(index / 30) + 1;
  return {
    id,
    title: `Track ${String(id).padStart(4, '0')}`,
    album: `Album ${String(albumNumber).padStart(3, '0')}`,
  };
});

// Every track, including those that aren't rendered, so keyboard navigation, typeahead and
// selection reach them all.
const items = Listbox.createItems(tracks, {
  getValue: (track) => track.id,
  getLabel: (track) => track.title,
  // For the demo, every tenth track is disabled.
  isDisabled: (track) => track.id % 10 === 0,
}).groupBy((track) => track.album);
