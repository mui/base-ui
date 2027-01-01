'use client';
import type * as React from 'react';
import { NOOP } from '@base-ui/utils/empty';
import { warn } from '@base-ui/utils/warn';
import { useRegisteredLabelId } from '../../utils/useRegisteredLabelId';
import { useVirtualizerGroupHeader } from '../../virtualizer/host';

/**
 * Returns the id of a list's `<GroupLabel>`, and registers it with the `<Group>` it's rendered in.
 *
 * Inside a virtualizer, the group's wrapper is the virtualizer's, and it already references the id
 * it hands the header. The label adopts that id instead, and there's no `<Group>` to register with.
 */
export function useGroupLabelId(
  componentName: string,
  props: { id?: string | undefined; render?: unknown },
  setLabelId: React.Dispatch<React.SetStateAction<string | undefined>> | undefined,
) {
  const virtualGroup = useVirtualizerGroupHeader();
  const ownId = useRegisteredLabelId(
    props,
    virtualGroup == null && setLabelId != null ? setLabelId : NOOP,
  );

  if (process.env.NODE_ENV !== 'production') {
    // Only once the virtualizer's id exists: on React 17 it arrives after the first render.
    if (virtualGroup?.id != null && props.id != null && props.id !== virtualGroup.id) {
      warn(
        `<${componentName}.GroupLabel> received an \`id\` prop that conflicts with the id provided ` +
          'by <Virtualizer>. Remove the `id` prop from virtualized group labels.',
      );
    }
  }

  return virtualGroup?.id ?? ownId;
}
