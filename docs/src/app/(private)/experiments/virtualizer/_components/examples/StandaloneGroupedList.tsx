'use client';
import { Virtualizer } from '@base-ui/react/virtualizer';
import { albums } from './data';
import type { Album, Track } from './data';
import classes from './examples.module.css';

export function StandaloneGroupedList() {
  return (
    <Virtualizer
      items={albums}
      getItemKey={(track: Track) => track.id}
      getGroupKey={(album: Album) => album.title}
      renderGroupHeader={(album: Album, albumIndex, headerProps) => (
        <div {...headerProps} className={classes.GroupHeader}>
          {album.title}
        </div>
      )}
      role="list"
      aria-label="Tracks by album"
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
