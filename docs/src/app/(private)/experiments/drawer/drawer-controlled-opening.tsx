'use client';
import * as React from 'react';
import { Drawer } from '@base-ui/react/drawer';
import drawerStyles from '../../../(docs)/react/components/drawer/demos/position/css-modules/index.module.css';
import styles from './drawer-controlled-opening.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function ControlledOpening() {
  const [open, setOpen] = React.useState(false);
  const [locked, setLocked] = React.useState(false);
  return (
    <React.Fragment>
      <ExperimentHeader title="Controlled drawer">
        Lock the drawer while open, then try closing it with the button or a swipe.
      </ExperimentHeader>
      <Drawer.Root
        open={open}
        onOpenChange={(nextOpen) => {
          if (locked) {
            return;
          }
          setOpen(nextOpen);
        }}
      >
        <div className={styles.Row}>
          <Drawer.Trigger className={drawerStyles.Button}>Open bottom drawer</Drawer.Trigger>
          <label className={styles.CheckboxLabel}>
            <input
              type="checkbox"
              checked={locked}
              onChange={(event) => setLocked(event.target.checked)}
            />
            Lock open state
          </label>
        </div>
        <Drawer.Portal>
          <Drawer.Backdrop className={drawerStyles.Backdrop} />
          <Drawer.Viewport className={drawerStyles.Viewport}>
            <Drawer.Popup className={`${drawerStyles.Popup} ${styles.Popup}`}>
              <div className={drawerStyles.Handle} />
              <Drawer.Content className={drawerStyles.Content}>
                <Drawer.Title className={drawerStyles.Title}>Notifications</Drawer.Title>
                <Drawer.Description className={drawerStyles.Description}>
                  You are all caught up. Good job!
                </Drawer.Description>
                <div className={drawerStyles.Actions}>
                  <Drawer.Close className={drawerStyles.Button}>Close</Drawer.Close>
                </div>
                <label className={styles.CheckboxLabelCentered}>
                  <input
                    type="checkbox"
                    checked={locked}
                    onChange={(event) => setLocked(event.target.checked)}
                  />
                  Lock open state
                </label>
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    </React.Fragment>
  );
}
