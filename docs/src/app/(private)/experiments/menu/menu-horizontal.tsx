'use client';
import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import menuStyles from './menu.module.css';
import styles from './menu-horizontal.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function NestedMenu() {
  const createHandleMenuClick = (menuItem: string) => {
    return () => {
      console.log(`Clicked on ${menuItem}`);
    };
  };

  const containerRef = React.useRef<HTMLDivElement>(null);

  return (
    <React.Fragment>
      <ExperimentHeader align="center" title="Horizontal menu">
        Move between items with the left and right arrow keys. Press Enter to open a submenu.
      </ExperimentHeader>
      <div className={styles.Container}>
        <div ref={containerRef} className={styles.Anchor} />
        <Menu.Root orientation="horizontal" open modal={false}>
          <Menu.Portal>
            <Menu.Positioner side="bottom" align="center" sideOffset={6} anchor={containerRef}>
              <Menu.Popup className={`${menuStyles.Popup} ${styles.MenuRootPopup}`}>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger openOnHover={false} className={menuStyles.SubmenuTrigger}>
                    Text color
                  </Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner align="start" side="bottom" sideOffset={12}>
                      <Menu.Popup className={menuStyles.Popup}>
                        <Menu.Item
                          onClick={createHandleMenuClick('Text color/Black')}
                          className={menuStyles.Item}
                        >
                          Black
                        </Menu.Item>
                        <Menu.Item
                          onClick={createHandleMenuClick('Text color/Dark grey')}
                          className={menuStyles.Item}
                        >
                          Dark grey
                        </Menu.Item>
                        <Menu.Item
                          onClick={createHandleMenuClick('Text color/Accent')}
                          className={menuStyles.Item}
                        >
                          Accent
                        </Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>

                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger openOnHover={false} className={menuStyles.SubmenuTrigger}>
                    Style
                  </Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner align="start" side="bottom" sideOffset={12}>
                      <Menu.Popup className={menuStyles.Popup}>
                        <Menu.SubmenuRoot>
                          <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
                            Heading
                          </Menu.SubmenuTrigger>
                          <Menu.Portal>
                            <Menu.Positioner align="start" side="right" sideOffset={12}>
                              <Menu.Popup className={menuStyles.Popup}>
                                <Menu.Item
                                  onClick={createHandleMenuClick('Style/Heading/Level 1')}
                                  className={menuStyles.Item}
                                >
                                  Level 1
                                </Menu.Item>
                                <Menu.Item
                                  onClick={createHandleMenuClick('Style/Heading/Level 2')}
                                  className={menuStyles.Item}
                                >
                                  Level 2
                                </Menu.Item>
                                <Menu.Item
                                  onClick={createHandleMenuClick('Style/Heading/Level 3')}
                                  className={menuStyles.Item}
                                >
                                  Level 3
                                </Menu.Item>
                              </Menu.Popup>
                            </Menu.Positioner>
                          </Menu.Portal>
                        </Menu.SubmenuRoot>
                        <Menu.Item
                          onClick={createHandleMenuClick('Style/Paragraph')}
                          className={menuStyles.Item}
                        >
                          Paragraph
                        </Menu.Item>
                        <Menu.SubmenuRoot disabled>
                          <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
                            List
                          </Menu.SubmenuTrigger>
                          <Menu.Portal>
                            <Menu.Positioner align="start" side="bottom" sideOffset={12}>
                              <Menu.Popup className={menuStyles.Popup}>
                                <Menu.Item
                                  onClick={createHandleMenuClick('Style/List/Ordered')}
                                  className={menuStyles.Item}
                                >
                                  Ordered
                                </Menu.Item>
                                <Menu.Item
                                  onClick={createHandleMenuClick('Style/List/Unordered')}
                                  className={menuStyles.Item}
                                >
                                  Unordered
                                </Menu.Item>
                              </Menu.Popup>
                            </Menu.Positioner>
                          </Menu.Portal>
                        </Menu.SubmenuRoot>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </div>
    </React.Fragment>
  );
}
