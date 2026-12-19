'use client';
import * as React from 'react';
import clsx from 'clsx';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { ShowSidebar } from './ShowSidebar';
import classes from './ExperimentRoot.module.css';

export interface ExperimentRootContext {
  setSidebarVisible: (visible: boolean) => void;
}

export const ExperimentRootContext = React.createContext<ExperimentRootContext | undefined>(
  undefined,
);

// Shared by all experiments rather than stored per experiment, so that hiding the sidebar keeps
// it hidden while moving between them.
const STORAGE_KEY = 'base-ui-experiments-sidebar';

export function ExperimentRoot(props: ExperimentRootProps) {
  const { children, sidebar } = props;
  const rootRef = React.useRef<HTMLDivElement>(null);

  // The sidebar is rendered on the client only. It stays `null` — neither shown nor taking up
  // space, which is also what the server renders — until the stored visibility is read in a
  // layout effect, defaulting to visible on wide screens. This way a sidebar that is
  // meant to be hidden is never painted first. The experiment itself is outside of this and
  // keeps its server-rendered markup.
  const [sidebarVisible, setSidebarVisible] = React.useState<boolean | null>(null);

  useIsoLayoutEffect(() => {
    setSidebarVisible(readStoredSidebarVisible());
  }, []);

  useIsoLayoutEffect(() => {
    const nav = rootRef.current?.querySelector('aside nav');
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && current) {
      // Start with a complete group when possible. Center the link in very long groups.
      const center = current.offsetTop - (nav.clientHeight - current.offsetHeight) / 2;
      const top = Math.min(center, nav.scrollHeight - nav.clientHeight);
      const groups = Array.from(nav.querySelectorAll('section'));
      const first = groups.reverse().find((group) => group.offsetTop <= top);
      nav.scrollTop =
        first && current.offsetTop + current.offsetHeight < first.offsetTop + nav.clientHeight
          ? first.offsetTop
          : top;
    }
  }, [sidebar, sidebarVisible]);

  const changeSidebarVisible = useStableCallback((visible: boolean) => {
    setSidebarVisible(visible);
    storeSidebarVisible(visible);
  });

  const rootContext = React.useMemo(
    () => ({ setSidebarVisible: changeSidebarVisible }),
    [changeSidebarVisible],
  );

  return (
    <ExperimentRootContext value={rootContext}>
      <div ref={rootRef} className={clsx(classes.root, sidebarVisible && classes.withSidebar)}>
        {sidebarVisible === true && sidebar}
        {sidebarVisible === false && <ShowSidebar />}
        <main className={classes.main}>{children}</main>
      </div>
    </ExperimentRootContext>
  );
}

function readStoredSidebarVisible() {
  try {
    return (
      !window.matchMedia('(width <= 48rem)').matches &&
      sessionStorage.getItem(STORAGE_KEY) !== 'hidden'
    );
  } catch (error) {
    console.warn('Could not read the sidebar visibility from session storage.', error);
    return true;
  }
}

function storeSidebarVisible(visible: boolean) {
  try {
    if (visible) {
      sessionStorage.removeItem(STORAGE_KEY);
    } else {
      sessionStorage.setItem(STORAGE_KEY, 'hidden');
    }
  } catch (error) {
    console.warn('Could not save the sidebar visibility to session storage.', error);
  }
}

export interface ExperimentRootProps {
  children: React.ReactNode;
  sidebar?: React.ReactNode;
}
