'use client';
import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import { Menubar } from '@base-ui/react/menubar';
import type { SettingsMetadata } from '../_components/SettingsPanel';
import { useExperimentSettings } from '../_components/SettingsPanel';
import menuClasses from '../menu/menu.module.css';
import classes from './basic.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

interface Settings {
  modal: boolean;
  loopFocus: boolean;
  orientation: 'horizontal' | 'vertical';
}

function getSubmenuPositionProps(parentOrientation: Menu.Root.Props['orientation']) {
  return {
    side: parentOrientation === 'horizontal' ? 'bottom' : 'right',
    align: 'start',
    sideOffset: 6,
  } as const;
}

export default function MenubarExperiment() {
  const { settings } = useExperimentSettings<Settings>();

  return (
    <div className={classes.Page}>
      <ExperimentHeader align="start" title="Menubar">
        Use the arrow keys to navigate File and its Share submenu. Change the orientation in the
        sidebar.
      </ExperimentHeader>
      <Menubar
        className={classes.Root}
        loopFocus={settings.loopFocus}
        orientation={settings.orientation}
        modal={settings.modal}
      >
        <Menu.Root>
          <Menu.Trigger className={menuClasses.BarTrigger}>File</Menu.Trigger>

          <Menu.Portal>
            <Menu.Positioner
              className={menuClasses.Positioner}
              {...getSubmenuPositionProps(settings.orientation)}
            >
              <Menu.Popup className={menuClasses.Popup}>
                <Menu.Item className={menuClasses.Item}>Open…</Menu.Item>
                <Menu.Item className={menuClasses.Item}>Save</Menu.Item>
                <Menu.Item className={menuClasses.Item}>Save as…</Menu.Item>
                <Menu.Separator className={menuClasses.Separator} />

                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger className={menuClasses.SubmenuTrigger}>
                    Share
                    <ChevronRightIcon />
                  </Menu.SubmenuTrigger>

                  <Menu.Portal>
                    <Menu.Positioner className={menuClasses.Positioner} sideOffset={8}>
                      <Menu.Popup className={menuClasses.Popup}>
                        <Menu.Arrow className={menuClasses.Arrow} />
                        <Menu.Item className={menuClasses.Item}>AirDrop</Menu.Item>
                        <Menu.Item className={menuClasses.Item}>Email link</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>

                <Menu.Separator className={menuClasses.Separator} />
                <Menu.Item className={menuClasses.Item}>Close</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>

        <Menu.Root>
          <Menu.Trigger className={menuClasses.BarTrigger}>Edit</Menu.Trigger>

          <Menu.Portal>
            <Menu.Positioner
              className={menuClasses.Positioner}
              {...getSubmenuPositionProps(settings.orientation)}
            >
              <Menu.Popup className={menuClasses.Popup}>
                <Menu.Item className={menuClasses.Item}>Cut</Menu.Item>
                <Menu.Item className={menuClasses.Item}>Copy</Menu.Item>
                <Menu.Item className={menuClasses.Item}>Paste</Menu.Item>

                <Menu.Separator className={menuClasses.Separator} />

                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger className={menuClasses.SubmenuTrigger}>
                    Find on page
                    <ChevronRightIcon />
                  </Menu.SubmenuTrigger>

                  <Menu.Portal>
                    <Menu.Positioner className={menuClasses.Positioner} sideOffset={8}>
                      <Menu.Popup className={menuClasses.Popup}>
                        <Menu.Item className={menuClasses.Item}>Find…</Menu.Item>
                        <Menu.Item className={menuClasses.Item}>Find next</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>

        <Menu.Root>
          <Menu.Trigger className={menuClasses.BarTrigger}>View</Menu.Trigger>

          <Menu.Portal>
            <Menu.Positioner
              className={menuClasses.Positioner}
              {...getSubmenuPositionProps(settings.orientation)}
            >
              <Menu.Popup className={menuClasses.Popup}>
                <Menu.RadioGroup value="light">
                  <Menu.RadioItem className={menuClasses.RadioItem} value="light">
                    <Menu.RadioItemIndicator className={menuClasses.RadioItemIndicator}>
                      <CheckIcon className={menuClasses.RadioItemIndicatorIcon} />
                    </Menu.RadioItemIndicator>
                    <span className={menuClasses.RadioItemText}>Light mode</span>
                  </Menu.RadioItem>
                  <Menu.RadioItem className={menuClasses.RadioItem} value="dark">
                    <Menu.RadioItemIndicator className={menuClasses.RadioItemIndicator}>
                      <CheckIcon className={menuClasses.RadioItemIndicatorIcon} />
                    </Menu.RadioItemIndicator>
                    <span className={menuClasses.RadioItemText}>Dark mode</span>
                  </Menu.RadioItem>
                </Menu.RadioGroup>

                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger className={menuClasses.SubmenuTrigger}>
                    Layout
                    <ChevronRightIcon />
                  </Menu.SubmenuTrigger>

                  <Menu.Portal>
                    <Menu.Positioner className={menuClasses.Positioner} sideOffset={8}>
                      <Menu.Popup className={menuClasses.Popup}>
                        <Menu.RadioGroup defaultValue="light">
                          <Menu.RadioItem className={menuClasses.RadioItem} value="light">
                            <Menu.RadioItemIndicator className={menuClasses.RadioItemIndicator}>
                              <CheckIcon className={menuClasses.RadioItemIndicatorIcon} />
                            </Menu.RadioItemIndicator>
                            <span className={menuClasses.RadioItemText}>Single column</span>
                          </Menu.RadioItem>
                          <Menu.RadioItem className={menuClasses.RadioItem} value="dark">
                            <Menu.RadioItemIndicator className={menuClasses.RadioItemIndicator}>
                              <CheckIcon className={menuClasses.RadioItemIndicatorIcon} />
                            </Menu.RadioItemIndicator>
                            <span className={menuClasses.RadioItemText}>Multiple columns</span>
                          </Menu.RadioItem>
                        </Menu.RadioGroup>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>

        <Menu.Root disabled>
          <Menu.Trigger className={menuClasses.BarTrigger}>Develop</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner
              className={menuClasses.Positioner}
              {...getSubmenuPositionProps(settings.orientation)}
            >
              <Menu.Popup className={menuClasses.Popup}>
                <Menu.Item className={menuClasses.Item}>This should not appear</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </Menubar>
      <hr className={classes.Separator} />
      <input className={menuClasses.Input} placeholder="focus tester" />
    </div>
  );
}

export const settingsMetadata: SettingsMetadata<Settings> = {
  loopFocus: {
    type: 'boolean',
    label: 'Focus loop',
    default: true,
  },
  modal: {
    type: 'boolean',
    label: 'Modal',
    default: true,
  },
  orientation: {
    type: 'string',
    label: 'Orientation',
    options: ['horizontal', 'vertical'],
    default: 'horizontal',
  },
};

function ChevronRightIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" {...props}>
      <path d="M3.5 9L7.5 5L3.5 1" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function CheckIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg fill="currentColor" width="10" height="10" viewBox="0 0 10 10" {...props}>
      <path d="M9.1603 1.12218C9.50684 1.34873 9.60427 1.81354 9.37792 2.16038L5.13603 8.66012C5.01614 8.8438 4.82192 8.96576 4.60451 8.99384C4.3871 9.02194 4.1683 8.95335 4.00574 8.80615L1.24664 6.30769C0.939709 6.02975 0.916013 5.55541 1.19372 5.24822C1.47142 4.94102 1.94536 4.91731 2.2523 5.19524L4.36085 7.10461L8.12299 1.33999C8.34934 0.993152 8.81376 0.895638 9.1603 1.12218Z" />
    </svg>
  );
}
