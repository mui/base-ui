'use client';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import classes from '../listbox-examples.module.css';

type Entry = Folder | SampleFile;

interface Folder {
  name: string;
  items: Entry[];
}

interface SampleFile {
  name: string;
  size: string;
  colors?: [string, string, string, string];
}

const landscapes: Folder = {
  name: 'Landscapes',
  items: [
    { name: 'Alpine lake.svg', size: '4 KB', colors: ['#b5dded', '#ffedb9', '#6398b3', '#225066'] },
    { name: 'Blue hour.svg', size: '3 KB', colors: ['#9694c7', '#ffeade', '#565b94', '#282c54'] },
    {
      name: 'Golden coast.svg',
      size: '5 KB',
      colors: ['#ffcc89', '#fff0bd', '#d47a58', '#7c4148'],
    },
    { name: 'Pine valley.svg', size: '4 KB', colors: ['#b4d7cb', '#fff5cb', '#599283', '#174e4c'] },
    { name: 'Print notes.txt', size: '840 bytes' },
  ],
};

const pictures: Folder = {
  name: 'Pictures',
  items: [
    landscapes,
    {
      name: 'Posters',
      items: [
        { name: 'Film festival.pdf', size: '2.1 MB' },
        { name: 'Open studio.pdf', size: '960 KB' },
      ],
    },
    { name: 'Prints.zip', size: '12 MB' },
  ],
};

const home: Folder = {
  name: 'Home',
  items: [
    {
      name: 'Desktop',
      items: [
        { name: 'Ideas.txt', size: '2 KB' },
        { name: 'To-do.txt', size: '220 bytes' },
      ],
    },
    {
      name: 'Documents',
      items: [
        {
          name: 'Studio',
          items: [
            {
              name: 'Branding',
              items: [
                { name: 'Guidelines.pdf', size: '2.4 MB' },
                { name: 'Logo.svg', size: '8 KB' },
                { name: 'Palette.txt', size: '120 bytes' },
              ],
            },
            { name: 'Brief.pdf', size: '480 KB' },
            { name: 'Schedule.csv', size: '12 KB' },
          ],
        },
        { name: 'Inventory.csv', size: '96 KB' },
        { name: 'Reading list.txt', size: '3 KB' },
      ],
    },
    {
      name: 'Downloads',
      items: [
        { name: 'Fonts.zip', size: '3.2 MB' },
        { name: 'Receipt.pdf', size: '78 KB' },
      ],
    },
    {
      name: 'Music',
      items: [
        { name: 'Field recording.wav', size: '18 MB' },
        { name: 'Piano demo.m4a', size: '5 MB' },
      ],
    },
    pictures,
  ],
};

export function FilePicker() {
  // Each level except the last holds one folder. The last can hold any selection.
  const [path, setPath] = React.useState<Entry[][]>([
    [pictures],
    [landscapes],
    [landscapes.items[0]],
  ]);
  const [chosen, setChosen] = React.useState(false);
  const columns = React.useRef<Array<HTMLDivElement | null>>([]);
  const pendingColumn = React.useRef<{ index: number; focus: boolean } | null>(null);
  const selected = path.at(-1) ?? [];
  const canChoose = selected.length > 0 && selected.every((entry) => 'size' in entry);
  const parents = [home, ...path.slice(0, -1).map(([entry]) => entry)];
  const folders = parents.filter((entry) => 'items' in entry);
  if (selected.length === 1 && 'items' in selected[0]) {
    folders.push(selected[0]);
  }
  const summary = `${selected.length} ${canChoose ? 'files' : 'items'}`;

  // Wait for the new columns to render before revealing them or transferring focus.
  useIsoLayoutEffect(() => {
    const pending = pendingColumn.current;
    if (pending) {
      pendingColumn.current = null;
      const column = columns.current[pending.index];
      if (pending.focus) {
        column?.focus({ preventScroll: true });
      }
      column?.scrollIntoView({ block: 'nearest', inline: 'start' });
    }
  }, [path]);

  function navigate(index: number, levels: Entry[][], focusIndex?: number) {
    pendingColumn.current = { index: focusIndex ?? index, focus: focusIndex !== undefined };
    setPath([...path.slice(0, index), ...levels]);
    setChosen(false);
  }

  function handleKeyDown(event: React.KeyboardEvent, index: number, entry: Entry) {
    if (hasModifier(event)) {
      return;
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      navigate(index, [], index - 1);
    } else if (event.key === 'ArrowRight' && 'items' in entry) {
      event.preventDefault();
      const children = path[index]?.[0] === entry ? path[index + 1] : undefined;
      navigate(index, [[entry], children ?? entry.items.slice(0, 1)], index + 1);
    } else if (event.key === 'Enter' && 'size' in entry) {
      event.preventDefault();
      if (!canChoose || !selected.includes(entry)) {
        navigate(index, [[entry]]);
      }
      setChosen(true);
    }
  }

  function renderColumn(folder: Folder, index: number) {
    return (
      <Listbox.Root
        key={folder.name}
        multiple="opt-in"
        activateOnFocus
        highlightItemOnHover={false}
        value={path[index] ?? []}
        onValueChange={(entries) => navigate(index, entries.length ? [entries] : [])}
      >
        <Listbox.List
          ref={(element) => {
            columns.current[index] = element;
          }}
          aria-label={folder.name}
          className={`${classes.List} ${classes.FileColumn}`}
        >
          {folder.items.map((entry) => (
            <Listbox.Item
              key={entry.name}
              value={entry}
              label={entry.name}
              aria-label={'items' in entry ? `${entry.name}, folder` : entry.name}
              className={`${classes.Item} ${classes.FileItem}`}
              onKeyDown={(event) => handleKeyDown(event, index, entry)}
              onDoubleClick={(event) => {
                if (!hasModifier(event) && selected.includes(entry) && canChoose) {
                  setChosen(true);
                }
              }}
            >
              <FileIcon entry={entry} />
              <span>{entry.name}</span>
              {'items' in entry && (
                <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
                  <path d="m4 2 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              )}
            </Listbox.Item>
          ))}
        </Listbox.List>
      </Listbox.Root>
    );
  }

  return (
    <React.Fragment>
      <div className={classes.FileColumns}>
        {folders.map(renderColumn)}
        {(canChoose || selected.length > 1) && (
          <div className={classes.FilePreview}>
            {selected.length === 1 && 'size' in selected[0] && (
              <React.Fragment>
                <FileIcon entry={selected[0]} />
                <strong>{selected[0].name}</strong>
                <span>{selected[0].size}</span>
              </React.Fragment>
            )}
            {selected.length > 1 && (
              <React.Fragment>
                <div className={classes.FileStack}>
                  {selected.slice(0, 3).map((entry) => (
                    <FileIcon key={entry.name} entry={entry} />
                  ))}
                </div>
                <strong>{summary}</strong>
                <span>{canChoose ? 'Selected' : 'Select files only'}</span>
              </React.Fragment>
            )}
          </div>
        )}
      </div>
      <div className={classes.StatusBar}>
        <output className={classes.FilePath}>
          <span>{chosen ? 'Chosen' : parents.map((folder) => folder.name).join(' / ')}</span>
          {selected.length > 0 && (chosen ? ' · ' : ' / ')}
          {selected.length === 1 && selected[0].name}
          {selected.length > 1 && summary}
        </output>
        <button
          type="button"
          className={classes.Button}
          disabled={!canChoose}
          onClick={() => {
            if (chosen) {
              navigate(path.length - 1, [], path.length - 1);
            } else {
              setChosen(true);
            }
          }}
        >
          {chosen ? 'Clear' : 'Choose'}
        </button>
      </div>
    </React.Fragment>
  );
}

function hasModifier(event: React.KeyboardEvent | React.MouseEvent) {
  return event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
}

function FileIcon({ entry }: { entry: Entry }) {
  if ('items' in entry) {
    return (
      <svg aria-hidden="true" width="18" height="16" viewBox="0 0 18 16">
        <path fill="#2685c6" d="M0 3a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8H0Z" />
        <rect y="5" width="18" height="10" rx="2" fill="#6bc8fa" />
      </svg>
    );
  }
  if (entry.colors) {
    const [sky, sun, ridge, shore] = entry.colors;
    return (
      <svg aria-hidden="true" width="18" height="16" viewBox="0 0 160 112">
        <rect width="160" height="112" fill={sky} />
        <circle cx="106" cy="37" r="20" fill={sun} />
        <path d="M0 62 45 25 78 52 92 44 117 61 160 36V112H0Z" fill={ridge} />
        <path d="M0 47 28 54 74 75 119 61 160 44V112H0Z" fill={shore} />
        <path d="M0 80H160L93 92 118 95 50 112H0Z" fill={sky} />
        <path d="M75 85H123M42 92H77M18 98H66" stroke={sun} strokeWidth="2" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" width="18" height="16" viewBox="0 0 18 16">
      <path d="M3.5.5h7l4 4v11h-11Z" fill="white" stroke="#888" />
      <path d="M10.5.5v4h4m-9 3h7m-7 3h7" stroke="#888" fill="none" />
    </svg>
  );
}
