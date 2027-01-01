'use client';
import * as React from 'react';
import { ExperimentHeader } from '../_components/ExperimentHeader';
import { FlatCombobox } from './_components/examples/FlatCombobox';
import { FlatListbox } from './_components/examples/FlatListbox';
import { FlatSelect } from './_components/examples/FlatSelect';
import { FlatTable } from './_components/examples/FlatTable';
import { GroupedCombobox } from './_components/examples/GroupedCombobox';
import { GroupedListbox } from './_components/examples/GroupedListbox';
import { GroupedSelect } from './_components/examples/GroupedSelect';
import { GroupedTable } from './_components/examples/GroupedTable';
import { StandaloneFlatList } from './_components/examples/StandaloneFlatList';
import { StandaloneGroupedList } from './_components/examples/StandaloneGroupedList';
import { StandaloneListbox } from './_components/examples/StandaloneListbox';
import { StandaloneLoadingMore } from './_components/examples/StandaloneLoadingMore';
import { StandaloneScrollToItem } from './_components/examples/StandaloneScrollToItem';
import classes from './virtualizer-examples.module.css';

/**
 * One use of the virtualizer per file, with nothing in it but the code an application would have.
 * Each example is captioned with the name of its file in `_components/examples`.
 */

export default function VirtualizerExamplesExperiment() {
  return (
    <div className={classes.Page}>
      <ExperimentHeader title="Virtualizer examples">
        The same 3,000 tracks in every place the virtualizer can be used. Each example is a file of
        its own in <code>virtualizer/_components/examples</code>, without any settings.
      </ExperimentHeader>

      <Section title="Standalone list">
        <Example title="Flat" file="StandaloneFlatList" demo={StandaloneFlatList} />
        <Example title="Grouped" file="StandaloneGroupedList" demo={StandaloneGroupedList} />
        <Example title="Custom listbox" file="StandaloneListbox" demo={StandaloneListbox} />
        <Example title="Loading more" file="StandaloneLoadingMore" demo={StandaloneLoadingMore} />
        <Example
          title="Scrolling to an item"
          file="StandaloneScrollToItem"
          demo={StandaloneScrollToItem}
        />
      </Section>

      <Section title="Table">
        <Example title="Flat" file="FlatTable" demo={FlatTable} />
        <Example title="Grouped" file="GroupedTable" demo={GroupedTable} />
      </Section>

      <Section title="Combobox">
        <Example title="Flat" file="FlatCombobox" demo={FlatCombobox} />
        <Example title="Grouped" file="GroupedCombobox" demo={GroupedCombobox} />
      </Section>

      <Section title="Listbox">
        <Example title="Flat" file="FlatListbox" demo={FlatListbox} />
        <Example title="Grouped" file="GroupedListbox" demo={GroupedListbox} />
      </Section>

      <Section title="Select">
        <Example title="Flat" file="FlatSelect" demo={FlatSelect} />
        <Example title="Grouped" file="GroupedSelect" demo={GroupedSelect} />
      </Section>
    </div>
  );
}

function Section(props: { title: string; children: React.ReactNode }) {
  return (
    <section className={classes.Section}>
      <h2 className={classes.SectionTitle}>{props.title}</h2>
      <div className={classes.Grid}>{props.children}</div>
    </section>
  );
}

function Example(props: { title: string; file: string; demo: React.ComponentType }) {
  const { title, file, demo: Demo } = props;

  return (
    <div className={classes.Example}>
      <div>
        <h3 className={classes.ExampleTitle}>{title}</h3>
        <code className={classes.File}>{file}.tsx</code>
      </div>
      <Demo />
    </div>
  );
}
