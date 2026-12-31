'use client';
import * as React from 'react';
import clsx from 'clsx';
import type { Accordion as BaseAccordion } from '@base-ui/react/accordion';
import * as Accordion from './_components/Accordion';
import layoutStyles from '../_components/DisclosureExamples.module.css';
import styles from './animations.module.css';
import type { SettingsMetadata } from '../_components/SettingsPanel';
import { useExperimentSettings } from '../_components/SettingsPanel';
import { ExperimentHeader } from '../_components/ExperimentHeader';

interface Settings extends Record<string, boolean> {}

export const settingsMetadata: SettingsMetadata<Settings> = {
  multiple: {
    type: 'boolean',
    label: 'Allow multiple open',
    default: true,
  },
};

const ITEMS = [
  {
    title: 'What is Base UI?',
    content:
      'Base UI is a library of high-quality unstyled React components for design systems and web apps.',
  },
  {
    title: 'How do I get started?',
    content:
      'Head to the “Quick start” guide in the docs. If you’ve used unstyled libraries before, you’ll feel at home.',
  },
  {
    title: 'Can I use it for my project?',
    content: 'Of course! Base UI is free and open source.',
  },
] as const;

const HIDDEN_TEXT = 'The final line mentioned silver orchard before the cover slipped closed.';

interface ExampleAccordionProps extends Pick<
  BaseAccordion.Root.Props<number>,
  'defaultValue' | 'hiddenUntilFound' | 'keepMounted' | 'multiple' | 'onValueChange' | 'value'
> {
  hiddenTextIndex?: number;
  panelStyle?: BaseAccordion.Panel.Props['style'];
  rootClassName?: string;
}

function ExampleAccordion({
  defaultValue,
  hiddenTextIndex,
  hiddenUntilFound,
  keepMounted,
  multiple,
  onValueChange,
  panelStyle,
  rootClassName,
  value,
}: ExampleAccordionProps) {
  return (
    <Accordion.Root
      className={clsx(styles.root, rootClassName)}
      defaultValue={value === undefined ? defaultValue : undefined}
      hiddenUntilFound={hiddenUntilFound}
      keepMounted={keepMounted}
      multiple={multiple}
      onValueChange={onValueChange}
      value={value}
    >
      {ITEMS.map((item, index) => (
        <Accordion.Item key={item.title} value={index}>
          <Accordion.Header>
            <Accordion.Trigger>{item.title}</Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Panel className={styles.panel} style={panelStyle}>
            <Accordion.Content>
              <p>{item.content}</p>
              {hiddenTextIndex === index ? <p>{HIDDEN_TEXT}</p> : null}
            </Accordion.Content>
          </Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}

function getInlinePanelStyle(state: { open: boolean }) {
  return {
    animationDuration: 'var(--duration)',
    animationName: state.open ? styles.slideDown : styles.slideUp,
    animationTimingFunction: state.open ? 'ease-out' : 'ease-in',
    overflow: 'hidden',
  } as const;
}

function ActivityComparison({ multiple }: Pick<ExampleAccordionProps, 'multiple'>) {
  const [visible, setVisible] = React.useState(true);

  return (
    <React.Fragment>
      <button type="button" onClick={() => setVisible((prev) => !prev)}>
        {visible ? 'Hide sections' : 'Show sections'}
      </button>

      <small>Regular mount</small>
      {visible ? <ExampleAccordion defaultValue={[0]} multiple={multiple} /> : null}

      <small>React.Activity</small>
      <React.Activity mode={visible ? 'visible' : 'hidden'}>
        <ExampleAccordion defaultValue={[0]} multiple={multiple} />
      </React.Activity>
    </React.Fragment>
  );
}

export default function CssAnimations() {
  const { settings } = useExperimentSettings<Settings>();
  const [value, setValue] = React.useState<number[]>([0]);
  const multiple = settings.multiple;

  return (
    <div className={layoutStyles.grid}>
      <ExperimentHeader title="Accordion animations">
        Open and close panels mid-animation. Turn off “Allow multiple open” and try again.
      </ExperimentHeader>
      <div className={layoutStyles.wrapper}>
        <h2>keepMounted: true</h2>
        <ExampleAccordion defaultValue={[0]} keepMounted multiple={multiple} />
      </div>

      <div className={layoutStyles.wrapper}>
        <h2>keepMounted: false</h2>
        <ExampleAccordion defaultValue={[0]} keepMounted={false} multiple={multiple} />
      </div>

      <div className={layoutStyles.wrapper}>
        <h2>Controlled</h2>
        <ExampleAccordion multiple={multiple} onValueChange={setValue} value={value} />
      </div>

      <div className={layoutStyles.wrapper}>
        <h2>Slow</h2>
        <ExampleAccordion defaultValue={[0]} multiple={multiple} rootClassName={styles.slowRoot} />
      </div>

      <div className={layoutStyles.wrapper}>
        <h2>hiddenUntilFound</h2>
        <ExampleAccordion
          defaultValue={[]}
          hiddenTextIndex={1}
          hiddenUntilFound
          multiple={multiple}
        />
      </div>

      <div className={layoutStyles.wrapper}>
        <h2>Inline style</h2>
        <ExampleAccordion
          defaultValue={[0]}
          keepMounted
          multiple={multiple}
          panelStyle={getInlinePanelStyle}
        />
      </div>

      <div className={layoutStyles.wrapper}>
        <h2>React.Activity</h2>
        <ActivityComparison multiple={multiple} />
      </div>
    </div>
  );
}
