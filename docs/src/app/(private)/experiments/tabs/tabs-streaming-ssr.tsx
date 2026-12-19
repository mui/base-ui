import * as React from 'react';
import { Tabs } from '@base-ui/react/tabs';
import { HydrationDelay } from './_tabs-streaming-ssr-client';
import classes from './tabs-streaming-ssr.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

function DemoTabs() {
  return (
    <Tabs.Root defaultValue={0}>
      <Tabs.List className={classes.list}>
        <Tabs.Tab className={classes.tab} value={0}>
          One
        </Tabs.Tab>
        <Tabs.Tab className={classes.tab} value={1}>
          Two
        </Tabs.Tab>
        <Tabs.Tab className={classes.tab} value={2}>
          Three
        </Tabs.Tab>
        <Tabs.Indicator className={classes.indicator} renderBeforeHydration />
      </Tabs.List>
    </Tabs.Root>
  );
}

// Resolves after the shell has flushed so the boundary streams in late: React parses
// its HTML inside a hidden container (`<div hidden id="S:...">`) and reveals it afterwards.
async function Delayed(props: React.PropsWithChildren) {
  await new Promise((resolve) => {
    setTimeout(resolve, 1500);
  });
  return props.children;
}

// This experiment is a server component so it can exercise streaming SSR.
// It only demonstrates anything when server-rendered (`pnpm docs:dev`); reload the page
// to replay the stream.
export default function TabsStreamingSsrExperiment() {
  return (
    <div className={classes.page}>
      <ExperimentHeader align="start" title="Tab indicators with streaming SSR">
        The second tab list streams in after 1.5 seconds. Its indicator should appear when the list
        is revealed, before hydration starts.
      </ExperimentHeader>
      <h2>Outside Suspense (indicator visible before hydration)</h2>
      <DemoTabs />
      <h2>Inside a streamed Suspense boundary</h2>
      <React.Suspense fallback={<p className={classes.fallback}>Streaming…</p>}>
        <Delayed>
          <DemoTabs />
          <HydrationDelay />
        </Delayed>
      </React.Suspense>
    </div>
  );
}
