import * as React from 'react';
import clsx from 'clsx';
import { Select as BaseSelect } from '@base-ui/react/select';
import classes from './Select.module.css';

export function Select(props: Select.Props) {
  const { value, onChange, options, ...otherProps } = props;

  return (
    <BaseSelect.Root value={value} onValueChange={onChange}>
      <BaseSelect.Trigger {...otherProps} className={clsx(classes.Select, otherProps.className)}>
        <BaseSelect.Value />
        <BaseSelect.Icon className={classes.SelectIcon}>
          <ChevronUpDownIcon />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner className={classes.Positioner} sideOffset={8}>
          <BaseSelect.Popup className={classes.Popup}>
            {options.map((option) => (
              <BaseSelect.Item className={classes.Item} value={option} key={option}>
                <BaseSelect.ItemIndicator className={classes.ItemIndicator}>
                  <CheckIcon className={classes.ItemIndicatorIcon} />
                </BaseSelect.ItemIndicator>
                <BaseSelect.ItemText className={classes.ItemText}>{option}</BaseSelect.ItemText>
              </BaseSelect.Item>
            ))}
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}

export namespace Select {
  export interface Props extends Omit<
    React.HTMLAttributes<HTMLButtonElement>,
    'defaultValue' | 'onChange'
  > {
    value: string | null;
    onChange: (value: string | null) => void;
    options: string[];
  }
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
    <svg fill="currentColor" width="10" height="10" viewBox="0 0 10 10" {...props}>
      <path d="M9.1603 1.12218C9.50684 1.34873 9.60427 1.81354 9.37792 2.16038L5.13603 8.66012C5.01614 8.8438 4.82192 8.96576 4.60451 8.99384C4.3871 9.02194 4.1683 8.95335 4.00574 8.80615L1.24664 6.30769C0.939709 6.02975 0.916013 5.55541 1.19372 5.24822C1.47142 4.94102 1.94536 4.91731 2.2523 5.19524L4.36085 7.10461L8.12299 1.33999C8.34934 0.993152 8.81376 0.895638 9.1603 1.12218Z" />
    </svg>
  );
}
