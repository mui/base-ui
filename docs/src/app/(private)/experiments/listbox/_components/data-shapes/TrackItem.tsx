'use client';
import * as React from 'react';
import clsx from 'clsx';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import listboxClasses from '../../listbox.module.css';
import type { Track } from './data';

interface TrackItemProps extends Omit<Listbox.Item.Props, 'value' | 'className'> {
  track: Track;
  className?: string;
}

export function TrackItem(props: TrackItemProps) {
  const { track, className, ...itemProps } = props;
  return (
    <Listbox.Item value={track.id} className={clsx(listboxClasses.Item, className)} {...itemProps}>
      <Listbox.ItemIndicator className={listboxClasses.ItemIndicator}>
        <CheckIcon />
      </Listbox.ItemIndicator>
      <span className={listboxClasses.ItemText}>{track.title}</span>
    </Listbox.Item>
  );
}

function CheckIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      {...props}
      style={{ display: 'block', ...props.style }}
    >
      <path d="m2.5 8.5 4 4 7-9" />
    </svg>
  );
}
