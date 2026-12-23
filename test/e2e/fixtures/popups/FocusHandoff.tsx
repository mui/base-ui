import * as React from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';

export default function FocusHandoff() {
  const [open, setOpen] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);

  return (
    <React.Fragment>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger>Options</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setConfirming(true);
                }}
              >
                Rename
              </button>
              <Popover.Close>Cancel</Popover.Close>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <Dialog.Root open={confirming} onOpenChange={setConfirming}>
        <Dialog.Portal>
          <Dialog.Popup>
            <Dialog.Title>Rename city</Dialog.Title>
            <input aria-label="New name" />
            <Dialog.Close>Done</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </React.Fragment>
  );
}
