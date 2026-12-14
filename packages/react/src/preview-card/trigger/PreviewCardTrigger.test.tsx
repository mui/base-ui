import * as React from 'react';
import { expect, vi, describe, it, beforeEach } from 'vitest';
import { PreviewCard } from '@base-ui/react/preview-card';
import { fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, describeConformance, resetBrowserPointer, wait } from '#test-utils';

describe('<PreviewCard.Trigger />', () => {
  const { render } = createRenderer();

  beforeEach(resetBrowserPointer);

  describeConformance(<PreviewCard.Trigger />, () => ({
    refInstanceof: window.HTMLAnchorElement,
    render(node) {
      return render(<PreviewCard.Root open>{node}</PreviewCard.Root>);
    },
  }));

  it('throws without PreviewCard.Root or a handle', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<PreviewCard.Trigger />)).rejects.toThrow(
        'Base UI: <PreviewCard.Trigger> must be either used within a <PreviewCard.Root> component or provided with a handle.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it.each([
    { side: 'right', left: 200, top: 0, turnX: 50, turnY: 45 },
    { side: 'bottom', left: 0, top: 160, turnX: 85, turnY: 10 },
  ] as const)(
    'keeps the preview when crossing a sibling toward a popup on the $side until the pointer turns away',
    async ({ side, left, top, turnX, turnY }) => {
      const handle = PreviewCard.createHandle<string>();
      await render(
        <React.Fragment>
          <PreviewCard.Trigger handle={handle} payload="First" href="#" delay={0}>
            One
          </PreviewCard.Trigger>
          <PreviewCard.Trigger handle={handle} payload="Second" href="#" delay={0}>
            Two
          </PreviewCard.Trigger>
          <PreviewCard.Root handle={handle}>
            {({ payload }) => (
              <PreviewCard.Portal>
                <PreviewCard.Positioner data-testid="positioner" side={side}>
                  <PreviewCard.Popup data-testid="popup">{payload}</PreviewCard.Popup>
                </PreviewCard.Positioner>
              </PreviewCard.Portal>
            )}
          </PreviewCard.Root>
        </React.Fragment>,
      );
      const first = screen.getByRole('link', { name: 'One' });
      const second = screen.getByRole('link', { name: 'Two' });
      fireEvent.mouseEnter(first, { clientX: 50, clientY: 10 });
      const popup = await screen.findByTestId('popup');
      expect(popup).toHaveTextContent('First');
      vi.spyOn(screen.getByTestId('positioner'), 'getBoundingClientRect').mockReturnValue(
        new DOMRect(left, top, 240, 200),
      );

      fireEvent.mouseMove(first, { clientX: 50, clientY: 10 });
      fireEvent.mouseLeave(first, { relatedTarget: second, clientX: 70, clientY: 30 });
      fireEvent.mouseEnter(second, { relatedTarget: first, clientX: 70, clientY: 30 });
      fireEvent.mouseMove(second, { clientX: 80, clientY: 40 });
      expect(popup).toHaveTextContent('First');

      fireEvent.mouseMove(second, { clientX: turnX, clientY: turnY });
      await waitFor(() => {
        expect(popup).toHaveTextContent('Second');
      });
    },
  );

  it('stays closed when focus returns to the trigger after leaving the window, once the card has unmounted', async () => {
    const { user } = await render(
      <PreviewCard.Root>
        <PreviewCard.Trigger href="#" delay={0}>
          Trigger
        </PreviewCard.Trigger>
        <PreviewCard.Portal>
          <PreviewCard.Positioner>
            <PreviewCard.Popup data-testid="popup">Content</PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      </PreviewCard.Root>,
    );
    const trigger = screen.getByRole('link', { name: 'Trigger' });

    await user.keyboard('[Tab]');
    expect(trigger).toHaveFocus();
    await waitFor(() => {
      expect(screen.queryByTestId('popup')).not.toBe(null);
    });

    await user.keyboard('[Escape]');
    await waitFor(() => {
      expect(screen.queryByTestId('popup')).toBe(null);
    });

    // Leaving the window blurs the trigger, then the window, while the trigger stays the active
    // element; coming back focuses the window, then the trigger.
    fireEvent.blur(trigger);
    fireEvent.blur(window);
    fireEvent.focus(window);
    fireEvent.focus(trigger);
    await wait(50);

    expect(screen.queryByTestId('popup')).toBe(null);
  });
});
