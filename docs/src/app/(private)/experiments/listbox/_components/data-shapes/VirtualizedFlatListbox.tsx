'use client';
import clsx from 'clsx';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import listboxClasses from '../../listbox.module.css';
import { manyFlatTracks } from './data';
import { TrackItem } from './TrackItem';
import { useRowVirtualizer } from './useRowVirtualizer';
import type { DemoProps } from './DemoProps';

// Flat data without groups. The list renders only the tracks in view, so the listbox needs the
// collection to know the rest.
const tracks = Listbox.createItems(manyFlatTracks, {
  getValue: (track) => track.id,
  getLabel: (track) => track.title,
  isDisabled: (track) => track.explicit,
});

export function VirtualizedFlatListbox(props: DemoProps) {
  const { listRef, virtualizer, keepRowRendered } = useRowVirtualizer(manyFlatTracks.length);

  return (
    <Listbox.Root
      items={tracks}
      {...props}
      onItemHighlighted={(_, eventDetails) => {
        // An item that's already rendered scrolls into view on its own when it receives focus.
        // Each track is a row.
        const { index } = eventDetails;
        const isRendered = virtualizer.getVirtualItems().some((row) => row.index === index);
        if (index !== -1 && !isRendered) {
          virtualizer.scrollToIndex(index);
        }
      }}
    >
      <div className={listboxClasses.Panel}>
        <div className={listboxClasses.Header}>
          <Listbox.Label className={listboxClasses.Label}>Flat, virtualized</Listbox.Label>
        </div>
        <Listbox.List
          ref={listRef}
          className={clsx(listboxClasses.List, listboxClasses.VirtualList)}
        >
          <div
            role="presentation"
            className={listboxClasses.Content}
            style={{ blockSize: virtualizer.getTotalSize() }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const track = manyFlatTracks[virtualRow.index];
              return (
                <TrackItem
                  key={track.id}
                  track={track}
                  onFocus={() => keepRowRendered(virtualRow.index)}
                  className={listboxClasses.Row}
                  style={{ transform: `translateY(${virtualRow.start}px)` }}
                />
              );
            })}
          </div>
        </Listbox.List>
      </div>
    </Listbox.Root>
  );
}
