import * as React from 'react';
import { Popover } from '@base-ui/react/popover';

function Level(props: { level: number; children?: React.ReactNode }) {
  const { level, children } = props;
  return (
    <Popover.Root>
      <Popover.Trigger>Open {level}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="right" align="start" sideOffset={8}>
          <Popover.Popup>
            <p>Level {level}</p>
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export default function ThreeLevels() {
  return (
    <Level level={1}>
      <Level level={2}>
        <Level level={3} />
      </Level>
    </Level>
  );
}
