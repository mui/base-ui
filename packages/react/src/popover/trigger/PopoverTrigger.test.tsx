import { expect, vi, describe, beforeEach, it } from 'vitest';
import * as React from 'react';
import { Popover } from '@base-ui/react/popover';
import {
  createRenderer,
  describeConformance,
  enterWithMouse,
  isJSDOM,
  resetBrowserPointer,
} from '#test-utils';
import {
  act,
  fireEvent,
  flushMicrotasks,
  ignoreActWarnings,
  screen,
  waitFor,
} from '@mui/internal-test-utils';
import { PATIENT_CLICK_THRESHOLD } from '../../internals/constants';

describe('<Popover.Trigger />', () => {
  beforeEach(resetBrowserPointer);

  const { render } = createRenderer();

  describeConformance(<Popover.Trigger />, () => ({
    refInstanceof: window.HTMLButtonElement,
    testRenderPropWith: 'button',
    button: true,
    render(node) {
      return render(<Popover.Root open>{node}</Popover.Root>);
    },
  }));

  it('throws a descriptive error when rendered without a root or a handle', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<Popover.Trigger>Toggle</Popover.Trigger>)).rejects.toThrow(
        '<Popover.Trigger> must be either used within a <Popover.Root> component or provided with a handle.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  describe('prop: disabled', () => {
    it('disables the popover', async () => {
      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger disabled />
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup>Content</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const trigger = screen.getByRole('button');
      expect(trigger).toHaveAttribute('disabled');
      expect(trigger).toHaveAttribute('data-disabled');

      await user.click(trigger);
      expect(screen.queryByText('Content')).toBe(null);

      await user.keyboard('[Tab]');
      expect(document.activeElement).not.toBe(trigger);
    });

    it('custom element', async () => {
      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger disabled render={<span />} nativeButton={false} />
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup>Content</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const trigger = screen.getByRole('button');
      expect(trigger).not.toHaveAttribute('disabled');
      expect(trigger).toHaveAttribute('data-disabled');
      expect(trigger).toHaveAttribute('aria-disabled', 'true');

      await user.click(trigger);
      expect(screen.queryByText('Content')).toBe(null);

      await user.keyboard('[Tab]');
      expect(document.activeElement).not.toBe(trigger);
    });

    it('does not open on hover when disabled', async () => {
      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger disabled openOnHover delay={0} render={<span />} nativeButton={false} />
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup>Content</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const trigger = screen.getByRole('button');
      expect(trigger).toHaveAttribute('data-disabled');

      await user.hover(trigger);
      await flushMicrotasks();

      expect(screen.queryByText('Content')).toBe(null);
      expect(trigger).not.toHaveAttribute('data-popup-open');
    });
  });

  describe('openOnHover opened by touch', () => {
    function MultiTriggerPopover() {
      return (
        <Popover.Root>
          {({ payload }) => (
            <React.Fragment>
              <Popover.Trigger
                payload="One"
                openOnHover
                delay={0}
                closeDelay={0}
                style={{ pointerEvents: 'none' }}
              >
                One
              </Popover.Trigger>
              <Popover.Trigger
                payload="Two"
                openOnHover
                delay={0}
                closeDelay={0}
                style={{ pointerEvents: 'none' }}
              >
                Two
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup>
                    <span data-testid="content">{payload as string}</span>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </React.Fragment>
          )}
        </Popover.Root>
      );
    }

    async function pressTrigger(trigger: HTMLElement, pointerType: 'mouse' | 'touch') {
      // eslint-disable-next-line testing-library/no-unnecessary-act -- flush the complete synthetic press before the browser can dispatch physical pointer movement
      await act(async () => {
        fireEvent.pointerDown(trigger, { pointerType });
        fireEvent.mouseDown(trigger);
        fireEvent.click(trigger, { detail: 1 });
      });
    }

    function hoverTrigger(trigger: HTMLElement) {
      enterWithMouse(trigger);
    }

    // A touch tap leaves the pointer parked wherever the cursor happens to be, so hover must stay
    // disarmed until the popover is reopened by some other means. Otherwise a stray hover over a
    // sibling trigger silently swaps the content the user just tapped for.
    it('keeps ownership on the tapped trigger when a sibling trigger is hovered', async () => {
      await render(<MultiTriggerPopover />);

      const one = screen.getByRole('button', { name: 'One' });
      const two = screen.getByRole('button', { name: 'Two' });

      await pressTrigger(one, 'touch');

      expect(screen.getByTestId('content')).toHaveTextContent('One');

      hoverTrigger(two);
      await flushMicrotasks();

      expect(screen.getByTestId('content')).toHaveTextContent('One');
      expect(two).toHaveAttribute('aria-expanded', 'false');
    });

    // The same hover must still take over when the popover was opened with a mouse, so the guard
    // above can't be a blanket disable.
    it('hands ownership to a hovered sibling trigger when opened by mouse', async () => {
      await render(<MultiTriggerPopover />);

      const one = screen.getByRole('button', { name: 'One' });
      const two = screen.getByRole('button', { name: 'Two' });

      await pressTrigger(one, 'mouse');

      expect(screen.getByTestId('content')).toHaveTextContent('One');

      hoverTrigger(two);
      await flushMicrotasks();

      expect(screen.getByTestId('content')).toHaveTextContent('Two');
      expect(two).toHaveAttribute('aria-expanded', 'true');
    });
  });

  describe('style hooks', () => {
    it('should have the data-popup-open and data-pressed attributes when open by clicking', async () => {
      await render(
        <Popover.Root>
          <Popover.Trigger />
        </Popover.Root>,
      );

      const trigger = screen.getByRole('button');

      await act(async () => {
        trigger.click();
      });

      expect(trigger).toHaveAttribute('data-popup-open');
      expect(trigger).toHaveAttribute('data-pressed');
    });

    it('should have the data-popup-open but not the data-pressed attribute when open by hover', async () => {
      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger openOnHover delay={0} />
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup />
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const trigger = screen.getByRole('button');

      await user.hover(trigger);

      expect(trigger).toHaveAttribute('data-popup-open');
      expect(trigger).not.toHaveAttribute('data-pressed');
    });

    it('adds data-pressed when a click takes over an immediate hover', async () => {
      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger delay={0} openOnHover />
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup />
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const trigger = screen.getByRole('button');

      await user.hover(trigger);
      expect(trigger).toHaveAttribute('data-popup-open');
      expect(trigger).not.toHaveAttribute('data-pressed');

      await act(async () => {
        trigger.click();
      });

      expect(trigger).toHaveAttribute('data-popup-open');
      expect(trigger).toHaveAttribute('data-pressed');
    });

    it('should have the data-popup-open and data-pressed attributes when open by click when `openOnHover=true`', async () => {
      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger openOnHover />
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup />
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const trigger = screen.getByRole('button');

      await user.hover(trigger);
      await act(async () => {
        trigger.click();
      });

      expect(trigger).toHaveAttribute('data-popup-open');
      expect(trigger).toHaveAttribute('data-pressed');
    });
  });

  describe('prop: openOnHover', () => {
    const { clock, render: renderFakeTimers } = createRenderer();

    clock.withFakeTimers();

    let setOpen: (nextOpen: boolean) => void = () => {};

    function ControlledPopover(props: { keepMounted?: boolean }) {
      const [isOpen, setIsOpen] = React.useState(false);
      setOpen = setIsOpen;
      return (
        <Popover.Root open={isOpen} onOpenChange={setIsOpen}>
          <Popover.Trigger openOnHover delay={100}>
            Open
          </Popover.Trigger>
          <Popover.Portal keepMounted={props.keepMounted}>
            <Popover.Positioner>
              <Popover.Popup>Content</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      );
    }

    function hover(trigger: HTMLElement) {
      enterWithMouse(trigger);
      clock.tick(100);
    }

    async function closeThroughProp() {
      await act(async () => setOpen(false));
      await flushMicrotasks();
      expect(screen.queryByText('Content')).toBe(null);
    }

    it('opens on hover after a popover opened by a hover and pinned by a click is closed through the `open` prop', async () => {
      await renderFakeTimers(<ControlledPopover />);
      const trigger = screen.getByRole('button', { name: 'Open' });

      hover(trigger);
      await flushMicrotasks();
      expect(trigger).toHaveAttribute('data-popup-open');
      expect(trigger).not.toHaveAttribute('data-pressed');

      fireEvent.click(trigger);
      await flushMicrotasks();
      expect(trigger).toHaveAttribute('data-pressed');

      await closeThroughProp();

      fireEvent.mouseLeave(trigger);
      hover(trigger);
      await flushMicrotasks();

      expect(screen.queryByText('Content')).not.toBe(null);
    });

    it('opens again only once the pointer re-enters the trigger after a popover opened by a click is closed through the `open` prop', async () => {
      await renderFakeTimers(<ControlledPopover />);
      const trigger = screen.getByRole('button', { name: 'Open' });

      enterWithMouse(trigger);
      fireEvent.click(trigger);
      await flushMicrotasks();
      expect(screen.queryByText('Content')).not.toBe(null);

      await closeThroughProp();

      fireEvent.mouseMove(trigger, { movementX: 5 });
      clock.tick(100);
      await flushMicrotasks();
      expect(screen.queryByText('Content')).toBe(null);

      fireEvent.mouseLeave(trigger);
      hover(trigger);
      await flushMicrotasks();
      expect(screen.queryByText('Content')).not.toBe(null);
    });

    it('does not reopen a retained popover from a hover delay that was pending when a click opened it, once it is closed through the `open` prop', async () => {
      await renderFakeTimers(<ControlledPopover keepMounted />);
      const trigger = screen.getByRole('button', { name: 'Open' });

      enterWithMouse(trigger);
      clock.tick(50);
      fireEvent.click(trigger);
      await flushMicrotasks();
      expect(trigger).toHaveAttribute('aria-expanded', 'true');

      await act(async () => setOpen(false));
      await flushMicrotasks();
      expect(trigger).toHaveAttribute('aria-expanded', 'false');

      clock.tick(100);
      await flushMicrotasks();

      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    it('drops a delayed hover close when hover is disabled before Escape closes the popover', async () => {
      function App({ openOnHover }: { openOnHover: boolean }) {
        return (
          <Popover.Root>
            <Popover.Trigger openOnHover={openOnHover} delay={0} closeDelay={1000}>
              Open
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup>Content</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        );
      }

      const { rerender } = await renderFakeTimers(<App openOnHover />, { strict: false });
      const trigger = screen.getByRole('button', { name: 'Open' });
      enterWithMouse(trigger);
      await flushMicrotasks();
      fireEvent.mouseLeave(trigger, { relatedTarget: document.body, clientY: -100 });
      fireEvent.mouseMove(document.body, { clientX: -100, clientY: -100 });
      clock.tick(100);
      await flushMicrotasks();
      expect(trigger).toHaveAttribute('data-popup-open');

      await rerender(<App openOnHover={false} />);
      await act(async () => trigger.focus());
      fireEvent.keyDown(trigger, { key: 'Escape' });
      await flushMicrotasks();
      expect(screen.queryByText('Content')).toBe(null);

      fireEvent.click(trigger);
      await flushMicrotasks();
      expect(trigger).toHaveAttribute('data-pressed');
      clock.tick(1000);
      await flushMicrotasks();
      expect(trigger).toHaveAttribute('data-popup-open');
    });
  });

  describe('impatient clicks with `openOnHover=true`', () => {
    const { clock, render: renderFakeTimers } = createRenderer();

    clock.withFakeTimers();

    it('closes the popover if the user clicks patiently', async () => {
      await renderFakeTimers(
        <Popover.Root>
          <Popover.Trigger delay={0} openOnHover />
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup />
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);

      clock.tick(PATIENT_CLICK_THRESHOLD);

      fireEvent.click(trigger);

      expect(trigger).not.toHaveAttribute('data-popup-open');

      // Leaving the trigger afterwards doesn't reopen it.
      fireEvent.mouseLeave(trigger);

      expect(trigger).not.toHaveAttribute('data-popup-open');
    });

    it('sticks if the user clicks impatiently', async () => {
      await renderFakeTimers(
        <Popover.Root>
          <Popover.Trigger delay={0} openOnHover />
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup />
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);

      // The hover opened the popover, so the click below lands on an open popover.
      expect(trigger).toHaveAttribute('data-popup-open');

      clock.tick(PATIENT_CLICK_THRESHOLD - 1);

      fireEvent.click(trigger);

      expect(trigger).toHaveAttribute('data-popup-open');

      fireEvent.mouseLeave(trigger);

      expect(trigger).toHaveAttribute('data-popup-open');

      clock.tick(1);

      expect(trigger).toHaveAttribute('data-popup-open');
    });

    it('sticks when clicked before the hover delay completes', async () => {
      await renderFakeTimers(
        <Popover.Root>
          <Popover.Trigger openOnHover delay={300}>
            Open
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup>Content</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);

      clock.tick(100);

      // User clicks impatiently to open
      fireEvent.click(trigger);

      expect(trigger).toHaveAttribute('data-popup-open');

      fireEvent.mouseLeave(trigger);

      expect(trigger).toHaveAttribute('data-popup-open');
    });

    it('should keep the popover open when re-hovered and clicked within the patient threshold', async () => {
      await render(
        <Popover.Root>
          <Popover.Trigger openOnHover delay={100}>
            Open
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup>Content</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const trigger = screen.getByRole('button');

      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);

      clock.tick(100);
      await flushMicrotasks();

      expect(screen.getByText('Content')).not.toBe(null);

      clock.tick(PATIENT_CLICK_THRESHOLD);

      fireEvent.mouseLeave(trigger);
      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);

      fireEvent.click(trigger);
      expect(screen.getByText('Content')).not.toBe(null);
    });
  });

  describe.skipIf(isJSDOM)('opened by hover', () => {
    beforeEach(() => {
      ignoreActWarnings();
    });

    async function renderOpenedByHover(tabIndex?: number) {
      const { userEvent: user } = await import('vitest/browser');
      await render(
        <div>
          <button data-testid="before">Before</button>
          <Popover.Root>
            <Popover.Trigger openOnHover delay={0} tabIndex={tabIndex}>
              Toggle
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup>
                  <button>Inside</button>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <button data-testid="after">After</button>
        </div>,
      );

      const trigger = screen.getByRole('button', { name: 'Toggle' });
      await user.hover(trigger);
      await waitFor(() => {
        expect(trigger).toHaveAttribute('aria-expanded', 'true');
      });
      return { trigger, user };
    }

    it.each([
      { direction: 'forward', destination: 'after' },
      { direction: 'backward', destination: 'before' },
    ])('tabs $direction from the trigger in native order', async ({ direction, destination }) => {
      const { trigger, user } = await renderOpenedByHover();
      await act(async () => trigger.focus());
      expect(trigger).toHaveFocus();

      await user.tab({ shift: direction === 'backward' });

      expect(screen.getByTestId(destination)).toHaveFocus();
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
    });

    it.each([
      { tabIndex: 0, result: 'onto the trigger' },
      { tabIndex: -1, result: 'past an untabbable trigger' },
    ])('tabs $result', async ({ tabIndex }) => {
      const { trigger, user } = await renderOpenedByHover(tabIndex);
      await act(async () => screen.getByTestId('before').focus());

      await user.tab();

      expect(tabIndex === 0 ? trigger : screen.getByTestId('after')).toHaveFocus();
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
    });
  });

  it.skipIf(isJSDOM)(
    'should toggle closed with Enter or Space when rendering a <div>',
    async () => {
      ignoreActWarnings();
      const { userEvent: user } = await import('vitest/browser');
      const { render: vbrRender, cleanup } = await import('vitest-browser-react');

      try {
        await vbrRender(
          <div>
            <Popover.Root>
              <Popover.Trigger render={<div />} nativeButton={false} data-testid="div-trigger">
                Toggle
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup>Content</Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
            <button data-testid="other-button">Other button</button>
          </div>,
        );

        const trigger = screen.getByTestId('div-trigger');

        await act(async () => trigger.focus());
        await user.keyboard('[Enter]');
        expect(screen.queryByText('Content')).not.toBe(null);

        await waitFor(() => expect(screen.getByText('Content')).toHaveFocus());
        await user.tab({ shift: true });
        expect(document.activeElement).toBe(trigger);

        await user.keyboard('[Enter]');
        await waitFor(() => {
          expect(screen.queryByText('Content')).toBe(null);
        });

        await user.keyboard('[Enter]');
        expect(screen.queryByText('Content')).not.toBe(null);

        await waitFor(() => expect(screen.getByText('Content')).toHaveFocus());
        await user.tab({ shift: true });
        expect(document.activeElement).toBe(trigger);

        await user.keyboard('[Space]');
        expect(screen.queryByText('Content')).toBe(null);

        await user.keyboard('[Space]');
        expect(screen.queryByText('Content')).not.toBe(null);

        await waitFor(() => expect(screen.getByText('Content')).toHaveFocus());
        await user.tab({ shift: true });
        expect(document.activeElement).toBe(trigger);

        await user.keyboard('[Space]');
        expect(screen.queryByText('Content')).toBe(null);
      } finally {
        await cleanup();
      }
    },
  );
});
