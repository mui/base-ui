'use client';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';

const songs = [
  { title: 'Billie Jean', value: 'billie-jean' },
  { title: 'Dancing Queen', value: 'dancing-queen' },
  { title: 'Hotel California', value: 'hotel-california' },
  { title: 'Heroes', value: 'heroes' },
  { title: 'Superstition', value: 'superstition' },
  { title: 'Respect', value: 'respect' },
  { title: 'Blue Monday', value: 'blue-monday' },
  { title: 'Around the World', value: 'around-the-world' },
];

export default function ExampleListbox() {
  return (
    <Listbox.Root defaultValue="billie-jean">
      <div className="w-64 border border-neutral-950 bg-white text-neutral-950 dark:border-white dark:bg-neutral-950 dark:text-white has-[[role=listbox]:focus-visible]:outline-2 has-[[role=listbox]:focus-visible]:-outline-offset-1 has-[[role=listbox]:focus-visible]:outline-neutral-950 dark:has-[[role=listbox]:focus-visible]:outline-white">
        <div className="border-b border-neutral-200 px-3.5 py-3 dark:border-neutral-800">
          <Listbox.Label className="cursor-default text-sm font-bold">Playlist</Listbox.Label>
        </div>
        <Listbox.List className="max-h-72 overflow-y-auto outline-hidden">
          {songs.map((song) => (
            <Listbox.Item
              key={song.value}
              value={song.value}
              className="grid cursor-default grid-cols-[1rem_1fr] items-center gap-3 px-3.5 py-1.5 text-sm outline-0 select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-950 dark:focus-visible:outline-white hover:bg-neutral-100 dark:hover:bg-neutral-800 data-highlighted:[&:not(:focus-visible,:hover)]:outline-1 data-highlighted:[&:not(:focus-visible,:hover)]:-outline-offset-1 data-highlighted:[&:not(:focus-visible,:hover)]:outline-neutral-400 data-disabled:text-neutral-500 dark:data-disabled:text-neutral-400"
            >
              <Listbox.ItemIndicator className="col-start-1">
                <CheckIcon />
              </Listbox.ItemIndicator>
              <span className="col-start-2">{song.title}</span>
            </Listbox.Item>
          ))}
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
