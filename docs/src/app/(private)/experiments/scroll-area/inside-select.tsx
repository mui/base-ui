import * as React from 'react';
import { Select } from '@base-ui/react/select';
import { ScrollArea } from '@base-ui/react/scroll-area';
import selectStyles from '../../../(docs)/react/components/select/demos/hero/css-modules/index.module.css';
import scrollStyles from './scroll-area.module.css';
import styles from './inside-select.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

export default function ExampleSelect() {
  return (
    <Select.Root defaultValue="item-1">
      <ExperimentHeader title="Scroll area in a select">
        Pick an item near the end of the list and check the scroll position when you reopen it.
      </ExperimentHeader>
      <Select.Trigger className={selectStyles.Select}>
        <Select.Value />
        <Select.Icon>
          <ChevronUpDownIcon />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner
          className={selectStyles.Positioner}
          sideOffset={8}
          alignItemWithTrigger={false}
        >
          <Select.Popup className={selectStyles.Popup}>
            <ScrollArea.Root>
              <ScrollArea.Viewport className={styles.Viewport} tabIndex={-1}>
                {[...Array(300)].map((_, i) => (
                  <Select.Item key={i + 1} className={selectStyles.Item} value={`item-${i + 1}`}>
                    <Select.ItemIndicator className={selectStyles.ItemIndicator}>
                      <CheckIcon />
                    </Select.ItemIndicator>
                    <Select.ItemText className={selectStyles.ItemText}>
                      Item {i + 1}
                    </Select.ItemText>
                  </Select.Item>
                ))}
              </ScrollArea.Viewport>
              <ScrollArea.Scrollbar className={scrollStyles.VerticalScrollbar}>
                <ScrollArea.Thumb className={scrollStyles.VerticalThumb} />
              </ScrollArea.Scrollbar>
            </ScrollArea.Root>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

function ChevronUpDownIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="8"
      height="12"
      viewBox="0 0 8 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      {...props}
    >
      <path d="M0.5 4.5L4 1.5L7.5 4.5" />
      <path d="M0.5 7.5L4 10.5L7.5 7.5" />
    </svg>
  );
}

function CheckIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg fill="currentColor" width="12" height="12" viewBox="0 0 10 10" {...props}>
      <path d="M9.1603 1.12218C9.50684 1.34873 9.60427 1.81354 9.37792 2.16038L5.13603 8.66012C5.01614 8.8438 4.82192 8.96576 4.60451 8.99384C4.3871 9.02194 4.1683 8.95335 4.00574 8.80615L1.24664 6.30769C0.939709 6.02975 0.916013 5.55541 1.19372 5.24822C1.47142 4.94102 1.94536 4.91731 2.2523 5.19524L4.36085 7.10461L8.12299 1.33999C8.34934 0.993152 8.81376 0.895638 9.1603 1.12218Z" />
    </svg>
  );
}
