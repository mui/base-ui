import { expect, it, vi } from 'vitest';
import { Drawer } from '@base-ui/react/drawer';
import { screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';

const { render } = createRenderer();

it('registers non-inherited swipe properties before the drawer is opened', async () => {
  const css = globalThis.CSS;
  const registerProperty = vi.fn();
  const restore =
    typeof css?.registerProperty === 'function'
      ? vi.spyOn(css, 'registerProperty').mockImplementation(registerProperty)
      : null;

  if (!restore) {
    vi.stubGlobal('CSS', { ...css, registerProperty });
  }

  try {
    const { user } = await render(
      <Drawer.Root>
        <Drawer.Trigger>Open drawer</Drawer.Trigger>
        <Drawer.Portal>
          <Drawer.Viewport>
            <Drawer.Popup>
              <Drawer.Title>Test drawer</Drawer.Title>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(registerProperty).toHaveBeenCalledWith(
      expect.objectContaining({ name: '--drawer-swipe-movement-y', inherits: false }),
    );
    const callCount = registerProperty.mock.calls.length;

    await user.click(screen.getByRole('button', { name: 'Open drawer' }));

    expect(screen.getByRole('dialog', { name: 'Test drawer' })).toBeVisible();
    expect(registerProperty).toHaveBeenCalledTimes(callCount);
  } finally {
    restore?.mockRestore();
    if (!restore) {
      vi.unstubAllGlobals();
    }
  }
});
