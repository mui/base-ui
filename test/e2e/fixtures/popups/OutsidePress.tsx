import { Popover } from '@base-ui/react/popover';

export default function OutsidePress() {
  return (
    <div style={{ display: 'flex', gap: 200 }}>
      <Popover.Root>
        <Popover.Trigger>Options</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup>
              <span>Inside</span>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <div>
        <span>Outside inline</span>
        <div>Outside block</div>
      </div>
    </div>
  );
}
