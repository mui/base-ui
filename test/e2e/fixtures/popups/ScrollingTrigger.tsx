import { Popover } from '@base-ui/react/popover';

export default function ScrollingTrigger() {
  return (
    <div style={{ height: '300vh', paddingTop: 300 }}>
      <Popover.Root modal>
        <Popover.Trigger style={{ display: 'block' }}>Filter</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup>
              <Popover.Title>Filters</Popover.Title>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <button type="button" style={{ display: 'block', marginTop: 160 }}>
        Below
      </button>
    </div>
  );
}
