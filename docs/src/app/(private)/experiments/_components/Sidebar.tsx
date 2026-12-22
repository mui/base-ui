import * as React from 'react';
import clsx from 'clsx';
import { ExperimentsList } from './ExperimentsList';
import { EditPanel } from './EditPanel';
import classes from './Sidebar.module.css';
import { HideSidebar } from './HideSidebar';
import type { SettingsMetadata } from './SettingsPanel';
import { SettingsPanel } from './SettingsPanel';

export function Sidebar(props: SidebarProps) {
  const { current, experimentPath, settingsMetadata, className, ...otherProps } = props;

  return (
    <aside {...otherProps} className={clsx(classes.root, className)}>
      <div className={classes.header}>
        <strong>Base UI experiments</strong>
        <a href="#experiment-controls" className={classes.skip}>
          Skip navigation
        </a>
        <HideSidebar />
      </div>
      <ExperimentsList current={current} />
      <div id="experiment-controls" className={classes.controls}>
        {settingsMetadata && (
          <SettingsPanel
            className={classes.settings}
            metadata={settingsMetadata}
            renderAsPopup={false}
          />
        )}
        <EditPanel className={classes.edit} experimentPath={experimentPath} />
      </div>
    </aside>
  );
}

interface SidebarProps extends React.HTMLAttributes<HTMLElement> {
  current: string;
  experimentPath: string;
  settingsMetadata?: SettingsMetadata<unknown>;
}
