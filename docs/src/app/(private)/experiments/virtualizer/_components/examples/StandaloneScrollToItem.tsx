'use client';
import * as React from 'react';
import { Virtualizer } from '@base-ui/react/virtualizer';
import { Button } from '../../../_components/Button';
import { tracks } from './data';
import classes from './examples.module.css';

const playingIndex = 1500;

export function StandaloneScrollToItem() {
  const virtualizer = React.useRef<Virtualizer.Actions>(null);

  return (
    <React.Fragment>
      <Virtualizer
        actionsRef={virtualizer}
        items={tracks}
        getItemKey={(track) => track.id}
        role="list"
        aria-label="Queue"
        // Focusable, so that the list can be scrolled from the keyboard.
        tabIndex={0}
        className={classes.Scroller}
      >
        {(track, index, itemProps) => (
          <div
            {...itemProps}
            role="listitem"
            aria-current={index === playingIndex || undefined}
            className={classes.Item}
          >
            {track.title}
          </div>
        )}
      </Virtualizer>
      <Button onClick={() => virtualizer.current?.scrollToIndex(playingIndex, { align: 'center' })}>
        Show the playing track
      </Button>
    </React.Fragment>
  );
}
