'use client';
import * as React from 'react';
import clsx from 'clsx';
import { ContextMenu } from '@base-ui/react/context-menu';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';
import menuStyles from '../menu/menu.module.css';
import styles from './nested.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function ContextMenuExperiment() {
  const [disabled, setDisabled] = React.useState(false);

  return (
    <div className={styles.Root}>
      <ExperimentHeader align="start" title="Nested context menus">
        Right-click inside each marked area and check which menu opens.
      </ExperimentHeader>

      {/* Scenario 1: Context menu within a context menu trigger */}
      <section className={styles.Section}>
        <h2 className={styles.SectionTitle}>1. Context Menu within Context Menu Trigger</h2>
        <p className={styles.Description}>
          Right-click on the outer box, then right-click on the inner box to see nested context
          menus.
        </p>

        <ContextMenu.Root>
          <ContextMenu.Trigger className={clsx(styles.ContextBox, styles.Blue)}>
            <div>
              <span className={styles.LabelPrimary}>Outer Context Menu</span>
              <span className={styles.LabelSecondary}>Right-click me</span>

              <ContextMenu.Root>
                <ContextMenu.Trigger className={clsx(styles.ContextBoxInner, styles.Red)}>
                  <span className={styles.LabelPrimary}>Inner Context Menu</span>
                  <span className={styles.LabelSecondary}>Right-click me too!</span>
                </ContextMenu.Trigger>
                <ContextMenu.Portal>
                  <ContextMenu.Positioner className={menuStyles.Positioner}>
                    <ContextMenu.Popup className={clsx(menuStyles.Popup, styles.Popup180)}>
                      <ContextMenu.Item className={menuStyles.Item}>
                        Inner Action 1
                      </ContextMenu.Item>
                      <ContextMenu.Item className={menuStyles.Item}>
                        Inner Action 2
                      </ContextMenu.Item>
                      <ContextMenu.Separator className={menuStyles.Separator} />
                      <ContextMenu.Item className={menuStyles.Item}>Inner Delete</ContextMenu.Item>
                    </ContextMenu.Popup>
                  </ContextMenu.Positioner>
                </ContextMenu.Portal>
              </ContextMenu.Root>
            </div>
          </ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner className={menuStyles.Positioner}>
              <ContextMenu.Popup className={clsx(menuStyles.Popup, styles.Popup180)}>
                <ContextMenu.Item className={menuStyles.Item}>Outer Action 1</ContextMenu.Item>
                <ContextMenu.Item className={menuStyles.Item}>Outer Action 2</ContextMenu.Item>
                <ContextMenu.Separator className={menuStyles.Separator} />
                <ContextMenu.Item className={menuStyles.Item}>Outer Delete</ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      </section>

      {/* Scenario 2: Context menu within context menu trigger, both with submenus */}
      <section className={styles.Section}>
        <h2 className={styles.SectionTitle}>2. Nested Context Menus with Submenus</h2>
        <p className={styles.Description}>
          Right-click on either box and explore the submenu options.
        </p>

        <ContextMenu.Root>
          <ContextMenu.Trigger className={clsx(styles.ContextBox, styles.Green)}>
            <div>
              <span className={styles.LabelPrimary}>Outer Context Menu with Submenu</span>
              <span className={styles.LabelSecondary}>Right-click me</span>

              <ContextMenu.Root>
                <ContextMenu.Trigger className={clsx(styles.ContextBoxInner, styles.Purple)}>
                  <span className={styles.LabelPrimary}>Inner Context Menu with Submenu</span>
                  <span className={styles.LabelSecondary}>Right-click me too!</span>
                </ContextMenu.Trigger>
                <ContextMenu.Portal>
                  <ContextMenu.Positioner className={menuStyles.Positioner}>
                    <ContextMenu.Popup className={clsx(menuStyles.Popup, styles.Popup180)}>
                      <ContextMenu.Item className={menuStyles.Item}>
                        Inner Basic Action
                      </ContextMenu.Item>

                      <Menu.SubmenuRoot>
                        <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
                          Inner Submenu
                          <ChevronRightIcon />
                        </Menu.SubmenuTrigger>
                        <Menu.Portal>
                          <Menu.Positioner className={menuStyles.Positioner} sideOffset={4}>
                            <Menu.Popup className={clsx(menuStyles.Popup, styles.Popup160)}>
                              <Menu.Item className={menuStyles.Item}>Inner Sub Action 1</Menu.Item>
                              <Menu.Item className={menuStyles.Item}>Inner Sub Action 2</Menu.Item>
                            </Menu.Popup>
                          </Menu.Positioner>
                        </Menu.Portal>
                      </Menu.SubmenuRoot>

                      <ContextMenu.Separator className={menuStyles.Separator} />
                      <ContextMenu.Item className={menuStyles.Item}>Inner Delete</ContextMenu.Item>
                    </ContextMenu.Popup>
                  </ContextMenu.Positioner>
                </ContextMenu.Portal>
              </ContextMenu.Root>
            </div>
          </ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner className={menuStyles.Positioner}>
              <ContextMenu.Popup className={clsx(menuStyles.Popup, styles.Popup180)}>
                <ContextMenu.Item className={menuStyles.Item}>Outer Basic Action</ContextMenu.Item>

                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
                    Outer Submenu
                    <ChevronRightIcon />
                  </Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner className={menuStyles.Positioner} sideOffset={4}>
                      <Menu.Popup className={clsx(menuStyles.Popup, styles.Popup160)}>
                        <Menu.Item className={menuStyles.Item}>Outer Sub Action 1</Menu.Item>
                        <Menu.Item className={menuStyles.Item}>Outer Sub Action 2</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>

                <ContextMenu.Separator className={menuStyles.Separator} />
                <ContextMenu.Item className={menuStyles.Item}>Outer Delete</ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      </section>

      {/* Scenario 3: Context menu within context menu popup item, both with submenus */}
      <section className={styles.Section}>
        <h2 className={styles.SectionTitle}>3. Context Menu within Context Menu Popup Item</h2>
        <p className={styles.Description}>
          Right-click on the box, then right-click on the "Special Item" in the popup.
        </p>

        <ContextMenu.Root>
          <ContextMenu.Trigger className={clsx(styles.ContextBox, styles.Orange)}>
            <div>
              <span className={styles.LabelPrimary}>Complex Context Menu</span>
              <span className={styles.LabelSecondary}>
                Right-click me, then right-click "Special Item"
              </span>
            </div>
          </ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner className={menuStyles.Positioner}>
              <ContextMenu.Popup className={clsx(menuStyles.Popup, styles.Popup180)}>
                <ContextMenu.Item className={menuStyles.Item}>Regular Action</ContextMenu.Item>

                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
                    Main Submenu
                    <ChevronRightIcon />
                  </Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner className={menuStyles.Positioner} sideOffset={4}>
                      <Menu.Popup className={clsx(menuStyles.Popup, styles.Popup160)}>
                        <Menu.Item className={menuStyles.Item}>Sub Action 1</Menu.Item>
                        <Menu.Item className={menuStyles.Item}>Sub Action 2</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>

                <ContextMenu.Separator className={menuStyles.Separator} />

                {/* Context menu within popup item */}
                <ContextMenu.Root>
                  <ContextMenu.Trigger className={clsx(menuStyles.Item, styles.SpecialTrigger)}>
                    Special Item (right-click me!)
                  </ContextMenu.Trigger>
                  <ContextMenu.Portal>
                    <ContextMenu.Positioner className={menuStyles.Positioner}>
                      <ContextMenu.Popup className={clsx(menuStyles.Popup, styles.Popup180)}>
                        <ContextMenu.Item className={menuStyles.Item}>
                          Nested Action 1
                        </ContextMenu.Item>

                        <Menu.SubmenuRoot>
                          <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
                            Nested Submenu
                            <ChevronRightIcon />
                          </Menu.SubmenuTrigger>
                          <Menu.Portal>
                            <Menu.Positioner className={menuStyles.Positioner} sideOffset={4}>
                              <Menu.Popup className={clsx(menuStyles.Popup, styles.Popup160)}>
                                <Menu.Item className={menuStyles.Item}>Deep Action 1</Menu.Item>
                                <Menu.Item className={menuStyles.Item}>Deep Action 2</Menu.Item>
                                <Menu.Separator className={menuStyles.Separator} />
                                <Menu.Item className={clsx(menuStyles.Item, styles.ItemDanger)}>
                                  Deep Delete
                                </Menu.Item>
                              </Menu.Popup>
                            </Menu.Positioner>
                          </Menu.Portal>
                        </Menu.SubmenuRoot>

                        <ContextMenu.Separator className={menuStyles.Separator} />
                        <ContextMenu.Item className={clsx(menuStyles.Item, styles.ItemDanger)}>
                          Nested Delete
                        </ContextMenu.Item>
                      </ContextMenu.Popup>
                    </ContextMenu.Positioner>
                  </ContextMenu.Portal>
                </ContextMenu.Root>

                <ContextMenu.Separator className={menuStyles.Separator} />
                <ContextMenu.Item className={clsx(menuStyles.Item, styles.ItemDanger)}>
                  Delete
                </ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      </section>

      {/* Scenario 4: [FINAL BOSS ⚔️] Nested context menu with a menu inside */}
      <section className={styles.Section}>
        <h2 className={styles.SectionTitle}>
          4. [FINAL BOSS ⚔️] Nested context menus, popover with a menu and a context menu inside
        </h2>
        <p className={styles.Description}>
          Right-click the outer box, then right-click the inner box. Inside the inner context menu,
          open the popover, then open the menu inside the popover, then right-click the context menu
          inside the popover.
        </p>

        <ContextMenu.Root>
          <ContextMenu.Trigger className={clsx(styles.ContextBox, styles.Cyan)}>
            <div>
              <span className={styles.LabelPrimary}>Outer Context Menu</span>
              <span className={styles.LabelSecondary}>Right-click me</span>

              <ContextMenu.Root>
                <ContextMenu.Trigger
                  className={clsx(styles.ContextBox, styles.Cyan, styles.ContextBoxCenter)}
                >
                  <div>
                    <span className={styles.LabelPrimary}>Inner Context Menu</span>
                    <span className={styles.LabelSecondary}>Right-click me</span>

                    <Popover.Root>
                      <Popover.Trigger className={clsx(menuStyles.Button, styles.PopoverTrigger)}>
                        Open popover
                      </Popover.Trigger>
                      <Popover.Portal>
                        <Popover.Positioner sideOffset={8}>
                          <Popover.Popup className={clsx(menuStyles.Surface, styles.PopoverPopup)}>
                            <div className={styles.PopoverPopupBody}>
                              <Menu.Root>
                                <Menu.Trigger className={menuStyles.Button}>
                                  Open Actions Menu
                                </Menu.Trigger>
                                <Menu.Portal>
                                  <Menu.Positioner className={menuStyles.Positioner} side="top">
                                    <Menu.Popup className={clsx(menuStyles.Popup, styles.Popup180)}>
                                      <Menu.Item className={menuStyles.Item}>Menu Action</Menu.Item>
                                    </Menu.Popup>
                                  </Menu.Positioner>
                                </Menu.Portal>
                              </Menu.Root>

                              <ContextMenu.Root>
                                <ContextMenu.Trigger
                                  className={clsx(styles.ContextBoxInner, styles.Red)}
                                >
                                  <span className={styles.LabelPrimary}>Popover Context Menu</span>
                                  <span className={styles.LabelSecondary}>Right-click me!</span>
                                </ContextMenu.Trigger>
                                <ContextMenu.Portal>
                                  <ContextMenu.Positioner className={menuStyles.Positioner}>
                                    <ContextMenu.Popup
                                      className={clsx(menuStyles.Popup, styles.Popup180)}
                                    >
                                      <ContextMenu.Item className={menuStyles.Item}>
                                        Popover context Action 1
                                      </ContextMenu.Item>
                                    </ContextMenu.Popup>
                                  </ContextMenu.Positioner>
                                </ContextMenu.Portal>
                              </ContextMenu.Root>
                            </div>
                          </Popover.Popup>
                        </Popover.Positioner>
                      </Popover.Portal>
                    </Popover.Root>
                  </div>
                </ContextMenu.Trigger>
                <ContextMenu.Portal>
                  <ContextMenu.Positioner className={menuStyles.Positioner}>
                    <ContextMenu.Popup className={clsx(menuStyles.Popup, styles.Popup220)}>
                      <ContextMenu.Item className={menuStyles.Item}>Inner Action</ContextMenu.Item>
                    </ContextMenu.Popup>
                  </ContextMenu.Positioner>
                </ContextMenu.Portal>
              </ContextMenu.Root>
            </div>
          </ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner className={menuStyles.Positioner}>
              <ContextMenu.Popup className={clsx(menuStyles.Popup, styles.Popup220)}>
                <ContextMenu.Item className={menuStyles.Item}>Outer Action</ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      </section>

      {/* Scenario 5: Disabled context menu */}
      <section className={styles.Section}>
        <h2 className={styles.SectionTitle}>5. Disabled Context Menu</h2>
        <p className={styles.Description}>
          Toggle the checkbox to disable the context menu. When disabled, right-clicking will not
          open the menu.
        </p>

        <label className={styles.DisabledToggle}>
          <input
            type="checkbox"
            checked={disabled}
            onChange={(event) => setDisabled(event.target.checked)}
            className={styles.DisabledCheckbox}
          />
          <span className={styles.DisabledLabel}>Disable context menu</span>
        </label>

        <ContextMenu.Root disabled={disabled}>
          <ContextMenu.Trigger
            className={clsx(styles.ContextBox, disabled ? styles.Disabled : styles.Indigo)}
          >
            <div>
              <span className={styles.LabelPrimary}>Right-click here</span>
              <span className={styles.LabelSecondary}>
                {disabled ? 'Context menu is disabled' : 'Context menu will open on right-click'}
              </span>
            </div>
          </ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner className={menuStyles.Positioner}>
              <ContextMenu.Popup className={clsx(menuStyles.Popup, styles.Popup180)}>
                <ContextMenu.Item className={menuStyles.Item}>Cut</ContextMenu.Item>
                <ContextMenu.Item className={menuStyles.Item}>Copy</ContextMenu.Item>
                <ContextMenu.Item className={menuStyles.Item}>Paste</ContextMenu.Item>
                <ContextMenu.Separator className={menuStyles.Separator} />
                <ContextMenu.Item className={menuStyles.Item}>Select All</ContextMenu.Item>
                <ContextMenu.Separator className={menuStyles.Separator} />
                <ContextMenu.Item className={clsx(menuStyles.Item, styles.ItemDanger)}>
                  Delete
                </ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      </section>
    </div>
  );
}

function ChevronRightIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
      <path d="M3.5 9L7.5 5L3.5 1" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
