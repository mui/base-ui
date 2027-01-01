'use client';
import * as Collapsible from './_components/Collapsible';
import styles from '../_components/DisclosureExamples.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

const PARAGRAPH =
  'He rubbed his eyes, and came close to the picture, and examined it again. There were no signs of any change when he looked into the actual painting, and yet there was no doubt that the whole expression had altered. It was not a mere fancy of his own. The thing was horribly apparent.';

function StoryContent() {
  return (
    <Collapsible.Content>
      <p>{PARAGRAPH}</p>
    </Collapsible.Content>
  );
}

export default function PlainCollapsible() {
  return (
    <div className={styles.grid}>
      <ExperimentHeader title="Collapsible without animation">
        Toggle each panel and inspect which content stays in the DOM while closed.
      </ExperimentHeader>
      <div className={styles.wrapper}>
        <h2>keepMounted: true</h2>
        <Collapsible.Root defaultOpen>
          <Collapsible.Trigger>Initially open</Collapsible.Trigger>
          <Collapsible.Panel keepMounted>
            <StoryContent />
          </Collapsible.Panel>
        </Collapsible.Root>

        <Collapsible.Root defaultOpen={false}>
          <Collapsible.Trigger>Initially closed</Collapsible.Trigger>
          <Collapsible.Panel keepMounted>
            <StoryContent />
          </Collapsible.Panel>
        </Collapsible.Root>
      </div>

      <div className={styles.wrapper}>
        <h2>keepMounted: false</h2>
        <Collapsible.Root defaultOpen>
          <Collapsible.Trigger>Initially open</Collapsible.Trigger>
          <Collapsible.Panel keepMounted={false}>
            <StoryContent />
          </Collapsible.Panel>
        </Collapsible.Root>

        <Collapsible.Root defaultOpen={false}>
          <Collapsible.Trigger>Initially closed</Collapsible.Trigger>
          <Collapsible.Panel keepMounted={false}>
            <StoryContent />
          </Collapsible.Panel>
        </Collapsible.Root>
      </div>
    </div>
  );
}
