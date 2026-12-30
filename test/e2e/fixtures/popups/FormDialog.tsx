import { AlertDialog } from '@base-ui/react/alert-dialog';
import { Combobox } from '@base-ui/react/combobox';
import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { Select } from '@base-ui/react/select';

const cities = ['Paris', 'Rome'];

export default function FormDialog() {
  return (
    <div style={{ height: '300vh' }}>
      <Dialog.Root>
        <Dialog.Trigger>Edit</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Popup style={{ position: 'fixed', top: 80, left: 80, width: 480 }}>
            <Dialog.Title>Edit trip</Dialog.Title>
            <input aria-label="Name" />
            <Select.Root items={{ low: 'Low', high: 'High' }} defaultValue="low">
              <Select.Trigger aria-label="Priority">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner alignItemWithTrigger={false}>
                  <Select.Popup>
                    <Select.Item value="low">Low</Select.Item>
                    <Select.Item value="high">High</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <Combobox.Root items={cities}>
              <Combobox.Input aria-label="City" />
              <Combobox.Portal>
                <Combobox.Positioner>
                  <Combobox.Popup>
                    <Combobox.List>
                      {(city: string) => (
                        <Combobox.Item key={city} value={city}>
                          {city}
                        </Combobox.Item>
                      )}
                    </Combobox.List>
                  </Combobox.Popup>
                </Combobox.Positioner>
              </Combobox.Portal>
            </Combobox.Root>
            <Menu.Root>
              <Menu.Trigger>More</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item>Archive</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
            <AlertDialog.Root>
              <AlertDialog.Trigger>Delete</AlertDialog.Trigger>
              <AlertDialog.Portal>
                <AlertDialog.Popup style={{ position: 'fixed', top: 240, left: 120 }}>
                  <AlertDialog.Title>Delete trip?</AlertDialog.Title>
                  <AlertDialog.Close>Keep</AlertDialog.Close>
                </AlertDialog.Popup>
              </AlertDialog.Portal>
            </AlertDialog.Root>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
