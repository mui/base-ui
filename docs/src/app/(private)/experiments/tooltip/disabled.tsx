'use client';
import * as React from 'react';
import { Button } from '@base-ui/react/button';
import { Tooltip } from '@base-ui/react/tooltip';
import shared from '../popups/shared.module.css';
import styles from './disabled.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

const demoTooltip = Tooltip.createHandle();

export default function TooltipDetachedTriggersSimpleDemo() {
  return (
    <React.Fragment>
      <ExperimentHeader title="Disabled tooltip triggers">
        Hover over each button, then use Tab to compare which triggers receive focus and show a
        tooltip.
      </ExperimentHeader>
      <div className={styles.ButtonGroup}>
        <Tooltip.Trigger className={shared.Button} handle={demoTooltip}>
          Enabled trigger
        </Tooltip.Trigger>

        <Tooltip.Trigger className={shared.Button} handle={demoTooltip} disabled>
          Disabled trigger
        </Tooltip.Trigger>

        <Tooltip.Trigger
          className={shared.Button}
          handle={demoTooltip}
          render={<Button disabled focusableWhenDisabled />}
        >
          Enabled trigger rendered as disabled button
        </Tooltip.Trigger>

        <Tooltip.Trigger
          className={shared.Button}
          handle={demoTooltip}
          disabled
          render={<Button disabled focusableWhenDisabled />}
        >
          Disabled trigger rendered as disabled button
        </Tooltip.Trigger>
      </div>

      <Tooltip.Root handle={demoTooltip}>
        <Tooltip.Portal>
          <Tooltip.Positioner sideOffset={10}>
            <Tooltip.Popup className={shared.Tooltip}>
              <Tooltip.Arrow className={shared.Arrow} />
              Tooltip
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
    </React.Fragment>
  );
}
