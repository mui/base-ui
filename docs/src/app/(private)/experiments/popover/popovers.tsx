'use client';
import * as React from 'react';
import { Popover } from '@base-ui/react/popover';
import demoStyles from 'docs/src/app/(docs)/react/components/popover/demos/detached-triggers-full/css-modules/index.module.css';
import type { SettingsMetadata } from '../_components/SettingsPanel';
import { useExperimentSettings } from '../_components/SettingsPanel';
import shared from '../popups/shared.module.css';
import styles from './popovers.module.css';
import { ExperimentHeader } from '../_components/ExperimentHeader';

const popover1 = Popover.createHandle<number>();
const popover2 = Popover.createHandle<number>();

interface Settings {
  openOnHover: boolean;
  delay: number;
  closeDelay: number;
  side: 'top' | 'bottom' | 'left' | 'right';
  modal: boolean;
  keepMounted: boolean;
}

const contents = [
  <React.Fragment>
    <p>Lorem ipsum dolor sit amet, consectetur adipiscing elit.</p>
    <p>
      Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam,
      quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.
    </p>
  </React.Fragment>,
  <p>Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.</p>,
  <p>Ut enim ad minim veniam, quis nostrud exercitation.</p>,
  <p>Lorem</p>,
  <React.Fragment>
    <p>Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat.</p>
    <p>
      Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim
      id est laborum.
    </p>
    <p>
      Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla
      pariatur.
    </p>
    <p>
      Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim
      id est laborum.
    </p>
  </React.Fragment>,
];

export default function Popovers() {
  const { settings } = useExperimentSettings<Settings>();

  const [singleTriggerOpen, setSingleTriggerOpen] = React.useState(false);

  const [controlledWithinRootOpen, setControlledWithinRootOpen] = React.useState(false);
  const [controlledWithinRootTriggerId, setControlledWithinRootTriggerId] = React.useState<
    string | null
  >(null);

  const [controlledDetachedOpen, setControlledDetachedOpen] = React.useState(false);
  const [controlledDetachedTriggerId, setControlledDetachedTriggerId] = React.useState<
    string | null
  >(null);

  return (
    <div className={styles.Page}>
      <ExperimentHeader align="start" title="Popover triggers">
        Switch triggers while a popover is open and compare how each example moves the popup.
      </ExperimentHeader>
      <h2>Uncontrolled, single trigger</h2>
      <div className={shared.TriggerGroup}>
        <Popover.Root modal={settings.modal}>
          <StyledTrigger />
          {renderPopoverContent(0, settings)}
        </Popover.Root>
        <Popover.Root modal={settings.modal}>
          <StyledTrigger />
          {renderPopoverContent(1, settings)}
        </Popover.Root>
        <Popover.Root modal={settings.modal}>
          <StyledTrigger />
          {renderPopoverContent(2, settings)}
        </Popover.Root>
      </div>

      <h2>Controlled, single trigger</h2>
      <div className={shared.TriggerGroup}>
        <Popover.Root
          open={singleTriggerOpen}
          onOpenChange={(nextOpen) => setSingleTriggerOpen(nextOpen)}
          modal={settings.modal}
        >
          <StyledTrigger />
          {renderPopoverContent(0, settings)}
        </Popover.Root>
        <button type="button" className={shared.Button} onClick={() => setSingleTriggerOpen(true)}>
          Open externally
        </button>
      </div>

      <h2>Uncontrolled, multiple triggers within Root</h2>
      <div className={shared.TriggerGroup}>
        <Popover.Root modal={settings.modal}>
          {({ payload }) => (
            <React.Fragment>
              <StyledTrigger payload={0} />
              <StyledTrigger payload={1} />
              <StyledTrigger payload={2} />
              {renderPopoverContent(payload as number, settings)}
            </React.Fragment>
          )}
        </Popover.Root>
      </div>

      <h2>Controlled, multiple triggers within Root</h2>
      <div className={shared.TriggerGroup}>
        <Popover.Root
          open={controlledWithinRootOpen}
          onOpenChange={(open, eventDetails) => {
            setControlledWithinRootOpen(open);
            setControlledWithinRootTriggerId(eventDetails.trigger?.id ?? null);
          }}
          modal={settings.modal}
          triggerId={controlledWithinRootTriggerId}
        >
          {({ payload }) => (
            <React.Fragment>
              <StyledTrigger payload={0} />
              <StyledTrigger payload={1} id="within-root-second-trigger" />
              <StyledTrigger payload={2} />
              {renderPopoverContent(payload as number, settings)}
            </React.Fragment>
          )}
        </Popover.Root>
        <button
          type="button"
          className={shared.Button}
          onClick={() => {
            setControlledWithinRootOpen(true);
            setControlledWithinRootTriggerId('within-root-second-trigger');
          }}
        >
          Open externally (2nd trigger)
        </button>
      </div>

      <h2>Uncontrolled, detached triggers</h2>
      <div className={shared.TriggerGroup}>
        <StyledPopover handle={popover1} />
        <StyledTrigger handle={popover1} payload={0} />
        <StyledTrigger handle={popover1} payload={1} />
        <StyledTrigger handle={popover1} payload={2} />
        <StyledTrigger handle={popover1} payload={3} />
        <StyledTrigger handle={popover1} payload={4} />
      </div>

      <h2>Controlled, detached triggers</h2>
      <div className={shared.TriggerGroup}>
        <StyledPopover
          handle={popover2}
          open={controlledDetachedOpen}
          triggerId={controlledDetachedTriggerId}
          onOpenChange={(open, eventDetails) => {
            setControlledDetachedOpen(open);
            setControlledDetachedTriggerId(eventDetails.trigger?.id ?? null);
          }}
        />
        <StyledTrigger handle={popover2} payload={0} />
        <StyledTrigger handle={popover2} payload={1} id="detached-second-trigger" />
        <StyledTrigger handle={popover2} payload={2} />
        <StyledTrigger handle={popover2} payload={3} />
        <StyledTrigger handle={popover2} payload={4} />
        <button
          type="button"
          className={shared.Button}
          onClick={() => {
            setControlledDetachedOpen(true);
            setControlledDetachedTriggerId('detached-second-trigger');
          }}
        >
          Open externally (2nd trigger)
        </button>
        <button
          type="button"
          className={shared.Button}
          onClick={() => {
            popover2.open('detached-second-trigger');
          }}
        >
          Open via handle (2nd trigger)
        </button>
      </div>
    </div>
  );
}

type StyledPopoverProps<Payload> = Pick<
  Popover.Root.Props<Payload>,
  'handle' | 'open' | 'onOpenChange' | 'triggerId'
>;

function StyledTrigger<Payload>(
  props: Popover.Trigger.Props<Payload> & React.RefAttributes<HTMLButtonElement>,
) {
  const { settings } = useExperimentSettings<Settings>();
  return (
    <Popover.Trigger
      className={shared.IconButton}
      openOnHover={settings.openOnHover}
      delay={settings.delay}
      closeDelay={settings.closeDelay}
      {...props}
    >
      <PopupIcon aria-label="Notifications" className={styles.Icon} />
    </Popover.Trigger>
  );
}

function StyledPopover(props: StyledPopoverProps<number>) {
  const { handle, open, onOpenChange, triggerId } = props;
  const { settings } = useExperimentSettings<Settings>();

  return (
    <Popover.Root
      handle={handle}
      open={open}
      onOpenChange={onOpenChange}
      triggerId={triggerId}
      modal={settings.modal}
    >
      {({ payload }) => renderPopoverContent(payload, settings)}
    </Popover.Root>
  );
}

function renderPopoverContent(contentIndex: number | undefined, settings: Settings) {
  return (
    <Popover.Portal keepMounted={settings.keepMounted}>
      <Popover.Positioner sideOffset={8} className={demoStyles.Positioner} side={settings.side}>
        <Popover.Popup className={`${demoStyles.Popup} ${styles.Popup}`}>
          <Popover.Arrow className={demoStyles.Arrow} />
          <Popover.Viewport className={`${demoStyles.Viewport} ${shared.Viewport}`}>
            {contentIndex !== undefined ? (
              <React.Fragment>
                <Popover.Title className={demoStyles.Title}>Popover {contentIndex}</Popover.Title>
                <div>
                  <div className={styles.PopoverSection}>{contents[contentIndex]}</div>

                  <div className={styles.PopoverSection}>
                    <StatefulComponent key={contentIndex} />
                  </div>
                </div>
              </React.Fragment>
            ) : (
              <p className={styles.PopoverSection}>No content for this trigger.</p>
            )}
          </Popover.Viewport>
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  );
}

export const settingsMetadata: SettingsMetadata<Settings> = {
  openOnHover: {
    type: 'boolean',
    label: 'Open on hover',
  },
  delay: {
    type: 'number',
    label: 'Delay',
    default: 200,
  },
  closeDelay: {
    type: 'number',
    label: 'Close Delay',
    default: 0,
  },
  side: {
    type: 'string',
    label: 'Side',
    options: ['top', 'bottom', 'left', 'right'],
    default: 'bottom',
  },
  modal: {
    type: 'boolean',
    label: 'Modal',
    default: false,
  },
  keepMounted: {
    type: 'boolean',
    label: 'Keep mounted',
    default: false,
  },
};

function PopupIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg {...props} height="24px" viewBox="0 -960 960 960" width="24px" fill="currentColor">
      <path d="M480-80 373-240H160q-33 0-56.5-23.5T80-320v-480q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H587L480-80Zm0-144 64-96h256v-480H160v480h256l64 96Zm0-336Z" />
    </svg>
  );
}

function StatefulComponent() {
  const [state, setState] = React.useState('');

  return (
    <div>
      <input
        className={shared.Input}
        type="text"
        value={state}
        onChange={(event) => setState(event.target.value)}
        placeholder="Local state"
      />
    </div>
  );
}
