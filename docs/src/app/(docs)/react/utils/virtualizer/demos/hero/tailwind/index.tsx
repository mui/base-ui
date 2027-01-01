'use client';
import * as React from 'react';
import { Virtualizer } from '@base-ui/react/virtualizer';

export default function ExampleVirtualizer() {
  return (
    <Virtualizer
      items={messages}
      getItemKey={(message) => message.id}
      role="list"
      aria-label="Messages"
      // Focusable, so that the list can be scrolled from the keyboard.
      tabIndex={0}
      className="box-border h-80 w-80 max-w-full border border-neutral-950 bg-white text-sm text-neutral-950 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-neutral-950 dark:border-white dark:bg-neutral-950 dark:text-white dark:focus-visible:outline-white"
    >
      {(message, index, itemProps) => (
        <div
          {...itemProps}
          role="listitem"
          className="border-b border-neutral-200 px-3.5 py-2 dark:border-neutral-800"
        >
          <div className="font-bold">Message {message.id}</div>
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
