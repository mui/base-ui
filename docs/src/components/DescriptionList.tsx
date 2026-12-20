import * as React from 'react';
import clsx from 'clsx';

export function Root(props: React.ComponentProps<'dl'>) {
  return <dl {...props} className={clsx('DescriptionList', props.className)} />;
}

export function Term({
  separator = false,
  ...props
}: React.ComponentProps<'dt'> & { separator?: boolean }) {
  return (
    <dt {...props} className={clsx('DescriptionTerm', separator && 'separator', props.className)} />
  );
}

export function Details(props: React.ComponentProps<'dd'>) {
  return <dd {...props} className={clsx('DescriptionListDetails', props.className)} />;
}

export function Item(props: React.ComponentProps<'div'>) {
  return <div {...props} className={clsx('DescriptionListItem', props.className)} />;
}
