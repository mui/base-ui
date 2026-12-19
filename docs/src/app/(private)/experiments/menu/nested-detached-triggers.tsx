'use client';
import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import { Menubar } from '@base-ui/react/menubar';
import { Toolbar } from '@base-ui/react/toolbar';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { StoreInspector } from '@base-ui/utils/store';
import menuStyles from './menu.module.css';
import styles from './nested-detached-triggers.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

const contents = {
  Library: [
    { type: 'item', label: 'Add to Library' },
    {
      type: 'submenu',
      label: 'Add to Playlist',
      menu: [
        { type: 'item', label: 'Favorites' },
        { type: 'item', label: 'Chill Vibes' },
        { type: 'item', label: 'Workout Mix' },
      ],
    },
    { type: 'separator' },
    { type: 'item', label: "Favorite (don't close on click)", closeOnClick: false },
    {
      type: 'submenu',
      label: 'Share',
      menu: [
        { type: 'item', label: 'Copy Link' },
        {
          type: 'submenu',
          label: 'Social Media',
          menu: [
            { type: 'item', label: 'Facebook' },
            { type: 'item', label: 'Twitter' },
            { type: 'item', label: 'Instagram' },
          ],
        },
      ],
    },
  ] as MenuContentItem[],
  Playback: [
    { type: 'item', label: 'Play Next' },
    { type: 'item', label: 'Play Last' },
    { type: 'separator' },
    { type: 'item', label: 'Play on Device' },
    { type: 'item', label: 'Download for Offline' },
  ] as MenuContentItem[],
  Sharing: [
    { type: 'item', label: 'Start Radio' },
    { type: 'item', label: 'Create Station' },
    { type: 'separator' },
    { type: 'item', label: 'Follow Artist' },
    { type: 'item', label: 'View Artist' },
  ] as MenuContentItem[],
};

const topLevelContentKeys: ContentKey[] = Object.keys(contents) as ContentKey[];

export default function Experiment() {
  const menu1Handle = useRefWithInit(() => Menu.createHandle<ContentKey>()).current;

  return (
    <div className={styles.Page}>
      <ExperimentHeader align="start" title="Nested menus with detached triggers">
        Open the same menu from a menubar, a toolbar and a standalone trigger.
      </ExperimentHeader>
      <StoreInspector handle={menu1Handle} />

      <h2>In Menubar</h2>
      <div>
        <h3>Detached</h3>
        <Menubar className={styles.Menubar}>
          {topLevelContentKeys.map((contentKey) => (
            <Menu.Trigger
              className={menuStyles.BarTrigger}
              handle={menu1Handle}
              payload={contentKey}
              key={contentKey}
            >
              {contentKey}
            </Menu.Trigger>
          ))}
        </Menubar>

        <h3>Multiple contained</h3>
        <Menubar className={styles.Menubar}>
          <ReusableMenu>
            {topLevelContentKeys.map((contentKey) => (
              <Menu.Trigger className={menuStyles.BarTrigger} payload={contentKey} key={contentKey}>
                {contentKey}
              </Menu.Trigger>
            ))}
          </ReusableMenu>
        </Menubar>

        <h2>In Toolbar</h2>
        <Toolbar.Root className={styles.Toolbar}>
          {topLevelContentKeys.map((contentKey) => (
            <Toolbar.Button
              key={contentKey}
              render={
                <Menu.Trigger
                  className={menuStyles.BarTrigger}
                  handle={menu1Handle}
                  payload={contentKey}
                  key={contentKey}
                />
              }
            >
              {contentKey}
            </Toolbar.Button>
          ))}
        </Toolbar.Root>

        <Toolbar.Root className={styles.Toolbar}>
          {topLevelContentKeys.map((contentKey) => (
            <Toolbar.Button
              key={contentKey}
              render={
                <Menu.Trigger
                  className={menuStyles.BarTrigger}
                  handle={menu1Handle}
                  payload={contentKey}
                  key={contentKey}
                />
              }
            >
              {contentKey}
            </Toolbar.Button>
          ))}
        </Toolbar.Root>

        <h2>Standalone</h2>
        <div className={styles.StandaloneTriggerContainer}>
          {topLevelContentKeys.map((contentKey) => (
            <Menu.Trigger
              className={menuStyles.Button}
              handle={menu1Handle}
              payload={contentKey}
              key={contentKey}
            >
              {contentKey}
            </Menu.Trigger>
          ))}
        </div>

        <ReusableMenu handle={menu1Handle} />
      </div>
    </div>
  );
}

function ReusableMenu(props: { handle?: Menu.Handle<ContentKey>; children?: React.ReactNode }) {
  const { handle, children } = props;

  return (
    <Menu.Root handle={handle}>
      {({ payload: contentKey }) => {
        const items = contentKey ? contents[contentKey] : undefined;
        return (
          <React.Fragment>
            {children}
            <Menu.Portal>
              <Menu.Positioner sideOffset={8} className={menuStyles.Positioner}>
                <Menu.Popup className={menuStyles.Popup}>
                  <Menu.Arrow className={menuStyles.Arrow} />
                  {items ? (
                    items.map((item, index) => renderMenuContentItem(item, `item-${index}`))
                  ) : (
                    <div className={styles.MenuSection}>No content for this trigger.</div>
                  )}
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </React.Fragment>
        );
      }}
    </Menu.Root>
  );
}

type MenuContentRegularItem = {
  type: 'item';
  label: string;
  disabled?: boolean;
  closeOnClick?: boolean;
  onClick?: () => void;
};

type MenuContentSeparator = { type: 'separator' };

type MenuContentSubmenu = {
  type: 'submenu';
  label: string;
  menu: MenuContentItem[];
};

type MenuContentItem = MenuContentRegularItem | MenuContentSeparator | MenuContentSubmenu;

type ContentKey = keyof typeof contents;

function renderMenuContentItem(item: MenuContentItem, key: string) {
  switch (item.type) {
    case 'item':
      return (
        <Menu.Item
          className={menuStyles.Item}
          disabled={item.disabled}
          closeOnClick={item.closeOnClick}
          onClick={item.onClick ?? (() => console.log('Clicked on', item.label))}
          key={key}
        >
          {item.label}
        </Menu.Item>
      );
    case 'separator':
      return <Menu.Separator className={menuStyles.Separator} key={key} />;
    case 'submenu':
      return (
        <Menu.SubmenuRoot key={key}>
          <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
            {item.label}
            <ChevronRightIcon />
          </Menu.SubmenuTrigger>
          <Menu.Portal>
            <Menu.Positioner className={menuStyles.Positioner} alignOffset={-4} sideOffset={-4}>
              <Menu.Popup className={menuStyles.Popup}>
                {item.menu.map((subItem, subIndex) =>
                  renderMenuContentItem(subItem, `${key}.${subIndex}`),
                )}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.SubmenuRoot>
      );
    default:
      return null;
  }
}

function ChevronRightIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" {...props}>
      <path d="M3.5 9L7.5 5L3.5 1" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
