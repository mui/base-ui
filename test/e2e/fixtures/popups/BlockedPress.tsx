import * as React from 'react';
import { Popover } from '@base-ui/react/popover';

export default function BlockedPress() {
  const [attempts, setAttempts] = React.useState(0);
  return (
    <React.Fragment>
      <Popover.Root
        onOpenChange={(open, eventDetails) => {
          if (!open && eventDetails.reason === 'outside-press') {
            eventDetails.cancel();
            setAttempts((prev) => prev + 1);
          }
        }}
      >
        <Popover.Trigger>Edit</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup>
              <input aria-label="Name" />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <output>Blocked {attempts}</output>
    </React.Fragment>
  );
}
