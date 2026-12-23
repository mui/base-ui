import { expect, vi, describe, it, beforeEach } from 'vitest';
import { Popover } from '@base-ui/react/popover';
import { screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, resetBrowserPointer } from '#test-utils';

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
describe('<Popover.Trigger /> with the React 17 id fallback', () => {
  const { render, renderToString } = createRenderer();

  beforeEach(resetBrowserPointer);

  function TestPopover() {
    return (
      <Popover.Root>
        <Popover.Trigger openOnHover delay={0}>
          Actions
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup>Content</Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    );
  }

  it('opens on hover', async () => {
    const { user } = await render(<TestPopover />);

    const trigger = screen.getByRole('button', { name: 'Actions' });
    expect(trigger.id).toMatch(/^base-ui-\d+$/);
    expect(screen.queryByRole('dialog')).toBe(null);

    await user.hover(trigger);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBe(null);
    });
  });

  it('keeps the server-rendered trigger and opens the popup on hover after hydration', async () => {
    const { hydrate } = renderToString(<TestPopover />);

    const trigger = screen.getByRole('button', { name: 'Actions' });
    expect(trigger).not.toHaveAttribute('id');

    const { user } = hydrate();

    await waitFor(() => {
      expect(trigger.id).toMatch(/^base-ui-\d+$/);
    });
    expect(screen.getByRole('button', { name: 'Actions' })).toBe(trigger);
    expect(screen.queryByRole('dialog')).toBe(null);

    await user.hover(trigger);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBe(null);
    });
  });
});
