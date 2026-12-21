'use client';
import * as React from 'react';
import clsx from 'clsx';
import { DirectionProvider, useDirection } from '@base-ui/react/direction-provider';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';
import { PreviewCard } from '@base-ui/react/preview-card';
import menuStyles from '../menu/menu.module.css';
import c from './rtl.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

const dir = 'rtl';

export default function RtlNestedMenu() {
  const createHandleMenuClick = (menuItem: string) => {
    return () => {
      console.log(`Clicked on ${menuItem}`);
    };
  };

  return (
    <React.Fragment>
      <ExperimentHeader align="center" title="Right-to-left popups">
        Open the Style submenu, hover over the preview link and compare which side each popup uses.
      </ExperimentHeader>
      <div className={c.rtl} dir={dir}>
        <DirectionProvider direction={dir}>
          <Menu.Root>
            <Menu.Trigger className={menuStyles.Button}>Menu.Trigger</Menu.Trigger>
            <Menu.Portal>
              <MenuPositioner side="bottom" align="start" sideOffset={8}>
                <Menu.Popup className={menuStyles.Popup}>
                  <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
                      Text color
                    </Menu.SubmenuTrigger>
                    <Menu.Portal>
                      <MenuPositioner align="start" side="inline-end">
                        <Menu.Popup className={menuStyles.Popup}>
                          <Menu.Item
                            className={menuStyles.Item}
                            onClick={createHandleMenuClick('Text color/Black')}
                          >
                            Black
                          </Menu.Item>
                          <Menu.Item
                            className={menuStyles.Item}
                            onClick={createHandleMenuClick('Text color/Dark grey')}
                          >
                            Dark grey
                          </Menu.Item>
                          <Menu.Item
                            className={menuStyles.Item}
                            onClick={createHandleMenuClick('Text color/Accent')}
                          >
                            Accent
                          </Menu.Item>
                        </Menu.Popup>
                      </MenuPositioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>

                  <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
                      Style
                    </Menu.SubmenuTrigger>
                    <Menu.Portal>
                      <MenuPositioner align="start" side="inline-end">
                        <Menu.Popup className={menuStyles.Popup}>
                          <Menu.SubmenuRoot>
                            <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
                              Heading
                            </Menu.SubmenuTrigger>
                            <Menu.Portal>
                              <MenuPositioner align="start" side="inline-end">
                                <Menu.Popup className={menuStyles.Popup}>
                                  <Menu.Item
                                    className={menuStyles.Item}
                                    onClick={createHandleMenuClick('Style/Heading/Level 1')}
                                  >
                                    Level 1
                                  </Menu.Item>
                                  <Menu.Item
                                    className={menuStyles.Item}
                                    onClick={createHandleMenuClick('Style/Heading/Level 2')}
                                  >
                                    Level 2
                                  </Menu.Item>
                                  <Menu.Item
                                    className={menuStyles.Item}
                                    onClick={createHandleMenuClick('Style/Heading/Level 3')}
                                  >
                                    Level 3
                                  </Menu.Item>
                                </Menu.Popup>
                              </MenuPositioner>
                            </Menu.Portal>
                          </Menu.SubmenuRoot>
                          <Menu.Item
                            className={menuStyles.Item}
                            onClick={createHandleMenuClick('Style/Paragraph')}
                          >
                            Paragraph
                          </Menu.Item>
                          <Menu.SubmenuRoot>
                            <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
                              List
                            </Menu.SubmenuTrigger>
                            <Menu.Portal>
                              <MenuPositioner align="start" side="inline-end">
                                <Menu.Popup className={menuStyles.Popup}>
                                  <Menu.Item
                                    className={menuStyles.Item}
                                    onClick={createHandleMenuClick('Style/List/Ordered')}
                                  >
                                    Ordered
                                  </Menu.Item>
                                  <Menu.Item
                                    className={menuStyles.Item}
                                    onClick={createHandleMenuClick('Style/List/Unordered')}
                                  >
                                    Unordered
                                  </Menu.Item>
                                </Menu.Popup>
                              </MenuPositioner>
                            </Menu.Portal>
                          </Menu.SubmenuRoot>
                        </Menu.Popup>
                      </MenuPositioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>

                  <Menu.Item
                    className={menuStyles.Item}
                    onClick={createHandleMenuClick('Clear formatting')}
                  >
                    Clear formatting
                  </Menu.Item>
                </Menu.Popup>
              </MenuPositioner>
            </Menu.Portal>
          </Menu.Root>

          <PreviewCard.Root>
            <PreviewCard.Trigger href="#" className={menuStyles.Button}>
              PreviewCard.Trigger
            </PreviewCard.Trigger>
            <PreviewCard.Portal>
              <PreviewCardPositioner sideOffset={8} side="inline-end" align="center">
                <PreviewCard.Popup className={clsx(menuStyles.Surface, c.preview)}>
                  <img
                    className={c.avatar}
                    src="/static/logo.svg"
                    alt="Base UI Logo"
                    width={80}
                    height={80}
                  />
                  <h2>Base UI</h2>
                  <p>Unstyled React components and hooks (@base-ui/react), by @MUI_hq.</p>
                  <div className={c.stats}>
                    <span>
                      <strong>1</strong> Following
                    </span>
                    <span>
                      <strong>1,000</strong> Followers
                    </span>
                  </div>
                  <PreviewCard.Arrow className={menuStyles.Arrow} />
                </PreviewCard.Popup>
              </PreviewCardPositioner>
            </PreviewCard.Portal>
          </PreviewCard.Root>

          <Popover.Root>
            <Popover.Trigger className={menuStyles.Button}>Popover.Trigger</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner dir={dir} sideOffset={8} side="inline-end">
                <Popover.Popup className={clsx(menuStyles.Surface, c.popover)}>
                  <Popover.Title>Popover Title</Popover.Title>
                  <Popover.Description className={c.description}>
                    Popover Description
                  </Popover.Description>
                  <Popover.Arrow className={menuStyles.Arrow} />
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </DirectionProvider>
      </div>
    </React.Fragment>
  );
}

function MenuPositioner({ className, ...props }: Menu.Positioner.Props) {
  const direction = useDirection();
  return (
    <Menu.Positioner
      className={clsx(menuStyles.Positioner, className)}
      dir={direction}
      {...props}
    />
  );
}

function PreviewCardPositioner({ className, ...props }: PreviewCard.Positioner.Props) {
  const direction = useDirection();
  return (
    <PreviewCard.Positioner
      className={clsx(menuStyles.Positioner, className)}
      dir={direction}
      {...props}
    />
  );
}
