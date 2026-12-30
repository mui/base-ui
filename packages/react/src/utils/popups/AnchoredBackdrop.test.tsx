import { describe, expect, it } from 'vitest';
import * as React from 'react';
import { screen, waitFor } from '@mui/internal-test-utils';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';
import { createRenderer, isJSDOM } from '#test-utils';

describe.skipIf(isJSDOM)('AnchoredBackdrop', () => {
  const { render } = createRenderer();

  it.each([
    { name: 'Menu', Component: Menu },
    { name: 'Popover', Component: Popover },
  ])('keeps the $name trigger clickable after it scrolls', async ({ Component }) => {
    // The popup stays in place, so scrolling the trigger doesn't render it again.
    const anchor = { getBoundingClientRect: () => new DOMRect(400, 100, 10, 10) };

    await render(
      <div data-testid="scroller" style={{ height: 200, width: 300, overflow: 'auto' }}>
        <div style={{ height: 150 }} />
        <Component.Root defaultOpen modal>
          <Component.Trigger style={{ display: 'block', width: 100, height: 30 }}>
            Open
          </Component.Trigger>
          <Component.Portal>
            <Component.Positioner anchor={anchor}>
              <Component.Popup data-testid="popup" />
            </Component.Positioner>
          </Component.Portal>
        </Component.Root>
        <div style={{ height: 400 }} />
      </div>,
    );

    const trigger = screen.getByText('Open');
    function getElementOverTrigger() {
      const { left, top } = trigger.getBoundingClientRect();
      return document.elementFromPoint(left + 5, top + 5);
    }

    await waitFor(() => expect(getElementOverTrigger()).toBe(trigger));

    const { top } = trigger.getBoundingClientRect();
    screen.getByTestId('scroller').scrollTop = 100;
    expect(trigger.getBoundingClientRect().top).toBe(top - 100);

    await waitFor(() => expect(getElementOverTrigger()).toBe(trigger));
    expect(screen.getByTestId('popup')).toBeVisible();
  });
});
