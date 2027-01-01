'use client';
import * as React from 'react';
import { Virtualizer } from '@base-ui/react/virtualizer';
import { tracks } from './data';
import classes from './examples.module.css';

const lastIndex = tracks.length - 1;

// A listbox of the application's own, which has to implement the navigation and the selection.
export function StandaloneListbox() {
  const id = React.useId();
  const [active, setActive] = React.useState<Virtualizer.ActiveItem>({ index: 0 });
  const [selectedId, setSelectedId] = React.useState<number | null>(null);

  function handleKeyDown(event: React.KeyboardEvent) {
    switch (event.key) {
      case 'ArrowDown':
        setActive({ index: Math.min(active.index + 1, lastIndex) });
        break;
      case 'ArrowUp':
        setActive({ index: Math.max(active.index - 1, 0) });
        break;
      case 'Home':
        setActive({ index: 0, align: 'start' });
        break;
      case 'End':
        setActive({ index: lastIndex, align: 'end' });
        break;
      case 'Enter':
      case ' ':
        setSelectedId(tracks[active.index].id);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  return (
    <Virtualizer
      items={tracks}
      getItemKey={(track) => track.id}
      activeIndex={active}
      role="listbox"
      aria-label="Track"
      aria-activedescendant={`${id}-${active.index}`}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className={classes.Scroller}
    >
      {(track, index, itemProps) => (
        // The listbox has the focus and handles the keys.
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus
        <div
          {...itemProps}
          id={`${id}-${index}`}
          role="option"
          aria-selected={track.id === selectedId}
          data-highlighted={index === active.index || undefined}
          onClick={() => {
            setActive({ index, scroll: false });
            setSelectedId(track.id);
          }}
          className={classes.Item}
        >
          {track.title}
        </div>
      )}
    </Virtualizer>
  );
}
