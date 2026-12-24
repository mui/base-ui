import { Menu } from '@base-ui/react/menu';

const actions = Menu.createHandle();

export default function OpenElsewhere() {
  return (
    <div style={{ display: 'flex', gap: 200 }}>
      <Menu.Trigger handle={actions} id="actions-trigger">
        Actions
      </Menu.Trigger>
      <button type="button" onClick={() => actions.open('actions-trigger')}>
        Show actions
      </button>
      <Menu.Root handle={actions} modal={false}>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item>Archive</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </div>
  );
}
