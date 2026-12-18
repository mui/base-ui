import * as React from 'react';
import Link from 'next/link';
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
      <div className={classes.header}>
        <Link className={classes.home} href="/experiments">
          Base UI experiments
        </Link>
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
      <ExperimentsList current={current.path} />
    </aside>
  );
}

interface SidebarProps extends React.HTMLAttributes<HTMLElement> {
  current: Experiment;
  experimentPath: string;
  settingsMetadata?: SettingsMetadata<unknown>;
}
