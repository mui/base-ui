import { Combobox } from '@base-ui/react/combobox';
import { Popover } from '@base-ui/react/popover';

export default function NestedPopover() {
  const separate = new URLSearchParams(window.location.search).has('separate');

  return (
    <Combobox.Root openOnInputClick items={['Paris']}>
      <Combobox.Input aria-label="City" />
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.List>
              <Combobox.Item value="Paris">Paris</Combobox.Item>
            </Combobox.List>
            <Popover.Root>
              <Popover.Trigger>More</Popover.Trigger>
              <Popover.Portal container={separate ? document.body : undefined}>
                <Popover.Positioner>
                  <Popover.Popup>
                    <input aria-label="Details" />
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
