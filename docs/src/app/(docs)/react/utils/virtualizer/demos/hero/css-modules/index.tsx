'use client';
import * as React from 'react';
import { Virtualizer } from '@base-ui/react/virtualizer';
import styles from './index.module.css';

export default function ExampleVirtualizer() {
  return (
    <Virtualizer
      items={messages}
      getItemKey={(message) => message.id}
      role="list"
      aria-label="Messages"
      // Focusable, so that the list can be scrolled from the keyboard.
      tabIndex={0}
      className={styles.Scroller}
    >
      {(message, index, itemProps) => (
        <div {...itemProps} role="listitem" className={styles.Item}>
          <div className={styles.Title}>Message {message.id}</div>
          <div>{message.text}</div>
        </div>
      )}
    </Virtualizer>
  );
}

interface Message {
  id: number;
  text: string;
}

const texts = [
  'The build passed.',
  'Can you take another look at the review? I answered the open questions and pushed the changes.',
  'The release is scheduled for Thursday.',
  'I moved the meeting to the afternoon, so everyone in the other time zones can join. The agenda stays the same.',
];

const messages: Message[] = Array.from({ length: 10000 }, (_, index) => ({
  id: index + 1,
  text: texts[index % texts.length],
}));
