'use client';
import * as React from 'react';
import { Combobox } from '@base-ui/react/combobox';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';
import { Switch } from '@base-ui/react/switch';
import shared from './shared.module.css';
import styles from './tabbing.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

function ExampleMenu() {
  return (
    <Menu.Root>
      <Menu.Trigger openOnHover className={shared.Button}>
        Song <ChevronDownIcon />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className={shared.Positioner} sideOffset={8}>
          <Menu.Popup className={shared.MenuPopup}>
            <Menu.Arrow className={shared.Arrow} />
            <Menu.Item className={shared.MenuItem}>Add to Library</Menu.Item>
            <Menu.Item className={shared.MenuItem}>Add to Playlist</Menu.Item>
            <Menu.Separator className={styles.MenuSeparator} />
            <Menu.Item className={shared.MenuItem}>Play Next</Menu.Item>
            <Menu.Item className={shared.MenuItem}>Play Last</Menu.Item>
            <Menu.Separator className={styles.MenuSeparator} />
            <Menu.Item className={shared.MenuItem}>Favorite</Menu.Item>
            <Menu.Item className={shared.MenuItem}>Share</Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function ExamplePopoverInPopover() {
  return (
    <Popover.Root>
      <Popover.Trigger className={shared.Button}>Inner popover</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={8}>
          <Popover.Popup className={`${shared.Popover} ${styles.PopoverPopupColumn}`}>
            <div className={styles.InnerTitle}>Inner content</div>
            <div className={styles.InnerDescription}>Try Tab / Shift+Tab out of here.</div>
            <button type="button" className={shared.Button}>
              Inner button
            </button>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

const fruits = ['Apple', 'Banana', 'Orange', 'Grape', 'Mango', 'Strawberry'];

function ExampleCombobox() {
  const id = React.useId();

  return (
    <Combobox.Root items={fruits}>
      <div className={shared.Field}>
        <label htmlFor={id}>Choose a fruit</label>
        <div className={shared.ComboboxInputGroup}>
          <Combobox.Input placeholder="e.g. Apple" id={id} className={shared.Input} />
          <div className={shared.ComboboxActions}>
            <Combobox.Trigger className={shared.IconButton} aria-label="Open popup">
              <ChevronDownIcon />
            </Combobox.Trigger>
          </div>
        </div>
      </div>

      <Combobox.Portal>
        <Combobox.Positioner className={shared.Positioner} sideOffset={4}>
          <Combobox.Popup className={shared.ComboboxPopup}>
            <Combobox.Empty className={shared.ComboboxEmpty}>No fruits found.</Combobox.Empty>
            <Combobox.List className={shared.ComboboxList}>
              {(item: string) => (
                <Combobox.Item key={item} value={item} className={shared.Option}>
                  <Combobox.ItemIndicator className={shared.Indicator}>✓</Combobox.ItemIndicator>
                  <span className={shared.ItemText}>{item}</span>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

export default function PopupTabbing() {
  const [renderInsideButtons, setRenderInsideButtons] = React.useState(true);

  return (
    <div className={styles.Page}>
      <ExperimentHeader align="start" title="Tabbing through popups">
        Use Tab and Shift+Tab to move through each pair of nested popups.
      </ExperimentHeader>

      <label className={styles.SwitchLabel}>
        <Switch.Root
          checked={renderInsideButtons}
          onCheckedChange={setRenderInsideButtons}
          className={styles.SwitchRoot}
        >
          <Switch.Thumb className={styles.SwitchThumb} />
        </Switch.Root>
        Render inside before/after buttons
      </label>

      <div className={styles.Sections}>
        <section>
          <h2 className={styles.SectionTitle}>Combobox inside Popover</h2>
          <div className={shared.Row}>
            <button type="button" className={shared.Button}>
              Outside before
            </button>

            <Popover.Root>
              <Popover.Trigger className={shared.Button}>Outer popover</Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner sideOffset={8}>
                  <Popover.Popup className={`${shared.Popover} ${styles.PopoverPopupColumn}`}>
                    {renderInsideButtons ? (
                      <button type="button" className={shared.Button}>
                        Inside before
                      </button>
                    ) : null}

                    <ExampleCombobox />

                    {renderInsideButtons ? (
                      <button type="button" className={shared.Button}>
                        Inside after
                      </button>
                    ) : null}
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>

            <button type="button" className={shared.Button}>
              Outside after
            </button>
          </div>
        </section>

        <section>
          <h2 className={styles.SectionTitle}>Menu inside Popover</h2>
          <div className={shared.Row}>
            <button type="button" className={shared.Button}>
              Outside before
            </button>

            <Popover.Root>
              <Popover.Trigger className={shared.Button}>Outer popover</Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner sideOffset={8}>
                  <Popover.Popup className={`${shared.Popover} ${styles.PopoverPopupRow}`}>
                    {renderInsideButtons ? (
                      <button type="button" className={shared.Button}>
                        Inside before
                      </button>
                    ) : null}
                    <ExampleMenu />
                    {renderInsideButtons ? (
                      <button type="button" className={shared.Button}>
                        Inside after
                      </button>
                    ) : null}
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>

            <button type="button" className={shared.Button}>
              Outside after
            </button>
          </div>
        </section>

        <section>
          <h2 className={styles.SectionTitle}>Popover inside Popover</h2>
          <div className={shared.Row}>
            <button type="button" className={shared.Button}>
              Outside before
            </button>

            <Popover.Root>
              <Popover.Trigger className={shared.Button}>Outer popover</Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner sideOffset={8}>
                  <Popover.Popup className={`${shared.Popover} ${styles.PopoverPopupColumn}`}>
                    {renderInsideButtons ? (
                      <button type="button" className={shared.Button}>
                        Inside before
                      </button>
                    ) : null}
                    <ExamplePopoverInPopover />
                    {renderInsideButtons ? (
                      <button type="button" className={shared.Button}>
                        Inside after
                      </button>
                    ) : null}
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>

            <button type="button" className={shared.Button}>
              Outside after
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

function ChevronDownIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" {...props}>
      <path d="M1 3.5L5 7.5L9 3.5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
