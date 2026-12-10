'use client';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import styles from './index.module.css';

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
      <div className={styles.Panel}>
        <div className={styles.Header}>
          <Listbox.Label className={styles.Label}>Playlist</Listbox.Label>
        </div>
        <Listbox.List className={styles.List}>
          {songs.map((song) => (
            <Listbox.Item key={song.value} value={song.value} className={styles.Item}>
              <Listbox.ItemIndicator className={styles.ItemIndicator}>
                <CheckIcon />
              </Listbox.ItemIndicator>
              <span className={styles.ItemText}>{song.title}</span>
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
