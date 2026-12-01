import { expect, describe, it } from 'vitest';
import { Popover } from '@base-ui/react/popover';
import { Dialog } from '@base-ui/react/dialog';
import { screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';

describe('popupParts shared behaviors', () => {
  const { render } = createRenderer();

  it('wires backdrop hidden and open/closed state attributes', async () => {
    const { setProps } = await render(
      <Popover.Root open={false}>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Portal keepMounted>
          <Popover.Backdrop data-testid="backdrop" />
          <Popover.Positioner>
            <Popover.Popup>Body</Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );

    const backdrop = screen.getByTestId('backdrop');
    expect(backdrop).toHaveAttribute('role', 'presentation');
    expect(backdrop).toHaveAttribute('hidden');
    expect(backdrop).toHaveAttribute('data-closed');

    await setProps({ open: true });

    expect(backdrop).not.toHaveAttribute('hidden');
    expect(backdrop).toHaveAttribute('data-open');
  });

  it('wires arrow aria-hidden and data-side', async () => {
    await render(
      <Popover.Root open>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner side="right">
            <Popover.Popup>
              <Popover.Arrow data-testid="arrow" />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );

    const arrow = screen.getByTestId('arrow');
    expect(arrow).toHaveAttribute('aria-hidden', 'true');
    expect(arrow).toHaveAttribute('data-side', 'right');
  });

  it('wires custom and undefined label ids to the popup', async () => {
    await render(
      <Dialog.Root open modal={false}>
        <Dialog.Portal>
          <Dialog.Popup>
            <Dialog.Title id={undefined}>Title</Dialog.Title>
            <Dialog.Description id="custom-desc">Desc</Dialog.Description>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>,
    );

    const title = screen.getByRole('heading');
    const dialog = screen.getByRole('dialog');
    expect(title.id).not.toBe('');
    expect(dialog).toHaveAttribute('aria-labelledby', title.id);
    expect(dialog).toHaveAttribute('aria-describedby', 'custom-desc');
  });
});
