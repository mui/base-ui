'use client';
import * as React from 'react';
import { ScrollArea } from '@base-ui/react/scroll-area';
import styles from './scroll-area.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function ScrollAreaIntroduction() {
  return (
    <React.Fragment>
      <ExperimentHeader title="Scrollbars on hover">
        Hover over the gradient or scroll to reveal the scrollbars. Drag each thumb to the end of
        its track.
      </ExperimentHeader>
      <ScrollArea.Root className={styles.ScrollAreaRoot}>
        <ScrollArea.Viewport className={styles.ScrollAreaViewport}>
          <div
            style={{
              width: 1000,
              height: 1000,
              background: 'linear-gradient(to bottom, var(--color-red), var(--color-surface))',
            }}
          />
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar className={styles.ScrollAreaScrollbar}>
          <ScrollArea.Thumb className={styles.ScrollAreaThumb} />
        </ScrollArea.Scrollbar>
        <ScrollArea.Scrollbar orientation="horizontal" className={styles.ScrollAreaScrollbar}>
          <ScrollArea.Thumb className={styles.ScrollAreaThumb} />
        </ScrollArea.Scrollbar>
      </ScrollArea.Root>
    </React.Fragment>
  );
}
