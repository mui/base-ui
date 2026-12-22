'use client';
import * as React from 'react';
import { PanelLeftClose } from 'lucide-react';
import { ExperimentRootContext } from './ExperimentRoot';
import classes from './Sidebar.module.css';

export function HideSidebar() {
  const rootContext = React.useContext(ExperimentRootContext);
  if (!rootContext) {
    return null;
  }

  return (
    <button
      type="button"
      className={classes.hide}
      title="Hide sidebar"
      aria-label="Hide sidebar"
      onClick={() => rootContext.setSidebarVisible(false)}
    >
      <PanelLeftClose size={16} aria-hidden />
    </button>
  );
}
