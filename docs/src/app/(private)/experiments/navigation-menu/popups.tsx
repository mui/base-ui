'use client';
import * as React from 'react';
import { NavigationMenu } from '@base-ui/react/navigation-menu';
import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import menuStyles from '../menu/menu.module.css';
import styles from './navigation-menu.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function ExampleNavigationMenu() {
  return (
    <React.Fragment>
      <ExperimentHeader title="Popups in a navigation menu">
        Open a dialog or popover from the menu and check where focus returns when you close it.
      </ExperimentHeader>
      <NavigationMenu.Root className={styles.Root}>
        <NavigationMenu.List className={styles.List}>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger className={menuStyles.BarTrigger}>
              Dialog Test
            </NavigationMenu.Trigger>

            <NavigationMenu.Content className={`${styles.Content} ${styles.ActionsContent}`}>
              <Dialog.Root>
                <Dialog.Trigger className={menuStyles.Button}>First Dialog</Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Backdrop className={`${menuStyles.DialogBackdrop} ${styles.Backdrop}`} />
                  <Dialog.Popup
                    onClick={(event) => event.stopPropagation()}
                    className={`${menuStyles.DialogPopup} ${styles.ModalPopup}`}
                  >
                    <Dialog.Title className={styles.ModalTitle}>Notifications</Dialog.Title>
                    <Dialog.Description className={styles.ModalDescription}>
                      You are all caught up. Good job!
                    </Dialog.Description>
                    <div className={styles.ModalActions}>
                      <Dialog.Close className={menuStyles.Button}>Close</Dialog.Close>
                    </div>
                  </Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>

              <Dialog.Root>
                <Dialog.Trigger className={menuStyles.Button}>Second Dialog</Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Backdrop className={`${menuStyles.DialogBackdrop} ${styles.Backdrop}`} />
                  <Dialog.Popup
                    onClick={(event) => event.stopPropagation()}
                    className={`${menuStyles.DialogPopup} ${styles.ModalPopup}`}
                  >
                    <Dialog.Title className={styles.ModalTitle}>Notifications</Dialog.Title>
                    <Dialog.Description className={styles.ModalDescription}>
                      You are all caught up. Good job!
                    </Dialog.Description>
                    <div className={styles.ModalActions}>
                      <Dialog.Close className={menuStyles.Button}>Close</Dialog.Close>
                    </div>
                  </Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>

              <Dialog.Root>
                <Dialog.Trigger className={menuStyles.Button}>Third Dialog</Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Backdrop className={`${menuStyles.DialogBackdrop} ${styles.Backdrop}`} />
                  <Dialog.Popup
                    onClick={(event) => event.stopPropagation()}
                    className={`${menuStyles.DialogPopup} ${styles.ModalPopup}`}
                  >
                    <Dialog.Title className={styles.ModalTitle}>Notifications</Dialog.Title>
                    <Dialog.Description className={styles.ModalDescription}>
                      You are all caught up. Good job!
                    </Dialog.Description>
                    <div className={styles.ModalActions}>
                      <Dialog.Close className={menuStyles.Button}>Close</Dialog.Close>
                    </div>
                  </Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            </NavigationMenu.Content>
          </NavigationMenu.Item>

          <NavigationMenu.Item>
            <NavigationMenu.Trigger className={menuStyles.BarTrigger}>
              Popover Test
            </NavigationMenu.Trigger>

            <NavigationMenu.Content className={`${styles.Content} ${styles.ActionsContent}`}>
              <Popover.Root>
                <Popover.Trigger className={`${menuStyles.Button} ${styles.IconActionButton}`}>
                  <BellIcon aria-label="Notifications" />
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner sideOffset={8}>
                    <Popover.Popup className={`${menuStyles.Surface} ${styles.PopoverPopup}`}>
                      <Popover.Arrow className={menuStyles.Arrow} />
                      <Popover.Title className={styles.ModalTitle}>Notifications</Popover.Title>
                      <Popover.Description className={styles.ModalDescription}>
                        You are all caught up. Good job!
                      </Popover.Description>
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            </NavigationMenu.Content>
          </NavigationMenu.Item>

          <NavigationMenu.Item>
            <NavigationMenu.Trigger className={menuStyles.BarTrigger}>
              Alert Dialog Test
            </NavigationMenu.Trigger>

            <NavigationMenu.Content className={`${styles.Content} ${styles.ActionsContent}`}>
              <AlertDialog.Root>
                <AlertDialog.Trigger
                  className={`${menuStyles.Button} ${styles.DangerActionButton}`}
                >
                  Discard draft
                </AlertDialog.Trigger>
                <AlertDialog.Portal>
                  <AlertDialog.Backdrop
                    className={`${menuStyles.DialogBackdrop} ${styles.Backdrop}`}
                  />
                  <AlertDialog.Popup
                    onClick={(event) => event.stopPropagation()}
                    className={`${menuStyles.DialogPopup} ${styles.ModalPopup}`}
                  >
                    <AlertDialog.Title className={styles.ModalTitle}>
                      Discard draft?
                    </AlertDialog.Title>
                    <AlertDialog.Description className={styles.ModalDescription}>
                      You can’t undo this action.
                    </AlertDialog.Description>
                    <div className={styles.ModalActions}>
                      <AlertDialog.Close
                        className={`${menuStyles.Button} ${styles.DangerActionButton}`}
                      >
                        Discard
                      </AlertDialog.Close>
                    </div>
                  </AlertDialog.Popup>
                </AlertDialog.Portal>
              </AlertDialog.Root>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>

        <NavigationMenu.Portal>
          <NavigationMenu.Positioner
            sideOffset={10}
            collisionPadding={{ top: 5, bottom: 5, left: 20, right: 20 }}
            className={styles.Positioner}
            style={{
              ['--duration' as string]: '0.35s',
              ['--easing' as string]: 'cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <NavigationMenu.Popup className={`${menuStyles.Surface} ${styles.Popup}`}>
              <NavigationMenu.Arrow className={`${menuStyles.Arrow} ${styles.Arrow}`} />
              <NavigationMenu.Viewport className={styles.Viewport} />
            </NavigationMenu.Popup>
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>

      <AlertDialog.Root>
        <AlertDialog.Trigger className={`${menuStyles.Button} ${styles.DangerActionButton}`}>
          Discard draft
        </AlertDialog.Trigger>
        <AlertDialog.Portal>
          <AlertDialog.Backdrop className={`${menuStyles.DialogBackdrop} ${styles.Backdrop}`} />
          <AlertDialog.Popup className={`${menuStyles.DialogPopup} ${styles.ModalPopup}`}>
            <AlertDialog.Title className={styles.ModalTitle}>Discard draft?</AlertDialog.Title>
            <AlertDialog.Description className={styles.ModalDescription}>
              You can’t undo this action.
            </AlertDialog.Description>
            <div className={styles.ModalActions}>
              <AlertDialog.Close className={`${menuStyles.Button} ${styles.DangerActionButton}`}>
                Discard
              </AlertDialog.Close>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </React.Fragment>
  );
}

function BellIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg fill="currentColor" width="20" height="20" viewBox="0 0 16 16" {...props}>
      <path d="M 8 1 C 7.453125 1 7 1.453125 7 2 L 7 3.140625 C 5.28125 3.589844 4 5.144531 4 7 L 4 10.984375 C 4 10.984375 3.984375 11.261719 3.851563 11.519531 C 3.71875 11.78125 3.558594 12 3 12 L 3 13 L 13 13 L 13 12 C 12.40625 12 12.253906 11.78125 12.128906 11.53125 C 12.003906 11.277344 12 11.003906 12 11.003906 L 12 7 C 12 5.144531 10.71875 3.589844 9 3.140625 L 9 2 C 9 1.453125 8.546875 1 8 1 Z M 8 13 C 7.449219 13 7 13.449219 7 14 C 7 14.550781 7.449219 15 8 15 C 8.550781 15 9 14.550781 9 14 C 9 13.449219 8.550781 13 8 13 Z M 8 4 C 9.664063 4 11 5.335938 11 7 L 11 10.996094 C 11 10.996094 10.988281 11.472656 11.234375 11.96875 C 11.238281 11.980469 11.246094 11.988281 11.25 12 L 4.726563 12 C 4.730469 11.992188 4.738281 11.984375 4.742188 11.980469 C 4.992188 11.488281 5 11.015625 5 11.015625 L 5 7 C 5 5.335938 6.335938 4 8 4 Z" />
    </svg>
  );
}
