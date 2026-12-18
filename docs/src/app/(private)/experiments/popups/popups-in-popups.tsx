'use client';

import * as React from 'react';
import { Combobox } from '@base-ui/react/combobox';
import { Select } from '@base-ui/react/select';
import { Menu } from '@base-ui/react/menu';
import { Drawer } from '@base-ui/react/drawer';
import { Dialog } from '@base-ui/react/dialog';
import { Tooltip } from '@base-ui/react/tooltip';
import shared from './shared.module.css';
import styles from './popups-in-popups.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function PopupsInPopups() {
  const [modal, setModal] = React.useState(true);
  const [withBackdrop, setWithBackdrop] = React.useState(true);

  return (
    <React.Fragment>
      <ExperimentHeader title="Nested popups">
        Open the dialog and try the controls inside it. Press Escape to dismiss one layer at a time.
      </ExperimentHeader>
      <div className={shared.Stack}>
        <label>
          <input
            type="checkbox"
            checked={modal}
            onChange={(event) => setModal(event.target.checked)}
          />{' '}
          Modal
        </label>
        <label>
          <input
            type="checkbox"
            checked={withBackdrop}
            onChange={() => setWithBackdrop(!withBackdrop)}
          />{' '}
          With backdrop
        </label>
        <DialogDemo modal={modal} withBackdrop={withBackdrop} />
      </div>
    </React.Fragment>
  );
}

function DialogDemo({ modal, withBackdrop }: Props & { withBackdrop: boolean }) {
  return (
    <Dialog.Root modal={modal}>
      <Dialog.Trigger className={shared.Button}>Open dialog</Dialog.Trigger>

      {withBackdrop && <Dialog.Backdrop className={styles.DialogBackdrop} />}

      <Dialog.Portal>
        <Dialog.Popup className={styles.DialogPopup}>
          <Dialog.Title className={styles.DialogTitle}>Popup playground</Dialog.Title>
          <Dialog.Description className={styles.DialogDescription}>
            Test dialog, drawer, and nested portaled popups with the same hero-demo styling as the
            public docs.
          </Dialog.Description>
          <PopupDemoContent
            modal={modal}
            withBackdrop={withBackdrop}
            closeButton={<Dialog.Close className={shared.Button}>Cancel</Dialog.Close>}
          />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function NestedDrawerDemo({ modal, withBackdrop }: Props & { withBackdrop: boolean }) {
  return (
    <Drawer.Root modal={modal} swipeDirection="down">
      <Drawer.Trigger className={shared.Button}>Open drawer</Drawer.Trigger>

      <Drawer.Portal>
        {withBackdrop ? <Drawer.Backdrop className={styles.DrawerBackdrop} /> : null}
        <Drawer.Viewport className={styles.DrawerViewport}>
          <Drawer.Popup className={styles.DrawerPopup}>
            <div className={styles.DrawerHandle} />
            <Drawer.Content className={styles.DrawerContent}>
              <Drawer.Title className={styles.DrawerTitle}>Nested drawer</Drawer.Title>
              <Drawer.Description className={styles.DrawerDescription}>
                This drawer sits inside the dialog so you can test portaled popups in both layers.
              </Drawer.Description>
              <PopupDemoContent
                modal={modal}
                withBackdrop={withBackdrop}
                closeButton={<Drawer.Close className={shared.Button}>Close</Drawer.Close>}
                controlsClassName={styles.DrawerControls}
              />
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function PopupDemoContent({
  modal,
  withBackdrop,
  closeButton,
  controlsClassName = styles.DialogControls,
}: Props & {
  withBackdrop: boolean;
  closeButton: React.ReactNode;
  controlsClassName?: string;
}) {
  return (
    <React.Fragment>
      <div className={styles.PopupGrid}>
        <SelectDemo modal={modal} />
        <MenuDemo modal={modal} />
        <ExampleCombobox />
      </div>
      <div className={styles.NestedTriggerRow}>
        <NestedDrawerDemo modal={modal} withBackdrop={withBackdrop} />
      </div>
      <div className={controlsClassName}>{closeButton}</div>
    </React.Fragment>
  );
}

function SelectDemo({ modal }: Props) {
  return (
    <div className={shared.Field}>
      <Select.Root modal={modal} defaultValue={fontOptions[0].value} items={fontOptions}>
        <Select.Label className={styles.Label}>Font</Select.Label>
        <Tooltip.Root>
          <Select.Trigger render={<Tooltip.Trigger className={shared.Select} />} nativeButton>
            <Select.Value className={styles.Value} placeholder="Select font" />
            <Select.Icon className={styles.SelectIcon}>
              <ChevronUpDownIcon />
            </Select.Icon>
          </Select.Trigger>
          <Tooltip.Portal>
            <Tooltip.Positioner sideOffset={10}>
              <Tooltip.Popup className={shared.Tooltip}>Choose a font</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>

        <Select.Portal>
          <Select.Positioner
            sideOffset={8}
            className={styles.SelectPositioner}
            alignItemWithTrigger={false}
          >
            <Select.Popup className={shared.SelectPopup}>
              <Select.ScrollUpArrow className={styles.SelectScrollArrow} />
              <Select.List className={styles.SelectList}>
                {fontOptions.map((option) => (
                  <Select.Item key={option.value} className={shared.Option} value={option.value}>
                    <Select.ItemIndicator className={shared.Indicator}>
                      <CheckIcon />
                    </Select.ItemIndicator>
                    <Select.ItemText className={shared.ItemText}>{option.label}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.List>
              <Select.ScrollDownArrow className={styles.SelectScrollArrow} />
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}

const createHandleMenuClick = (menuItem: string) => {
  return () => {
    console.log(`Clicked on ${menuItem}`);
  };
};

function MenuDemo({ modal }: Props) {
  return (
    <Menu.Root modal={modal}>
      <Menu.Trigger className={shared.Button}>
        Format <ChevronDownIcon className={styles.ButtonIcon} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="start" sideOffset={8} className={shared.Positioner}>
          <Menu.Popup className={shared.MenuPopup}>
            <Menu.Arrow className={shared.Arrow} />
            <div className={styles.MenuList}>
              <Menu.SubmenuRoot closeParentOnEsc={false}>
                <Menu.SubmenuTrigger className={shared.SubmenuTrigger}>
                  Text color
                </Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner
                    align="start"
                    side="right"
                    sideOffset={12}
                    className={shared.Positioner}
                  >
                    <Menu.Popup className={`${shared.MenuPopup} ${styles.MenuPopup}`}>
                      {textColors.map((color) => (
                        <Menu.Item
                          key={color}
                          className={shared.MenuItem}
                          onClick={createHandleMenuClick(`Text color/${color}`)}
                        >
                          {color}
                        </Menu.Item>
                      ))}
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>

              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger className={shared.SubmenuTrigger}>Style</Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner
                    align="start"
                    side="right"
                    sideOffset={12}
                    className={shared.Positioner}
                  >
                    <Menu.Popup className={`${shared.MenuPopup} ${styles.MenuPopup}`}>
                      <Menu.SubmenuRoot>
                        <Menu.SubmenuTrigger className={shared.SubmenuTrigger}>
                          Heading
                        </Menu.SubmenuTrigger>
                        <Menu.Portal>
                          <Menu.Positioner
                            align="start"
                            side="right"
                            sideOffset={12}
                            className={shared.Positioner}
                          >
                            <Menu.Popup className={`${shared.MenuPopup} ${styles.MenuPopup}`}>
                              {headingLevels.map((level) => (
                                <Menu.Item
                                  key={level}
                                  className={shared.MenuItem}
                                  onClick={createHandleMenuClick(`Style/Heading/${level}`)}
                                >
                                  {level}
                                </Menu.Item>
                              ))}
                            </Menu.Popup>
                          </Menu.Positioner>
                        </Menu.Portal>
                      </Menu.SubmenuRoot>
                      {styleItems.map((item) => (
                        <Menu.Item
                          key={item}
                          className={shared.MenuItem}
                          onClick={createHandleMenuClick(`Style/${item}`)}
                        >
                          {item}
                        </Menu.Item>
                      ))}
                      <Menu.Item className={shared.MenuItem} disabled>
                        List
                      </Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>

              {rootMenuItems.map((item) => (
                <Menu.Item
                  key={item}
                  className={shared.MenuItem}
                  onClick={createHandleMenuClick(item)}
                >
                  {item}
                </Menu.Item>
              ))}
            </div>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

interface Props {
  modal: boolean;
}

function ExampleCombobox() {
  const id = React.useId();
  return (
    <Combobox.Root items={fruits}>
      <div className={shared.Field}>
        <label htmlFor={id}>Choose a fruit</label>
        <Combobox.InputGroup className={shared.ComboboxInputGroup}>
          <Combobox.Input placeholder="e.g. Apple" id={id} className={shared.Input} />
          <div className={shared.ComboboxActions}>
            <Combobox.Clear className={shared.Clear} aria-label="Clear selection">
              <ClearIcon />
            </Combobox.Clear>
            <Combobox.Trigger className={shared.IconButton} aria-label="Open popup">
              <ChevronDownIcon />
            </Combobox.Trigger>
          </div>
        </Combobox.InputGroup>
      </div>

      <Combobox.Portal>
        <Combobox.Positioner className={shared.Positioner} sideOffset={4}>
          <Combobox.Popup className={shared.ComboboxPopup}>
            <Combobox.Empty className={shared.ComboboxEmpty}>No fruits found.</Combobox.Empty>
            <Combobox.List className={shared.ComboboxList}>
              {(item: string) => (
                <Combobox.Item key={item} value={item} className={shared.Option}>
                  <Combobox.ItemIndicator className={shared.Indicator}>
                    <CheckIcon />
                  </Combobox.ItemIndicator>
                  <div className={shared.ItemText}>{item}</div>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

function CheckIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg fill="currentColor" width="10" height="10" viewBox="0 0 10 10" {...props}>
      <path d="M9.1603 1.12218C9.50684 1.34873 9.60427 1.81354 9.37792 2.16038L5.13603 8.66012C5.01614 8.8438 4.82192 8.96576 4.60451 8.99384C4.3871 9.02194 4.1683 8.95335 4.00574 8.80615L1.24664 6.30769C0.939709 6.02975 0.916013 5.55541 1.19372 5.24822C1.47142 4.94102 1.94536 4.91731 2.2523 5.19524L4.36085 7.10461L8.12299 1.33999C8.34934 0.993152 8.81376 0.895638 9.1603 1.12218Z" />
    </svg>
  );
}

function ClearIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M18 6L6 18" />
      <path d="M6 6l12 12" />
    </svg>
  );
}

function ChevronDownIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function ChevronUpDownIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="8"
      height="12"
      viewBox="0 0 8 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      {...props}
    >
      <path d="M0.5 4.5L4 1.5L7.5 4.5" />
      <path d="M0.5 7.5L4 10.5L7.5 7.5" />
    </svg>
  );
}

const fruits = [
  'Apple',
  'Banana',
  'Orange',
  'Pineapple',
  'Grape',
  'Mango',
  'Strawberry',
  'Blueberry',
  'Raspberry',
  'Blackberry',
  'Cherry',
  'Peach',
  'Pear',
  'Plum',
  'Kiwi',
  'Watermelon',
  'Cantaloupe',
  'Honeydew',
  'Papaya',
  'Guava',
  'Lychee',
  'Pomegranate',
  'Apricot',
  'Grapefruit',
  'Passionfruit',
];

const fontOptions = [
  { value: 'system', label: 'System font' },
  { value: 'arial', label: 'Arial' },
  { value: 'roboto', label: 'Roboto' },
  { value: 'georgia', label: 'Georgia' },
  { value: 'times', label: 'Times New Roman' },
  { value: 'helvetica', label: 'Helvetica' },
  { value: 'verdana', label: 'Verdana' },
  { value: 'tahoma', label: 'Tahoma' },
  { value: 'garamond', label: 'Garamond' },
  { value: 'futura', label: 'Futura' },
  { value: 'avenir', label: 'Avenir' },
  { value: 'courier', label: 'Courier New' },
  { value: 'monaco', label: 'Monaco' },
  { value: 'inter', label: 'Inter' },
  { value: 'plex', label: 'IBM Plex Sans' },
];

const textColors = [
  'Black',
  'Dark grey',
  'Slate',
  'Navy',
  'Indigo',
  'Blue',
  'Cyan',
  'Teal',
  'Green',
  'Lime',
  'Olive',
  'Gold',
  'Orange',
  'Coral',
  'Red',
  'Magenta',
  'Purple',
  'Brown',
];

const headingLevels = [
  'Level 1',
  'Level 2',
  'Level 3',
  'Level 4',
  'Level 5',
  'Level 6',
  'Display',
  'Eyebrow',
];

const styleItems = [
  'Paragraph',
  'Lead paragraph',
  'Quote',
  'Callout',
  'Code block',
  'Caption',
  'Pull quote',
  'Divider',
];

const rootMenuItems = [
  'Clear formatting',
  'Duplicate block',
  'Turn into note',
  'Turn into to-do',
  'Pin section',
  'Lock section',
  'Export snippet',
  'Archive block',
];
