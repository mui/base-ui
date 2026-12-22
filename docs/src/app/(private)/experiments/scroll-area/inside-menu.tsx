'use client';

import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import { ScrollArea } from '@base-ui/react/scroll-area';
import menuStyles from '../../../(docs)/react/components/menu/demos/submenu/css-modules/index.module.css';
import scrollStyles from './scroll-area.module.css';
import styles from './inside-menu.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function ExampleMenu() {
  return (
    <Menu.Root>
      <ExperimentHeader title="Scroll area in a menu">
        Scroll through the menu, then use the arrow keys to move past the last visible item.
      </ExperimentHeader>
      <Menu.Trigger className={menuStyles.Button}>
        Song <ChevronDownIcon />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className={menuStyles.Positioner} sideOffset={8}>
          <Menu.Popup className={menuStyles.Popup}>
            <Menu.Arrow className={styles.Arrow}>
              <ArrowSvg />
            </Menu.Arrow>
            <ScrollArea.Root>
              <ScrollArea.Viewport className={styles.Viewport} tabIndex={-1}>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
                    Submenu
                    <ChevronRightIcon />
                  </Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner
                      className={menuStyles.Positioner}
                      alignOffset={-4}
                      sideOffset={-4}
                    >
                      <Menu.Popup className={menuStyles.Popup}>
                        <Menu.Item className={menuStyles.Item}>Get Up!</Menu.Item>
                        <Menu.Item className={menuStyles.Item}>Inside Out</Menu.Item>
                        <Menu.Item className={menuStyles.Item}>Night Beats</Menu.Item>
                        <Menu.Separator className={menuStyles.Separator} />
                        <Menu.Item className={menuStyles.Item}>New playlist…</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>

                {Array.from({ length: 100 }, (_, i) => (
                  <Menu.Item className={menuStyles.Item} key={`random-item-${i + 1}`}>
                    Item {i + 1}
                  </Menu.Item>
                ))}
              </ScrollArea.Viewport>
              <ScrollArea.Scrollbar
                className={`${scrollStyles.VerticalScrollbar} ${styles.Scrollbar}`}
              >
                <ScrollArea.Thumb className={scrollStyles.VerticalThumb} />
              </ScrollArea.Scrollbar>
            </ScrollArea.Root>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function ArrowSvg(props: React.ComponentProps<'svg'>) {
  return (
    <svg width="20" height="10" viewBox="0 0 20 10" fill="none" {...props}>
      <path d="M1 9 10 1 19 9" className={styles.ArrowFill} stroke="currentColor" />
    </svg>
  );
}

function ChevronDownIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" {...props}>
      <path d="M1 3.5L5 7.5L9 3.5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function ChevronRightIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" {...props}>
      <path d="M3.5 9L7.5 5L3.5 1" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
