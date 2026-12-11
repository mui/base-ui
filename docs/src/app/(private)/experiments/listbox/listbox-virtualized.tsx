'use client';
import * as React from 'react';
import clsx from 'clsx';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual';
import type { Range, VirtualItem } from '@tanstack/react-virtual';
import type { SettingsMetadata } from '../_components/SettingsPanel';
import { useExperimentSettings } from '../_components/SettingsPanel';
import { ValueControls } from './_components/ValueControls';
import classes from './listbox.module.css';

interface Track {
  id: number;
  title: string;
}

interface Album {
  title: string;
  tracks: Track[];
}

interface Row {
  album: Album | null;
  track: Track | null;
}

const albums: Album[] = Array.from({ length: 100 }, (_, albumIndex) => ({
  title: `Album ${String(albumIndex + 1).padStart(3, '0')}`,
  tracks: Array.from({ length: 30 }, (__, trackIndex) => {
    const id = albumIndex * 30 + trackIndex + 1;
    return { id, title: `Track ${String(id).padStart(4, '0')}` };
  }),
}));

const tracks = albums.flatMap((album) => album.tracks);

const itemOptions = {
  getValue: (track: Track) => track.id,
  getLabel: (track: Track) => track.title,
  isDisabled: (track: Track) => track.id % 10 === 0,
};

const flatItems = Listbox.createItems(tracks, itemOptions);
// The data is nested, and `getGroup` reads an item's group, so each track needs a way to its album.
const albumOfTrack = new Map(
  albums.flatMap((album) => album.tracks.map((track) => [track, album] as const)),
);
const groupedItems = Listbox.createItems(tracks, {
  ...itemOptions,
  getGroup: (track) => albumOfTrack.get(track)!,
});

// The virtualizer lays out one row per track, and with groups one per album label too.
const flatRows: Row[] = tracks.map((track) => ({ album: null, track }));
const groupedRows: Row[] = albums.flatMap((album) => [
  { album, track: null },
  ...album.tracks.map((track) => ({ album, track })),
]);

// The row of each track, by its position in the items.
const groupedTrackRows = groupedRows.flatMap((row, index) => (row.track ? [index] : []));

const ITEM_SIZE = 32;
const MULTIPLE = { single: false, multiple: true, 'opt-in': 'opt-in' } as const;

export default function ListboxVirtualizedExperiment() {
  const { settings } = useExperimentSettings<Settings>();

  // The virtualizer measures along one axis and the value changes shape with the selection
  // mode, so each combination starts from scratch.
  return (
    <VirtualizedListbox
      key={`${settings.orientation}-${settings.grouped}-${settings.multiple}`}
      settings={settings}
    />
  );
}

function VirtualizedListbox({ settings }: { settings: Settings }) {
  const { grouped, orientation } = settings;
  const horizontal = orientation === 'horizontal';
  const rows = grouped ? groupedRows : flatRows;

  const listRef = React.useRef<HTMLDivElement>(null);
  const [focusedRow, setFocusedRow] = React.useState(-1);
  const multiple = settings.multiple !== 'single';
  const [value, setValue] = React.useState<number | number[] | null>(multiple ? [] : null);

  // Keep the focused item rendered, so it keeps focus when the list scrolls away from it.
  const rangeExtractor = React.useCallback(
    (range: Range) => {
      const indexes = defaultRangeExtractor(range);
      if (focusedRow === -1 || indexes.includes(focusedRow)) {
        return indexes;
      }
      return [...indexes, focusedRow].sort((a, b) => a - b);
    },
    [focusedRow],
  );

  const virtualizer = useVirtualizer({
    count: rows.length,
    horizontal,
    getScrollElement: () => listRef.current,
    estimateSize: () => ITEM_SIZE,
    overscan: 5,
    rangeExtractor,
  });

  function getRowStyle(virtualRow: VirtualItem): React.CSSProperties {
    return {
      transform: horizontal
        ? `translateX(${virtualRow.start}px)`
        : `translateY(${virtualRow.start}px)`,
    };
  }

  function renderTrack(virtualRow: VirtualItem, track: Track, setSize: number, position: number) {
    return (
      <Listbox.Item
        key={virtualRow.key}
        value={track.id}
        onFocus={() => setFocusedRow(virtualRow.index)}
        aria-setsize={setSize}
        aria-posinset={position}
        className={clsx(classes.Item, classes.Row)}
        style={getRowStyle(virtualRow)}
      >
        <Listbox.ItemIndicator className={classes.ItemIndicator}>
          <CheckIcon />
        </Listbox.ItemIndicator>
        <span className={classes.ItemText}>{track.title}</span>
      </Listbox.Item>
    );
  }

  // Collect the rendered rows of each album, so that its items are inside its group.
  const renderedAlbums = new Map<Album, VirtualItem[]>();
  if (grouped) {
    virtualizer.getVirtualItems().forEach((virtualRow) => {
      const album = rows[virtualRow.index].album!;
      renderedAlbums.set(album, [...(renderedAlbums.get(album) ?? []), virtualRow]);
    });
  }

  return (
    <div className={classes.Root}>
      <h1>Virtualized listbox</h1>
      <Listbox.Root
        items={grouped ? groupedItems : flatItems}
        multiple={MULTIPLE[settings.multiple]}
        value={value}
        orientation={orientation}
        highlightItemOnHover={settings.highlightItemOnHover}
        onValueChange={setValue}
        onItemHighlighted={(_, eventDetails) => {
          // Scroll the highlighted item into view.
          if (eventDetails.reason !== 'pointer' && eventDetails.index !== -1) {
            virtualizer.scrollToIndex(
              grouped ? groupedTrackRows[eventDetails.index] : eventDetails.index,
            );
          }
        }}
      >
        <div className={classes.Panel}>
          <div className={classes.Header}>
            <Listbox.Label className={classes.Label}>Tracks</Listbox.Label>
          </div>
          <Listbox.List ref={listRef} className={clsx(classes.List, classes.VirtualList)}>
            <div
              role="presentation"
              className={classes.Content}
              style={{ blockSize: virtualizer.getTotalSize() }}
            >
              {grouped
                ? Array.from(renderedAlbums, ([album, virtualRows]) => (
                    <Listbox.Group key={album.title} aria-label={album.title}>
                      {virtualRows.map((virtualRow) => {
                        const { track } = rows[virtualRow.index];
                        if (!track) {
                          return (
                            <Listbox.GroupLabel
                              key={virtualRow.key}
                              className={clsx(classes.GroupLabel, classes.Row)}
                              style={getRowStyle(virtualRow)}
                            >
                              {album.title}
                            </Listbox.GroupLabel>
                          );
                        }
                        return renderTrack(
                          virtualRow,
                          track,
                          album.tracks.length,
                          album.tracks.indexOf(track) + 1,
                        );
                      })}
                    </Listbox.Group>
                  ))
                : virtualizer
                    .getVirtualItems()
                    .map((virtualRow) =>
                      renderTrack(
                        virtualRow,
                        rows[virtualRow.index].track!,
                        rows.length,
                        virtualRow.index + 1,
                      ),
                    )}
            </div>
          </Listbox.List>
        </div>
      </Listbox.Root>
      <ValueControls
        multiple={multiple}
        defaultItemId="1500"
        onSelectAll={() => setValue(tracks.map((track) => track.id))}
        onSelectNone={() => setValue(multiple ? [] : null)}
        onSelectItem={(itemId) => {
          const id = Number(itemId);
          setValue(multiple ? [id] : id);
        }}
      />
      <p className={classes.Value}>Value: {JSON.stringify(value)}</p>
    </div>
  );
}

interface Settings {
  highlightItemOnHover: boolean;
  orientation: 'vertical' | 'horizontal';
  multiple: keyof typeof MULTIPLE;
  grouped: boolean;
}

export const settingsMetadata: SettingsMetadata<Settings> = {
  highlightItemOnHover: {
    type: 'boolean',
    label: 'Highlight item on hover',
    default: true,
  },
  orientation: {
    type: 'string',
    label: 'Orientation',
    options: ['vertical', 'horizontal'],
    default: 'vertical',
  },
  multiple: {
    type: 'string',
    label: 'Multiple',
    options: ['single', 'multiple', 'opt-in'],
    default: 'single',
  },
  grouped: {
    type: 'boolean',
    label: 'Grouped',
    default: true,
  },
};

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
