'use client';
import * as React from 'react';
import { Virtualizer } from '@base-ui/react/virtualizer';
import { fetchTracks, tracks } from './data';
import classes from './examples.module.css';

const pageSize = 50;
const firstPage = tracks.slice(0, pageSize);
const totalCount = tracks.length;

export function StandaloneLoadingMore() {
  const [loadedTracks, setLoadedTracks] = React.useState(firstPage);
  const [loading, setLoading] = React.useState(false);

  async function loadNextPage() {
    if (loading || loadedTracks.length === totalCount) {
      return;
    }

    setLoading(true);
    const nextPage = await fetchTracks(loadedTracks.length, pageSize);
    setLoadedTracks((previous) => [...previous, ...nextPage]);
    setLoading(false);
  }

  return (
    <Virtualizer
      items={loadedTracks}
      getItemKey={(track) => track.id}
      totalItems={totalCount}
      onEndReached={loadNextPage}
      trailing={
        loading ? (
          <div aria-hidden className={classes.Loading}>
            Loading…
          </div>
        ) : null
      }
      role="list"
      aria-label="Tracks loaded in pages"
      aria-busy={loading}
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
