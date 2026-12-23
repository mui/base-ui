import * as React from 'react';
import { Popover } from '@base-ui/react/popover';

const details = Popover.createHandle<string>();

export default function SharedPopover() {
  const [rows, setRows] = React.useState(['Paris', 'Rome', 'Oslo']);
  return (
    <div style={{ padding: 40 }}>
      {rows.map((row) => (
        <div key={row} style={{ height: 80 }}>
          <Popover.Trigger handle={details} payload={row}>
            {row}
          </Popover.Trigger>
        </div>
      ))}
      <button type="button">Add</button>
      <Popover.Root handle={details}>
        {({ payload }) => (
          <Popover.Portal>
            <Popover.Positioner side="right" sideOffset={8}>
              <Popover.Popup>
                <Popover.Title>About {payload}</Popover.Title>
                <button
                  type="button"
                  onClick={() => {
                    details.close();
                    setRows((prev) => prev.filter((row) => row !== payload));
                  }}
                >
                  Remove
                </button>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        )}
      </Popover.Root>
    </div>
  );
}
