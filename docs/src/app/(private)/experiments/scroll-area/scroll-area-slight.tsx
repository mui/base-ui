import * as React from 'react';
import { ScrollArea } from '@base-ui/react/scroll-area';
import styles from './scroll-area-slight.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function ScrollAreaSlight() {
  return (
    <React.Fragment>
      <ExperimentHeader title="Small horizontal overflow">
        Drag the scrollbar from end to end to scroll the strip by ten pixels.
      </ExperimentHeader>
      <ScrollArea.Root className={styles.ScrollArea}>
        <ScrollArea.Viewport className={styles.Viewport}>
          <div className={styles.Strip} />
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar className={styles.Scrollbar} orientation="horizontal">
          <ScrollArea.Thumb className={styles.Thumb} />
        </ScrollArea.Scrollbar>
      </ScrollArea.Root>
    </React.Fragment>
  );
}
