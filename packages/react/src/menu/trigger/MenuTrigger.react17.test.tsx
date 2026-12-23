import { expect, vi, describe, it, beforeEach } from 'vitest';
import { Menu } from '@base-ui/react/menu';
import { screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, resetBrowserPointer, waitSingleFrame } from '#test-utils';

vi.mock('@base-ui/utils/safeReact', async (importOriginal) => {
  const original = await importOriginal<typeof import('@base-ui/utils/safeReact')>();

  return {
    SafeReact: {
      ...original.SafeReact,
      useId: undefined,
    },
  };
});

// The id fallback assigns the id after the first commit, which must not remount the trigger.
describe('<Menu.Trigger /> with the React 17 id fallback', () => {
  const { render, renderToString } = createRenderer();

  // The trigger renders in the top-left corner, where the browser pointer may rest.
  beforeEach(resetBrowserPointer);

  function TestMenu() {
    return (
      <Menu.Root>
        <Menu.Trigger openOnHover delay={0}>
          Actions
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item>Rename</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    );
  }

  it('opens on hover', async () => {
    const { user } = await render(<TestMenu />);

    const trigger = screen.getByRole('button', { name: 'Actions' });
    expect(trigger.id).toMatch(/^base-ui-\d+$/);
    expect(screen.queryByRole('menu')).toBe(null);

    await user.hover(trigger);

    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBe(null);
    });
  });

  it('keeps the server-rendered trigger and opens the popup on hover after hydration', async () => {
    const { hydrate } = renderToString(<TestMenu />);

    const trigger = screen.getByRole('button', { name: 'Actions' });
    expect(trigger).not.toHaveAttribute('id');

    const { user } = hydrate();

    await waitFor(() => {
      expect(trigger.id).toMatch(/^base-ui-\d+$/);
    });
    expect(screen.getByRole('button', { name: 'Actions' })).toBe(trigger);
    // Chromium hovers whatever renders under the pointer on the next frame.
    await waitSingleFrame();
    await waitSingleFrame();
    expect(screen.queryByRole('menu')).toBe(null);

    await user.hover(trigger);

    const menu = await screen.findByRole('menu', { name: 'Actions' });
    expect(menu).toHaveAttribute('aria-labelledby', trigger.id);
    const portal = menu.closest('[data-base-ui-portal]');
    expect(portal?.id).toMatch(/^base-ui-\d+$/);
    expect(document.querySelector('[aria-owns]')).toHaveAttribute('aria-owns', portal?.id);
  });
});
