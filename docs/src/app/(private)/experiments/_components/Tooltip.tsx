import * as React from 'react';
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';
import classes from './Tooltip.module.css';

export function Tooltip(props: TooltipProps) {
  const { text, children } = props;

  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger render={children} />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner sideOffset={10}>
          <BaseTooltip.Popup className={classes.popup}>{text}</BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}

export interface TooltipProps {
  text: string;
  children: React.ReactElement<Record<string, unknown>>;
}
