'use client';
import * as React from 'react';
import clsx from 'clsx';
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual';
import type { Range, VirtualItem } from '@tanstack/react-virtual';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { manyAlbumRows, manyFlatTracks, manyTrackRows } from './_components/data-shapes/data';
import { TrackItem } from './_components/data-shapes/TrackItem';
import listboxClasses from './listbox.module.css';
import classes from './listbox-tanstack.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

/**
 * Checks that Listbox works with a third-party virtualizer, using only its public API. Both lists
 * start with a selected track that's far out of view, which they scroll to on the first render.
 */
export default function ListboxTanStackExperiment() {
  return (
    <React.Fragment>
      <ExperimentHeader title="Listbox with TanStack Virtual">
        Move through 3,000 tracks with the keyboard, then scroll away and jump back to the selected
        one.
      </ExperimentHeader>
      <div className={classes.Examples}>
        <FlatTracks />
        <GroupedTracks />
      </div>
    </React.Fragment>
  );
}

const ROW_SIZE = 32;
const INITIAL_TRACK = 'track-1501';

const tracks = Listbox.createItems(manyFlatTracks, {
  getValue: (track) => track.id,
  getLabel: (track) => track.title,
  isDisabled: (track) => track.explicit,
});

// Each track is a row, so the position of a track in the collection is its row.
function FlatTracks() {
  const [value, setValue] = React.useState<string | null>(INITIAL_TRACK);
  const selectedRow = value === null ? -1 : tracks.indexOf(value);
  const { listRef, virtualizer, keepRowRendered, showRow } = useRowVirtualizer(
    manyFlatTracks.length,
    selectedRow,
  );

  return (
    <div className={classes.Example}>
      <Listbox.Root
        items={tracks}
        value={value}
        onValueChange={setValue}
        onItemHighlighted={(_, eventDetails) => showRow(eventDetails.index)}
      >
        <div className={listboxClasses.Panel}>
          <div className={listboxClasses.Header}>
            <Listbox.Label className={listboxClasses.Label}>TanStack Virtual, flat</Listbox.Label>
          </div>
          <Listbox.List ref={listRef} className={clsx(listboxClasses.List, classes.List)}>
            <div
              role="presentation"
              className={classes.Content}
              style={{ blockSize: virtualizer.getTotalSize() }}
            >
              {virtualizer.getVirtualItems().map((virtualRow) => {
                const track = manyFlatTracks[virtualRow.index];
                return (
                  <TrackItem
                    key={track.id}
                    track={track}
                    onFocus={() => keepRowRendered(virtualRow.index)}
                    className={classes.Row}
                    style={{ transform: `translateY(${virtualRow.start}px)` }}
                  />
                );
              })}
            </div>
          </Listbox.List>
        </div>
      </Listbox.Root>
      <SelectedTrack value={value} onShow={() => virtualizer.scrollToIndex(selectedRow)} />
    </div>
  );
}

const albumsById = new Map(manyAlbumRows.map((album) => [album.id, album]));

const tracksByAlbum = Listbox.createItems(manyTrackRows, {
  getValue: (track) => track.id,
  getLabel: (track) => track.title,
  isDisabled: (track) => track.explicit,
}).groupBy((track) => track.albumId);

// A heading row before the tracks of each album.
const rows = tracksByAlbum.groups.flatMap((group) => [
  { albumId: group.key, track: null },
  ...group.items.map((track) => ({ albumId: group.key, track })),
]);

// The row of each track, by its position in the collection.
const rowOfTrack = rows.flatMap((row, index) => (row.track ? [index] : []));

function GroupedTracks() {
  const [value, setValue] = React.useState<string | null>(INITIAL_TRACK);
  const selectedRow = value === null ? -1 : rowOfTrack[tracksByAlbum.indexOf(value)];
  const { listRef, virtualizer, keepRowRendered, showRow } = useRowVirtualizer(
    rows.length,
    selectedRow,
  );

  // Collect the rendered rows of each album, so that its items are inside its group.
  const renderedAlbums = new Map<string, VirtualItem[]>();
  virtualizer.getVirtualItems().forEach((virtualRow) => {
    const { albumId } = rows[virtualRow.index];
    renderedAlbums.set(albumId, [...(renderedAlbums.get(albumId) ?? []), virtualRow]);
  });

  return (
    <div className={classes.Example}>
      <Listbox.Root
        items={tracksByAlbum}
        value={value}
        onValueChange={setValue}
        onItemHighlighted={(_, eventDetails) => {
          showRow(eventDetails.index === -1 ? -1 : rowOfTrack[eventDetails.index]);
        }}
      >
        <div className={listboxClasses.Panel}>
          <div className={listboxClasses.Header}>
            <Listbox.Label className={listboxClasses.Label}>
              TanStack Virtual, grouped
            </Listbox.Label>
          </div>
          <Listbox.List ref={listRef} className={clsx(listboxClasses.List, classes.List)}>
            <div
              role="presentation"
              className={classes.Content}
              style={{ blockSize: virtualizer.getTotalSize() }}
            >
              {Array.from(renderedAlbums, ([albumId, virtualRows]) => {
                const album = albumsById.get(albumId)!;
                return (
                  <Listbox.Group key={albumId} aria-label={album.title}>
                    {virtualRows.map((virtualRow) => {
                      const { track } = rows[virtualRow.index];
                      const style = { transform: `translateY(${virtualRow.start}px)` };
                      if (!track) {
                        return (
                          <Listbox.GroupLabel
                            key={albumId}
                            className={clsx(listboxClasses.GroupLabel, classes.Row)}
                            style={style}
                          >
                            {album.title}
                          </Listbox.GroupLabel>
                        );
                      }
                      return (
                        <TrackItem
                          key={track.id}
                          track={track}
                          onFocus={() => keepRowRendered(virtualRow.index)}
                          className={classes.Row}
                          style={style}
                        />
                      );
                    })}
                  </Listbox.Group>
                );
              })}
            </div>
          </Listbox.List>
        </div>
      </Listbox.Root>
      <SelectedTrack value={value} onShow={() => virtualizer.scrollToIndex(selectedRow)} />
    </div>
  );
}

function SelectedTrack(props: { value: string | null; onShow: () => void }) {
  return (
    <div className={listboxClasses.Controls}>
      <button type="button" className={listboxClasses.Button} onClick={props.onShow}>
        Scroll to selected
      </button>
      <p className={listboxClasses.Value}>{JSON.stringify(props.value)}</p>
    </div>
  );
}

function useRowVirtualizer(count: number, initialRow: number) {
  const listRef = React.useRef<HTMLDivElement>(null);
  const [keptRow, keepRowRendered] = React.useState(-1);

  // The focused item stays rendered, so it keeps focus when the list scrolls away from it.
  const rangeExtractor = React.useCallback(
    (range: Range) => {
      const indexes = defaultRangeExtractor(range);
      if (keptRow === -1 || indexes.includes(keptRow)) {
        return indexes;
      }
      return [...indexes, keptRow].sort((a, b) => a - b);
    },
    [keptRow],
  );

  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => listRef.current,
    estimateSize: () => ROW_SIZE,
    overscan: 5,
    rangeExtractor,
  });

  const initialRowRef = React.useRef(initialRow);
  useIsoLayoutEffect(() => {
    if (initialRowRef.current !== -1) {
      virtualizer.scrollToIndex(initialRowRef.current, { align: 'center' });
    }
  }, [virtualizer]);

  /** Scrolls to a row that isn't rendered. A rendered item scrolls into view when it gets focus. */
  function showRow(row: number) {
    if (row !== -1 && !virtualizer.getVirtualItems().some(({ index }) => index === row)) {
      virtualizer.scrollToIndex(row);
    }
  }

  return { listRef, virtualizer, keepRowRendered, showRow };
}
