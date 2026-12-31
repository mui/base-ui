import * as React from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';

function Steps() {
  const [step, setStep] = React.useState(1);
  return (
    <React.Fragment>
      <button key={step} type="button" onClick={() => setStep(step + 1)}>
        Step {step}
      </button>
      <input aria-label="Notes" />
    </React.Fragment>
  );
}

export default function SelfRemoving() {
  if (new URLSearchParams(window.location.search).has('dialog')) {
    return (
      <Dialog.Root modal={false}>
        <Dialog.Trigger>Open</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Popup>
            <Dialog.Title>Setup</Dialog.Title>
            <Steps />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }
  return (
    <Popover.Root>
      <Popover.Trigger>Open</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner>
          <Popover.Popup>
            <Steps />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
