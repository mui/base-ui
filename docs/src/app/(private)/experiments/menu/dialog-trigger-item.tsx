'use client';
import * as React from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import dialogStyles from 'docs/src/app/(docs)/react/components/dialog/demos/hero/css-modules/index.module.css';
import styles from './menu.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function MenuDialogTriggerItemExperiment() {
  return (
    <div className={styles.ExperimentRoot}>
      <ExperimentHeader align="start" title="Menu items that open dialogs">
        Open the menu, then choose each Dialog.Trigger composition pattern.
      </ExperimentHeader>

      <Menu.Root>
        <Menu.Trigger className={styles.Button}>
          Account
          <ChevronDownIcon className={styles.ButtonIcon} />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner className={styles.Positioner} sideOffset={8}>
            <Menu.Popup className={styles.Popup}>
              <Menu.Arrow className={styles.Arrow} />
              <div className={styles.ScrollArea}>
                <Menu.Item className={styles.Item}>View profile</Menu.Item>
                <Menu.Item className={styles.Item}>Copy profile link</Menu.Item>
                <Menu.Separator className={styles.Separator} />
                <Dialog.Root>
                  <Menu.Item
                    className={styles.Item}
                    closeOnClick={false}
                    render={<Dialog.Trigger render={<div />} nativeButton={false} />}
                  >
                    1. Menu.Item to Dialog.Trigger to div
                  </Menu.Item>
                  <DialogContent title="Menu.Item to Dialog.Trigger to div" />
                </Dialog.Root>

                <Dialog.Root>
                  <Menu.Item
                    className={styles.Item}
                    closeOnClick={false}
                    nativeButton
                    render={<Dialog.Trigger />}
                  >
                    2. Menu.Item to Dialog.Trigger button
                  </Menu.Item>
                  <DialogContent title="Menu.Item to Dialog.Trigger button" />
                </Dialog.Root>

                <Dialog.Root>
                  <Dialog.Trigger
                    nativeButton={false}
                    render={<Menu.Item className={styles.Item} closeOnClick={false} />}
                  >
                    3. Dialog.Trigger to Menu.Item div
                  </Dialog.Trigger>
                  <DialogContent title="Dialog.Trigger to Menu.Item div" />
                </Dialog.Root>

                <Dialog.Root>
                  <Dialog.Trigger
                    render={
                      <Menu.Item
                        className={styles.Item}
                        closeOnClick={false}
                        nativeButton
                        render={
                          <button type="button" aria-label="Open Dialog.Trigger button pattern" />
                        }
                      />
                    }
                  >
                    4. Dialog.Trigger to Menu.Item to button
                  </Dialog.Trigger>
                  <DialogContent title="Dialog.Trigger to Menu.Item to button" />
                </Dialog.Root>
              </div>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </div>
  );
}

function DialogContent(props: { title: string }) {
  return (
    <Dialog.Portal>
      <Dialog.Backdrop className={dialogStyles.Backdrop} />
      <Dialog.Popup className={dialogStyles.Popup}>
        <Dialog.Title className={dialogStyles.Title}>{props.title}</Dialog.Title>
        <Dialog.Description className={dialogStyles.Description}>
          This dialog was opened from a menu item composed with Dialog.Trigger.
        </Dialog.Description>
        <div className={dialogStyles.Actions}>
          <Dialog.Close className={dialogStyles.Button}>Close</Dialog.Close>
        </div>
      </Dialog.Popup>
    </Dialog.Portal>
  );
}

function ChevronDownIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" {...props}>
      <path d="M1 3.5L5 7.5L9 3.5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
