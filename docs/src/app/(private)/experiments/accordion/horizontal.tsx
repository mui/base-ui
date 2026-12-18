'use client';
import * as React from 'react';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { Accordion } from '@base-ui/react/accordion';
import { Plus } from 'lucide-react';
import { ExperimentHeader } from '../_components/ExperimentHeader';
import styles from './horizontal.module.css';

const sections = [
  {
    value: 'one',
    label: '一',
    content:
      '老婆の話が完ると、下人は嘲（あざけ）るような声で念を押した。そうして、一足前へ出ると、不意に、右の手を面皰から離して、老婆の襟上（えりがみ）をつかみながら、こう云った。',
  },
  {
    value: 'two',
    label: '二',
    content:
      '「では、己が引剥（ひはぎ）をしようと恨むまいな。己もそうしなければ、饑死をする体なのだ。」',
  },
  {
    value: 'three',
    label: '三',
    content:
      '下人は、すばやく、老婆の着物を剥ぎとった。それから、足にしがみつこうとする老婆を、手荒く屍骸の上へ蹴倒した。梯子の口までは、僅に五歩を数えるばかりである。下人は、剥ぎとった桧肌色の着物をわきにかかえて、またたく間に急な梯子を夜の底へかけ下りた。',
  },
];

export default function HorizontalAccordion() {
  const [value, setValue] = React.useState(['one']);
  return (
    <React.Fragment>
      <ExperimentHeader title="Horizontal accordion">
        Open the sections in each direction and compare how the panels expand.
      </ExperimentHeader>
      <div className={styles.Wrapper}>
        <section>
          <h2>Left to right</h2>
          <p>All sections can close.</p>
          <Accordion.Root
            className={styles.Root}
            orientation="horizontal"
            aria-label="Uncontrolled horizontal accordion"
            defaultValue={['one']}
          >
            <Sections />
          </Accordion.Root>
        </section>

        <section>
          <h2>Right to left</h2>
          <p>One section must remain open.</p>
          <DirectionProvider direction="rtl">
            <Accordion.Root
              dir="rtl"
              className={styles.Root}
              orientation="horizontal"
              aria-label="Controlled horizontal RTL accordion"
              value={value}
              onValueChange={(nextValue) => {
                if (nextValue.length > 0) {
                  setValue(nextValue);
                }
              }}
            >
              <Sections />
            </Accordion.Root>
          </DirectionProvider>
        </section>
      </div>
    </React.Fragment>
  );
}

function Sections() {
  return sections.map(({ value, label, content }) => (
    <Accordion.Item className={styles.Item} key={value} value={value}>
      <Accordion.Header className={styles.Header}>
        <Accordion.Trigger className={styles.Trigger} data-value={value}>
          <span lang="ja">{label}</span>
          <Plus aria-hidden size={16} />
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Panel className={styles.Panel}>
        <p className={styles.Content} lang="ja" dir="ltr">
          {content}
        </p>
      </Accordion.Panel>
    </Accordion.Item>
  ));
}
