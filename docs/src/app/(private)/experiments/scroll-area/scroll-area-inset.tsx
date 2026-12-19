import { ScrollArea } from '@base-ui/react/scroll-area';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import styles from './scroll-area-inset.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function ScrollAreaInset() {
  return (
    <div className={styles.Page}>
      <ExperimentHeader align="start" title="Inset scrollbars">
        Scroll to each edge and check that the inset scrollbars leave room for the text.
      </ExperimentHeader>
      <h2>RTL</h2>
      <DirectionProvider direction="rtl">
        <ScrollArea.Root className={styles.Root} style={{ direction: 'rtl' }}>
          <ScrollArea.Viewport className={styles.Viewport}>
            <ScrollArea.Content className={styles.Content}>
              <p>
                Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor
                incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud
                exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute
                irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla
                pariatur.
              </p>
            </ScrollArea.Content>
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar className={styles.Scrollbar} orientation="vertical">
            <ScrollArea.Thumb className={styles.Thumb} />
          </ScrollArea.Scrollbar>
          <ScrollArea.Scrollbar className={styles.Scrollbar} orientation="horizontal">
            <ScrollArea.Thumb className={styles.Thumb} />
          </ScrollArea.Scrollbar>
          <ScrollArea.Corner />
        </ScrollArea.Root>
      </DirectionProvider>

      <h2>LTR</h2>
      <ScrollArea.Root className={styles.Root}>
        <ScrollArea.Viewport className={styles.Viewport}>
          <ScrollArea.Content className={styles.Content}>
            <p>
              Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor
              incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud
              exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure
              dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.
            </p>
          </ScrollArea.Content>
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar className={styles.Scrollbar} orientation="vertical">
          <ScrollArea.Thumb className={styles.Thumb} />
        </ScrollArea.Scrollbar>
        <ScrollArea.Scrollbar className={styles.Scrollbar} orientation="horizontal">
          <ScrollArea.Thumb className={styles.Thumb} />
        </ScrollArea.Scrollbar>
        <ScrollArea.Corner />
      </ScrollArea.Root>
    </div>
  );
}
