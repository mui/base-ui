'use client';
import * as React from 'react';
import { ToolbarGroupDisabledContext } from './group/ToolbarGroupContext';
import { useToolbarRootContext } from './root/ToolbarRootContext';

export function useToolbarItem(disabledProp: boolean, focusableWhenDisabled: boolean) {
  const { disabled: toolbarDisabled, orientation } = useToolbarRootContext();
  const groupDisabled = React.useContext(ToolbarGroupDisabledContext);
  const disabled = toolbarDisabled || groupDisabled || disabledProp;
  const metadata = React.useMemo(
    () => ({ disabled, focusableWhenDisabled }),
    [disabled, focusableWhenDisabled],
  );

  return { metadata, state: { disabled, orientation, focusable: focusableWhenDisabled } };
}
