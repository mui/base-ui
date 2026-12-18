'use client';

import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import styles from './menu.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function Page() {
  const [anchorEl, setAnchor] = React.useState<HTMLDivElement | null>(null);
  const handleRef = React.useCallback((element: HTMLDivElement | null) => {
    setAnchor(element);
  }, []);

  return (
    <div className={styles.AnchorArea}>
      <ExperimentHeader align="start" title="Menu anchored to an element">
        Open the menu and check that it lines up with the Anchor element below.
      </ExperimentHeader>
      <Menu.Root>
        <Menu.Trigger className={styles.Button}>Trigger</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner
            className={styles.Positioner}
            side="bottom"
            align="start"
            arrowPadding={0}
            anchor={anchorEl}
          >
            <Menu.Popup className={styles.Popup}>
              <Menu.Item className={styles.Item}>One</Menu.Item>
              <Menu.Item className={styles.Item}>Two</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <div data-testid="anchor" className={styles.Anchor} ref={handleRef}>
        Anchor
      </div>
    </div>
  );
}
