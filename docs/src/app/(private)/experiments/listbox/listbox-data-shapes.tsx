'use client';
import * as React from 'react';
import type { SettingsMetadata } from '../_components/SettingsPanel';
import { useExperimentSettings } from '../_components/SettingsPanel';
import type { DemoProps } from './_components/data-shapes/DemoProps';
import { FlatListbox } from './_components/data-shapes/FlatListbox';
import { FlatWithGroupsListbox } from './_components/data-shapes/FlatWithGroupsListbox';
import { NestedListbox } from './_components/data-shapes/NestedListbox';
import { VirtualizedFlatWithGroupsListbox } from './_components/data-shapes/VirtualizedFlatWithGroupsListbox';
import { VirtualizedFlatListbox } from './_components/data-shapes/VirtualizedFlatListbox';
import { VirtualizedNestedListbox } from './_components/data-shapes/VirtualizedNestedListbox';
import classes from './listbox-data-shapes.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

/**
 * One listbox per shape of data, each in a file of its own. The lists of 12 tracks render every
 * item, so they don't pass `items`. The virtualized ones do, and everything that depends on the
 * shape of `Listbox.createItems()` is in their files.
 */

export default function ListboxDataShapesExperiment() {
  const { settings } = useExperimentSettings<Settings>();

  return (
    <div className={classes.Page}>
      <ExperimentHeader title="Listbox data shapes">
        Compare the same selection across item formats, with and without virtualization. Change the
        selection mode in the sidebar.
      </ExperimentHeader>
      <div className={classes.Grid} key={String(settings.multiple)}>
        <div className={classes.Corner} />
        <h2 className={classes.ColumnTitle}>Listbox, 12 tracks</h2>
        <h2 className={classes.ColumnTitle}>Virtualized listbox, 3,000 tracks</h2>

        <RowTitle title="Flat" description="An array of tracks, no groups." />
        <Example demo={FlatListbox} settings={settings} />
        <Example demo={VirtualizedFlatListbox} settings={settings} />

        <RowTitle
          title="Flat with a group field"
          description="An array of track rows with an album ID, and the albums in an array of their own."
        />
        <Example demo={FlatWithGroupsListbox} settings={settings} />
        <Example demo={VirtualizedFlatWithGroupsListbox} settings={settings} />

        <RowTitle title="Nested" description="An array of albums, each holding its tracks." />
        <Example demo={NestedListbox} settings={settings} />
        <Example demo={VirtualizedNestedListbox} settings={settings} />
      </div>
    </div>
  );
}

function RowTitle(props: { title: string; description: string }) {
  return (
    <div className={classes.RowTitle}>
      <h2 className={classes.RowName}>{props.title}</h2>
      <p className={classes.RowDescription}>{props.description}</p>
    </div>
  );
}

function Example(props: { demo: React.ComponentType<DemoProps>; settings: Settings }) {
  const { demo: Demo, settings } = props;
  const [value, setValue] = React.useState<string | string[] | null>(settings.multiple ? [] : null);

  return (
    <div className={classes.Example}>
      <Demo multiple={settings.multiple} value={value} onValueChange={setValue} />
      <p className={classes.Value}>{JSON.stringify(value)}</p>
    </div>
  );
}

interface Settings {
  multiple: boolean;
}

export const settingsMetadata: SettingsMetadata<Settings> = {
  multiple: {
    type: 'boolean',
    label: 'Multiple',
    default: false,
  },
};
