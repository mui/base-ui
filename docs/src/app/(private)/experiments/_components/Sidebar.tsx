import * as React from 'react';
import clsx from 'clsx';
import type { Experiment } from './experiments';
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
      <div className={classes.controls}>
        <div className={classes.header}>
          <strong>Base UI experiments</strong>
          <HideSidebar />
        </div>
        <p className={classes.current}>
          {current.group} / {current.name}
        </p>
        {settingsMetadata && (
          <SettingsPanel
            className={classes.panel}
            metadata={settingsMetadata}
            renderAsPopup={false}
          />
        )}
        <EditPanel className={classes.panel} experimentPath={experimentPath} />
      </div>
      <ExperimentsList current={current.path} />
    </aside>
  );
}

interface SidebarProps extends React.HTMLAttributes<HTMLElement> {
  current: Experiment;
  experimentPath: string;
  settingsMetadata?: SettingsMetadata<unknown>;
}
