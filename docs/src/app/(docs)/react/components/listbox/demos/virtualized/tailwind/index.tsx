'use client';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import type { ListboxItemGroup } from '@base-ui/react/listbox';
import { Virtualizer } from '@base-ui/react/virtualizer';

export default function ExampleListboxVirtualized() {
  return (
    <Listbox.Root items={items}>
      <div className="w-64 border border-neutral-950 bg-white text-neutral-950 dark:border-white dark:bg-neutral-950 dark:text-white has-[[role=listbox]:focus-visible]:outline-2 has-[[role=listbox]:focus-visible]:-outline-offset-1 has-[[role=listbox]:focus-visible]:outline-neutral-950 dark:has-[[role=listbox]:focus-visible]:outline-white">
        <div className="border-b border-neutral-200 px-3.5 py-3 dark:border-neutral-800">
          <Listbox.Label className="cursor-default text-sm font-bold">Tracks</Listbox.Label>
        </div>
        <Listbox.List className="outline-hidden">
          <Virtualizer
            className="h-80 overflow-y-auto"
            getItemKey={(track: Track) => track.id}
            getGroupKey={(album: AlbumTracks) => album.key}
            renderGroupHeader={(album: AlbumTracks) => (
              <Listbox.GroupLabel className="flex h-8 items-center border-b border-neutral-200 px-3.5 text-xs leading-4 font-bold tracking-wider uppercase select-none dark:border-neutral-800">
                {album.key}
              </Listbox.GroupLabel>
            )}
          >
            {(track) => (
              <Listbox.Item
                value={track.id}
                className="grid h-8 cursor-default grid-cols-[1rem_1fr] items-center gap-3 px-3.5 text-sm outline-0 select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-950 dark:focus-visible:outline-white data-highlighted:bg-neutral-100 dark:data-highlighted:bg-neutral-800 data-disabled:text-neutral-500 dark:data-disabled:text-neutral-400"
              >
                <Listbox.ItemIndicator className="col-start-1">
                  <CheckIcon />
                </Listbox.ItemIndicator>
                <span className="col-start-2">{track.title}</span>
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
