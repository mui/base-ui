'use client';
import * as React from 'react';
import { Tooltip } from '@base-ui/react/tooltip';
import shared from '../popups/shared.module.css';
import styles from './nested.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

const rowHandle = Tooltip.createHandle<string>();

export default function NestedTooltipsExperiment() {
  return (
    <div className={styles.Container}>
      <ExperimentHeader align="start" title="Nested tooltips">
        Hover over a row, then over one of its buttons. Only the button tooltip should remain open.
      </ExperimentHeader>

      <h2>Contained triggers (separate Root per tooltip)</h2>
      <Tooltip.Provider>
        <Tooltip.Root>
          <Tooltip.Trigger render={<div />} className={styles.Row}>
            <span>Row 1 - Hover me for row tooltip</span>
            <Tooltip.Root>
              <Tooltip.Trigger className={shared.IconButton}>A</Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Positioner sideOffset={5}>
                  <Tooltip.Popup className={shared.Tooltip}>Action A tooltip</Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Portal>
            </Tooltip.Root>
            <Tooltip.Root>
              <Tooltip.Trigger className={shared.IconButton}>B</Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Positioner sideOffset={5}>
                  <Tooltip.Popup className={shared.Tooltip}>Action B tooltip</Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Portal>
            </Tooltip.Root>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Positioner sideOffset={5}>
              <Tooltip.Popup className={shared.Tooltip}>Row 1 tooltip</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>

        <Tooltip.Root>
          <Tooltip.Trigger render={<div />} className={styles.Row}>
            <span>Row 2 - Hover me for row tooltip</span>
            <Tooltip.Root>
              <Tooltip.Trigger className={shared.IconButton}>C</Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Positioner sideOffset={5}>
                  <Tooltip.Popup className={shared.Tooltip}>Action C tooltip</Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Portal>
            </Tooltip.Root>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Positioner sideOffset={5}>
              <Tooltip.Popup className={shared.Tooltip}>Row 2 tooltip</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>

      <h2>Detached triggers (shared Root + handle for the row)</h2>
      <Tooltip.Provider>
        <Tooltip.Trigger handle={rowHandle} payload="Row 3" render={<div />} className={styles.Row}>
          <span>Row 3 - Hover me for row tooltip</span>
          <Tooltip.Root>
            <Tooltip.Trigger className={shared.IconButton}>D</Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Positioner sideOffset={5}>
                <Tooltip.Popup className={shared.Tooltip}>Action D tooltip</Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </Tooltip.Root>
          <Tooltip.Root>
            <Tooltip.Trigger className={shared.IconButton}>E</Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Positioner sideOffset={5}>
                <Tooltip.Popup className={shared.Tooltip}>Action E tooltip</Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </Tooltip.Root>
        </Tooltip.Trigger>

        <Tooltip.Trigger handle={rowHandle} payload="Row 4" render={<div />} className={styles.Row}>
          <span>Row 4 - Hover me for row tooltip</span>
          <Tooltip.Root>
            <Tooltip.Trigger className={shared.IconButton}>F</Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Positioner sideOffset={5}>
                <Tooltip.Popup className={shared.Tooltip}>Action F tooltip</Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </Tooltip.Root>
        </Tooltip.Trigger>

        <Tooltip.Root handle={rowHandle}>
          {({ payload }) => (
            <Tooltip.Portal>
              <Tooltip.Positioner sideOffset={5}>
                <Tooltip.Popup className={shared.Tooltip}>{payload} tooltip</Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          )}
        </Tooltip.Root>
      </Tooltip.Provider>
    </div>
  );
}
