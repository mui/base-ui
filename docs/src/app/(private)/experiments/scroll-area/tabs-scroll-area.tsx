'use client';
import * as React from 'react';
import { ScrollArea } from '@base-ui/react/scroll-area';
import { Tabs } from '@base-ui/react/tabs';
import tabStyles from '../../../(docs)/react/components/tabs/demos/hero/css-modules/index.module.css';
import scrollStyles from './scroll-area.module.css';
import styles from './tabs-scroll-area.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

const ITEMS = Array.from({ length: 32 }, (_, i) => `Item ${i + 1}`);

export default function ScrollAreaTabsScrollArea() {
  const [keepMounted, setKeepMounted] = React.useState(false);

  return (
    <div className={styles.Page}>
      <ExperimentHeader align="start" title="Scroll area in tabs">
        Scroll the list, switch to Other and back to Scrollable. Repeat with{' '}
        <code>keepMounted</code> enabled.
      </ExperimentHeader>
      <label className={styles.Label}>
        <input
          type="checkbox"
          checked={keepMounted}
          onChange={(event) => setKeepMounted(event.target.checked)}
        />
        keepMounted on Scrollable panel
      </label>

      <Tabs.Root defaultValue="scrollable" className={styles.Tabs}>
        <Tabs.List className={tabStyles.List}>
          <Tabs.Tab value="scrollable" className={tabStyles.Tab}>
            Scrollable
          </Tabs.Tab>
          <Tabs.Tab value="other" className={tabStyles.Tab}>
            Other
          </Tabs.Tab>
          <Tabs.Indicator className={tabStyles.Indicator} />
        </Tabs.List>

        <Tabs.Panel value="scrollable" keepMounted={keepMounted} className={styles.ScrollablePanel}>
          <ScrollArea.Root className={styles.ScrollArea}>
            <ScrollArea.Viewport className={styles.Viewport}>
              <ScrollArea.Content>
                <ul>
                  {ITEMS.map((item) => (
                    <li key={item} className={styles.Item}>
                      {item} - filler text
                    </li>
                  ))}
                </ul>
              </ScrollArea.Content>
            </ScrollArea.Viewport>
            <ScrollArea.Scrollbar orientation="vertical" className={scrollStyles.VerticalScrollbar}>
              <ScrollArea.Thumb className={scrollStyles.VerticalThumb} />
            </ScrollArea.Scrollbar>
          </ScrollArea.Root>
        </Tabs.Panel>

        <Tabs.Panel value="other" className={styles.OtherPanel}>
          <p>Now switch back to Scrollable.</p>
        </Tabs.Panel>
      </Tabs.Root>
    </div>
  );
}
