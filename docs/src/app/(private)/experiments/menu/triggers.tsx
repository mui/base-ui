'use client';
import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import { StoreInspector } from '@base-ui/utils/store';
import viewportStyles from 'docs/src/app/(docs)/react/components/menu/demos/detached-triggers-full/css-modules/index.module.css';
import type { SettingsMetadata } from '../_components/SettingsPanel';
import { useExperimentSettings } from '../_components/SettingsPanel';
import menuStyles from './menu.module.css';
import styles from './triggers.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

interface Settings {
  openOnHover: boolean;
  delay: number;
  closeDelay: number;
  side: Menu.Positioner.Props['side'];
  modal: boolean;
  keepMounted: boolean;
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

type ContentKey = keyof typeof contents;

const menu1 = Menu.createHandle<ContentKey>();
const menu2 = Menu.createHandle<ContentKey>();

export default function MenuTriggers() {
  const { settings } = useExperimentSettings<Settings>();

  const [singleTriggerOpen, setSingleTriggerOpen] = React.useState(false);

  const [controlledWithinRootOpen, setControlledWithinRootOpen] = React.useState(false);
  const [controlledWithinRootTriggerId, setControlledWithinRootTriggerId] = React.useState<
    string | null
  >(null);

  const [controlledDetachedOpen, setControlledDetachedOpen] = React.useState(false);
  const [controlledDetachedTriggerId, setControlledDetachedTriggerId] = React.useState<
    string | null
  >(null);

  return (
    <div className={styles.Page}>
      <ExperimentHeader align="start" title="Menu triggers">
        Switch triggers with the menu open and compare controlled and uncontrolled menus.
      </ExperimentHeader>

      <h2>Uncontrolled, single trigger</h2>
      <div className={styles.Container}>
        <Menu.Root modal={settings.modal}>
          <StyledTrigger>Library</StyledTrigger>
          {renderMenuContent('Library', settings)}
        </Menu.Root>
        <Menu.Root modal={settings.modal}>
          <StyledTrigger>Playback</StyledTrigger>
          {renderMenuContent('Playback', settings)}
        </Menu.Root>
        <Menu.Root modal={settings.modal}>
          <StyledTrigger>Sharing</StyledTrigger>
          {renderMenuContent('Sharing', settings)}
        </Menu.Root>
      </div>

      <h2>Controlled, single trigger</h2>
      <div className={styles.Container}>
        <Menu.Root
          modal={settings.modal}
          open={singleTriggerOpen}
          onOpenChange={(nextOpen) => setSingleTriggerOpen(nextOpen)}
        >
          <StyledTrigger>Library</StyledTrigger>
          {renderMenuContent('Library', settings)}
        </Menu.Root>
        <button
          type="button"
          className={menuStyles.Button}
          onClick={() => setSingleTriggerOpen(true)}
        >
          Open externally
        </button>
      </div>

      <h2>Uncontrolled, multiple triggers within Root</h2>
      <div className={styles.Container}>
        <Menu.Root modal={settings.modal}>
          {({ payload }) => (
            <React.Fragment>
              <StyledTrigger payload={'Library'} />
              <StyledTrigger payload={'Playback'} />
              <StyledTrigger payload={'Sharing'} />
              {renderMenuContent(payload as ContentKey, settings)}
            </React.Fragment>
          )}
        </Menu.Root>
      </div>

      <h2>Controlled, multiple triggers within Root</h2>
      <div className={styles.Container}>
        <Menu.Root
          modal={settings.modal}
          open={controlledWithinRootOpen}
          onOpenChange={(open, eventDetails) => {
            setControlledWithinRootOpen(open);
            setControlledWithinRootTriggerId(eventDetails.trigger?.id ?? null);
          }}
          triggerId={controlledWithinRootTriggerId}
        >
          {({ payload }) => (
            <React.Fragment>
              <StyledTrigger payload={'Library'} />
              <StyledTrigger payload={'Playback'} id="within-root-second-trigger" />
              <StyledTrigger payload={'Sharing'} />
              {renderMenuContent(payload as ContentKey, settings)}
            </React.Fragment>
          )}
        </Menu.Root>
        <button
          type="button"
          className={menuStyles.Button}
          onClick={() => {
            setControlledWithinRootOpen(true);
            setControlledWithinRootTriggerId('within-root-second-trigger');
          }}
        >
          Open externally (2nd trigger)
        </button>
      </div>

      <h2>Uncontrolled, detached triggers</h2>
      <StoreInspector handle={menu1} title="Uncontrolled, detached triggers" />
      <div className={styles.Container}>
        <StyledMenu handle={menu1} />
        <StyledTrigger handle={menu1} payload={'Library' as const} />
        <StyledTrigger handle={menu1} payload={'Playback' as const} />
        <StyledTrigger handle={menu1} payload={'Sharing' as const} />
      </div>

      <h2>Controlled, detached triggers</h2>
      <StoreInspector handle={menu2} title="Controlled, detached triggers" />
      <div className={styles.Container}>
        <StyledMenu
          handle={menu2}
          open={controlledDetachedOpen}
          triggerId={controlledDetachedTriggerId}
          onOpenChange={(open, eventDetails) => {
            setControlledDetachedOpen(open);
            setControlledDetachedTriggerId(eventDetails.trigger?.id ?? null);
          }}
        />
        <StyledTrigger handle={menu2} payload={'Library' as const} />
        <StyledTrigger handle={menu2} payload={'Playback' as const} id="detached-second-trigger" />
        <StyledTrigger handle={menu2} payload={'Sharing' as const} />
        <button
          type="button"
          className={menuStyles.Button}
          onClick={() => {
            setControlledDetachedOpen(true);
            setControlledDetachedTriggerId('detached-second-trigger');
          }}
        >
          Open externally (2nd trigger)
        </button>
        <button
          type="button"
          className={menuStyles.Button}
          onClick={() => {
            menu2.open('detached-second-trigger');
          }}
        >
          Open via handle (2nd trigger)
        </button>
      </div>
    </div>
  );
}

type StyledMenuProps<Payload> = Pick<
  Menu.Root.Props<Payload>,
  'handle' | 'open' | 'onOpenChange' | 'triggerId'
>;

function StyledMenu(props: StyledMenuProps<ContentKey>) {
  const { handle, open, onOpenChange, triggerId } = props;
  const { settings } = useExperimentSettings<Settings>();

  return (
    <Menu.Root
      handle={handle}
      open={open}
      onOpenChange={onOpenChange}
      triggerId={triggerId}
      modal={settings.modal}
    >
      {({ payload }) => renderMenuContent(payload as ContentKey, settings)}
    </Menu.Root>
  );
}

type MenuTriggerPropsWithFeatures<Payload> = Menu.Trigger.Props<Payload> & {
  handle?: Menu.Handle<Payload>;
  payload?: Payload;
};

function StyledTrigger(
  props: MenuTriggerPropsWithFeatures<ContentKey> & React.RefAttributes<HTMLButtonElement>,
) {
  const { settings } = useExperimentSettings<Settings>();
  const { className, children, payload, ...restProps } = props;

  const triggerProps: Menu.Trigger.Props<ContentKey> = {
    ...restProps,
    className: [menuStyles.Button, className].filter(Boolean).join(' '),
    openOnHover: settings.openOnHover,
    delay: settings.delay,
    closeDelay: settings.closeDelay,
    payload,
  };

  const content = payload ?? children;

  return (
    <Menu.Trigger {...triggerProps}>
      {content}
      <ChevronDownIcon className={menuStyles.ButtonIcon} />
    </Menu.Trigger>
  );
}

function renderMenuContent(contentKey: ContentKey | undefined, settings: Settings) {
  const items = contentKey ? contents[contentKey] : undefined;

  return (
    <Menu.Portal keepMounted={settings.keepMounted}>
      <Menu.Positioner
        sideOffset={8}
        className={`${menuStyles.Positioner} ${viewportStyles.Positioner}`}
        side={settings.side}
      >
        <Menu.Popup
          className={`${menuStyles.Surface} ${viewportStyles.Popup} ${styles.ViewportPopup}`}
        >
          <Menu.Arrow className={menuStyles.Arrow} />
          <Menu.Viewport className={viewportStyles.Viewport}>
            {items ? (
              items.map((item, index) => renderMenuContentItem(item, `item-${index}`))
            ) : (
              <div className={styles.MenuSection}>No content for this trigger.</div>
            )}
          </Menu.Viewport>
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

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

export const settingsMetadata: SettingsMetadata<Settings> = {
  openOnHover: {
    type: 'boolean',
    label: 'Open on hover',
  },
  delay: {
    type: 'number',
    label: 'Delay',
    default: 100,
  },
  closeDelay: {
    type: 'number',
    label: 'Close Delay',
    default: 0,
  },
  side: {
    type: 'string',
    label: 'Side',
    options: ['top', 'bottom', 'inline-start', 'inline-end'],
    default: 'bottom',
  },
  modal: {
    type: 'boolean',
    label: 'Modal',
    default: false,
  },
  keepMounted: {
    type: 'boolean',
    label: 'Keep mounted',
    default: false,
  },
};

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
