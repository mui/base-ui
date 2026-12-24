import { Combobox } from '@base-ui/react/combobox';

const items = Array.from({ length: 60 }, (_, index) => `City ${index}`);

export default function LongList() {
  const extra = new URLSearchParams(window.location.search).has('extra');
  return (
    <Combobox.Root items={items} defaultValue="City 38">
      <Combobox.Trigger>Pick</Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            {extra && <button type="button">Help</button>}
            <Combobox.Input aria-label="Filter" />
            <Combobox.List style={{ height: 144, width: 192, overflowY: 'auto' }}>
              {items.map((value) => (
                <Combobox.Item key={value} value={value} style={{ height: 28 }}>
                  {value}
                </Combobox.Item>
              ))}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
