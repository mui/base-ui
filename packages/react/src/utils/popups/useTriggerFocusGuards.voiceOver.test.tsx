import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ignoreActWarnings, screen, waitFor } from '@mui/internal-test-utils';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';
import { createRenderer, isJSDOM } from '#test-utils';

// Kept in a separate file so the module mock doesn't leak into `useTriggerFocusGuards.test.tsx`.
vi.mock('@base-ui/utils/platform', async () => {
  const actual =
    await vi.importActual<typeof import('@base-ui/utils/platform')>('@base-ui/utils/platform');

  return {
    platform: {
      ...actual.platform,
      engine: { ...actual.platform.engine, webkit: true },
      screenReader: { ...actual.platform.screenReader, voiceOver: true },
    },
  };
});

describe.skipIf(isJSDOM)('useTriggerFocusGuards with VoiceOver', () => {
  const { render } = createRenderer();

  beforeEach(() => {
    ignoreActWarnings();
    // The guards outlive `open` only while exit animations run.
    globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
  });

  // VoiceOver's cursor runs a guard's focus handler when it lands on it, and it can land on any
  // guard exposed as a button, whatever its tabIndex. During the exit animation, the trigger and
  // portal guards would move focus into the closing popup or back before the trigger.
  it.each([
    { name: 'Popover', Component: Popover },
    { name: 'Menu', Component: Menu },
  ])(
    '$name: hides the trigger and portal focus guards from VoiceOver during the exit animation',
    async ({ Component }) => {
      const { user } = await render(
        <div>
          <style>{`
            .popup[data-ending-style] { animation: fade-out 1000ms forwards; }
            @keyframes fade-out { to { opacity: 0; } }
          `}</style>
          <Component.Root modal={false}>
            <Component.Trigger>Toggle</Component.Trigger>
            <Component.Portal>
              <Component.Positioner>
                <Component.Popup className="popup" data-testid="popup">
                  Content
                </Component.Popup>
              </Component.Positioner>
            </Component.Portal>
          </Component.Root>
        </div>,
      );

      const trigger = screen.getByRole('button', { name: 'Toggle' });
      await user.click(trigger);
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toBeVisible();
      });

      const outsideGuards = () =>
        Array.from(
          document.querySelectorAll<HTMLElement>(
            '[data-base-ui-focus-guard]:not([data-type="inside"])',
          ),
        );
      // Two guards around the trigger and two around the portal.
      expect(outsideGuards()).toHaveLength(4);
      for (const guard of outsideGuards()) {
        expect(guard).toHaveAttribute('role', 'button');
      }

      await user.keyboard('{Escape}');
      expect(screen.getByTestId('popup')).toHaveAttribute('data-ending-style');

      expect(outsideGuards()).toHaveLength(4);
      for (const guard of outsideGuards()) {
        expect(guard).not.toHaveAttribute('role');
        expect(guard).toHaveAttribute('aria-hidden', 'true');
      }
    },
  );
});
