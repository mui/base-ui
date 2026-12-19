'use client';

import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import styles from './menu.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function Page() {
  const anchor = React.useRef<HTMLDivElement>(null);

  return (
    <div className={styles.AnchorArea}>
      <ExperimentHeader align="start" title="Menu anchored to a ref">
        Open the menu and check that it lines up with the element referenced by the anchor ref.
      </ExperimentHeader>
      <Menu.Root>
        <Menu.Trigger className={styles.Button}>Trigger</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner
            className={styles.Positioner}
            side="bottom"
            align="start"
            arrowPadding={0}
            anchor={anchor}
          >
            <Menu.Popup className={styles.Popup}>
              <Menu.Item className={styles.Item}>One</Menu.Item>
              <Menu.Item className={styles.Item}>Two</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <div data-testid="anchor" className={styles.Anchor} ref={anchor}>
        Anchor
      </div>
    </div>
  );
}
