'use client';
import * as React from 'react';
import clsx from 'clsx';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { Tabs } from '@base-ui/react/tabs';
import type { SettingsMetadata } from '../_components/SettingsPanel';
import { useExperimentSettings } from '../_components/SettingsPanel';
import classes from './tabs-basic.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function TabsExperiment() {
  const [value, setValue] = React.useState<string | number | null>(0);
  const { settings } = useExperimentSettings<Settings>();

  const direction = settings.direction;

  return (
    <div className={classes.experiment} dir={direction}>
      <DirectionProvider direction={direction}>
        <ExperimentHeader align="start" title="Tabs">
          Use the arrow keys to switch tabs. Compare the indicator in horizontal and vertical
          layouts.
        </ExperimentHeader>
        <Tabs.Root
          className={classes.tabs}
          value={value}
          onValueChange={(val) => setValue(val)}
          orientation={settings.orientation}
        >
          <div className={classes.listViewport}>
            <Tabs.List className={classes.list} activateOnFocus={settings.activateOnFocus}>
              <Tabs.Tab className={classes.tab} value={0}>
                Code
              </Tabs.Tab>
              <Tabs.Tab className={classes.tab} value={1}>
                Issues
              </Tabs.Tab>
              <Tabs.Tab className={classes.tab} value={2}>
                Pull Requests
              </Tabs.Tab>
              <Tabs.Tab className={classes.tab} value={3} disabled>
                Discussions
              </Tabs.Tab>
              <Tabs.Tab className={classes.tab} value={4}>
                Actions
              </Tabs.Tab>
              <Tabs.Indicator
                className={clsx(classes.indicator, settings.elasticIndicator && classes.elastic)}
              />
            </Tabs.List>
          </div>
          <Tabs.Panel className={classes.panel} value={0} keepMounted>
            Code panel
          </Tabs.Panel>
          <Tabs.Panel className={classes.panel} value={1} keepMounted>
            Issues panel
          </Tabs.Panel>
          <Tabs.Panel className={classes.panel} value={2} keepMounted>
            Pull Requests panel
          </Tabs.Panel>
          <Tabs.Panel className={classes.panel} value={3} keepMounted>
            Discussions panel
          </Tabs.Panel>
          <Tabs.Panel className={classes.panel} value={4} keepMounted>
            Actions panel
          </Tabs.Panel>
        </Tabs.Root>
      </DirectionProvider>
    </div>
  );
}

interface Settings {
  direction: 'ltr' | 'rtl';
  orientation: 'horizontal' | 'vertical';
  activateOnFocus: boolean;
  elasticIndicator: boolean;
}

export const settingsMetadata: SettingsMetadata<Settings> = {
  direction: {
    type: 'string',
    label: 'Direction',
    options: ['ltr', 'rtl'],
    default: 'ltr',
  },
  orientation: {
    type: 'string',
    label: 'Orientation',
    options: ['horizontal', 'vertical'],
    default: 'horizontal',
  },
  activateOnFocus: {
    type: 'boolean',
    label: 'Activate on focus',
    default: true,
  },
  elasticIndicator: {
    type: 'boolean',
    label: 'Elastic indicator',
  },
};
