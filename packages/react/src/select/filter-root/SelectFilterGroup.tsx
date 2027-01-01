'use client';
import * as React from 'react';
import { useFilterDropdownGroup } from '../../filter-dropdown/group/useFilterDropdownGroup';
import { SelectGroupPlain } from '../group/SelectGroup';
import type { SelectGroupProps } from '../group/SelectGroup';

/**
 * `Select.Group` in a filterable select: hidden, label included, once the query filters out all
 * of its items.
 *
 * @internal
 */
export const SelectFilterGroup = React.forwardRef(function SelectFilterGroup(
  props: SelectGroupProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  return useFilterDropdownGroup(SelectGroupPlain, props, forwardedRef);
});
