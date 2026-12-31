import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import { Combobox } from '@base-ui/react/combobox';
import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';
import { createRenderer } from '#test-utils';

vi.mock('@base-ui/utils/platform', async () => {
  const actual =
    await vi.importActual<typeof import('@base-ui/utils/platform')>('@base-ui/utils/platform');

  return {
    ...actual,
    platform: {
      ...actual.platform,
      os: { ...actual.platform.os, ios: true },
    },
  };
});

type InitialFocus = (interactionType: InteractionType) => void;

describe('trigger open method on iOS', () => {
  const { render } = createRenderer();

  it.each<{ name: string; element: (initialFocus: InitialFocus) => React.JSX.Element }>([
    {
      name: 'Combobox',
      element: (initialFocus) => (
        <Combobox.Root>
          <Combobox.Trigger data-testid="trigger">Open</Combobox.Trigger>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup initialFocus={initialFocus}>
                <Combobox.Input />
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      ),
    },
    {
      name: 'Dialog',
      element: (initialFocus) => (
        <Dialog.Root>
          <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Popup initialFocus={initialFocus} />
          </Dialog.Portal>
        </Dialog.Root>
      ),
    },
    {
      name: 'Popover',
      element: (initialFocus) => (
        <Popover.Root>
          <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup initialFocus={initialFocus} />
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      ),
    },
  ])('opens $name with `touch` when a tap fires no pointerdown', async ({ element }) => {
    const initialFocus = vi.fn<InitialFocus>();
    await render(element(initialFocus));

    const trigger = screen.getByTestId('trigger');

    // Tapping the hit slop around the trigger fires these without a `pointerdown`.
    fireEvent.mouseDown(trigger, { detail: 1 });
    fireEvent.click(trigger, { detail: 1 });

    await waitFor(() => {
      expect(initialFocus).toHaveBeenCalled();
    });
    expect(initialFocus.mock.calls).toEqual([['touch']]);
  });
});
