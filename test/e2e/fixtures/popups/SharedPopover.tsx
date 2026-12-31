import * as React from 'react';
import { Popover } from '@base-ui/react/popover';

const details = Popover.createHandle<string>();

export default function SharedPopover() {
  const pinned = new URLSearchParams(window.location.search).has('pinned');
  const [hoverRequest, setHoverRequest] = React.useState('');
  const [rows, setRows] = React.useState(['Paris', 'Rome', 'Oslo']);
  return (
    <div style={{ padding: 40 }}>
      {rows.map((row) => (
        <div key={row} style={{ height: 80 }}>
          <Popover.Trigger
            handle={details}
            payload={row}
            id={pinned ? row : undefined}
            openOnHover={pinned}
          >
            {row}
          </Popover.Trigger>
        </div>
      ))}
      <button type="button">Add</button>
      {pinned && <output>{hoverRequest}</output>}
      <Popover.Root
        handle={details}
        triggerId={pinned ? 'Paris' : undefined}
        onOpenChange={(open, event) => {
          if (open && event.reason === 'trigger-hover') {
            setHoverRequest(event.trigger?.id ?? '');
          }
        }}
      >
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
