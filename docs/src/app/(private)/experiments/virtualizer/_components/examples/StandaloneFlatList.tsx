'use client';
import { Virtualizer } from '@base-ui/react/virtualizer';
import { tracks } from './data';
import classes from './examples.module.css';

export function StandaloneFlatList() {
  return (
    <Virtualizer
      items={tracks}
      getItemKey={(track) => track.id}
      role="list"
      aria-label="Tracks"
      // Focusable, so that the list can be scrolled from the keyboard.
      tabIndex={0}
      className={classes.Scroller}
    >
      {(track, index, itemProps) => (
        <div {...itemProps} role="listitem" className={classes.Item}>
          {track.title}
        </div>
      )}
    </Virtualizer>
  );
}
