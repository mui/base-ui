'use client';
import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import menuStyles from './menu.module.css';
import classes from './filtering-scope.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function MenuFilteringScopeExperiment() {
  const [autoHighlight, setAutoHighlight] = React.useState(false);

  return (
    <div className={classes.Page}>
      <ExperimentHeader align="start" title="Menu filter scope">
        Filter the main menu and its submenu separately, then try the same searches with
        autoHighlight enabled.
      </ExperimentHeader>

      <label className={classes.Option}>
        <input
          type="checkbox"
          checked={autoHighlight}
          onChange={(event) => setAutoHighlight(event.currentTarget.checked)}
        />
        autoHighlight
      </label>
      <div className={classes.Examples}>
        <section className={classes.Example}>
          <h2>Root input only</h2>
          <p>The root input filters its own items. The submenu is a plain menu.</p>
          <RootFilterOnly autoHighlight={autoHighlight} />
        </section>

        <section className={classes.Example}>
          <h2>Submenu input only</h2>
          <p>The root is a plain menu. Only the submenu filters.</p>
          <SubmenuFilterOnly autoHighlight={autoHighlight} />
        </section>

        <section className={classes.Example}>
          <h2>Root and submenu inputs</h2>
          <p>Every level filters.</p>
          <NestedFilters autoHighlight={autoHighlight} />
        </section>
      </div>
    </div>
  );
}

function RootFilterOnly(props: { autoHighlight: boolean }) {
  return (
    <Menu.FilterProvider autoHighlight={props.autoHighlight}>
      <Menu.Root>
        <Menu.Trigger className={menuStyles.Button}>Open actions</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner className={menuStyles.Positioner} sideOffset={8}>
            <Menu.Popup className={`${menuStyles.Surface} ${classes.Popup}`}>
              <Menu.Input className={menuStyles.Input} aria-label="Filter root actions" />
              <Menu.List className={classes.List}>
                <Menu.Item className={menuStyles.Item}>Rename</Menu.Item>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
                    Share
                  </Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner className={menuStyles.Positioner} sideOffset={4}>
                      <Menu.Popup className={`${menuStyles.Surface} ${classes.Popup}`}>
                        <Menu.Item className={menuStyles.Item}>Email</Menu.Item>
                        <Menu.Item className={menuStyles.Item}>Copy link</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
                <Menu.Item className={menuStyles.Item}>Delete</Menu.Item>
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </Menu.FilterProvider>
  );
}

function SubmenuFilterOnly(props: { autoHighlight: boolean }) {
  return (
    <Menu.Root>
      <Menu.Trigger className={menuStyles.Button}>Open actions</Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className={menuStyles.Positioner} sideOffset={8}>
          <Menu.Popup className={`${menuStyles.Surface} ${classes.Popup}`}>
            <Menu.Item className={menuStyles.Item}>Rename</Menu.Item>
            <Menu.FilterProvider autoHighlight={props.autoHighlight}>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
                  Move to
                </Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner className={menuStyles.Positioner} sideOffset={4}>
                    <Menu.Popup className={`${menuStyles.Surface} ${classes.Popup}`}>
                      <Menu.Input className={menuStyles.Input} aria-label="Filter destinations" />
                      <Menu.List className={classes.List}>
                        <Menu.Item className={menuStyles.Item}>Documents</Menu.Item>
                        <Menu.Item className={menuStyles.Item}>Downloads</Menu.Item>
                        <Menu.Item className={menuStyles.Item}>Archive</Menu.Item>
                      </Menu.List>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
            </Menu.FilterProvider>
            <Menu.Item className={menuStyles.Item}>Delete</Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function FilterableSubmenu(props: { label: string; items: string[]; autoHighlight: boolean }) {
  return (
    <Menu.FilterProvider autoHighlight={props.autoHighlight}>
      <Menu.SubmenuRoot>
        <Menu.SubmenuTrigger className={menuStyles.SubmenuTrigger}>
          {props.label}
        </Menu.SubmenuTrigger>
        <Menu.Portal>
          <Menu.Positioner className={menuStyles.Positioner} sideOffset={4}>
            <Menu.Popup className={`${menuStyles.Surface} ${classes.Popup}`}>
              <Menu.Input
                className={menuStyles.Input}
                aria-label={`Filter ${props.label.toLowerCase()}`}
              />
              <Menu.List className={classes.List}>
                {props.items.map((item) => (
                  <Menu.Item key={item} className={menuStyles.Item}>
                    {item}
                  </Menu.Item>
                ))}
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.SubmenuRoot>
    </Menu.FilterProvider>
  );
}

function NestedFilters(props: { autoHighlight: boolean }) {
  return (
    <Menu.FilterProvider autoHighlight={props.autoHighlight}>
      <Menu.Root>
        <Menu.Trigger className={menuStyles.Button}>Open actions</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner className={menuStyles.Positioner} sideOffset={8}>
            <Menu.Popup className={`${menuStyles.Surface} ${classes.Popup}`}>
              <Menu.Input className={menuStyles.Input} aria-label="Filter actions" />
              <Menu.List className={classes.List}>
                <Menu.Item className={menuStyles.Item}>Rename</Menu.Item>
                <Menu.Item className={menuStyles.Item}>Duplicate</Menu.Item>
                <FilterableSubmenu
                  label="Move to"
                  items={['Documents', 'Downloads', 'Archive']}
                  {...props}
                />
                <FilterableSubmenu
                  label="Share"
                  items={['Email', 'Messages', 'Copy link']}
                  {...props}
                />
                <Menu.Item className={menuStyles.Item}>Delete</Menu.Item>
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </Menu.FilterProvider>
  );
}
