import { expect, vi, beforeEach, afterEach, it, describe } from 'vitest';
import { act, fireEvent, render, screen } from '@mui/internal-test-utils';
import * as React from 'react';
import { createRenderer, isJSDOM, useTestInteractions } from '#test-utils';
import { Tooltip } from '@base-ui/react/tooltip';
import { useFloating } from '../../../../test/floating-ui-tests/useFloating';
import { useFocus } from './useFocus';

describe.skipIf(!isJSDOM)('useFocus', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not reopen when focus is restored after leaving the tab', async () => {
    function App() {
      const [open, setOpen] = React.useState(false);
      const { refs, context } = useFloating({
        open,
        onOpenChange: setOpen,
      });
      const { getReferenceProps, getFloatingProps } = useTestInteractions([
        useFocus(context.rootStore, { delay: 100 }),
      ]);

      return (
        <React.Fragment>
          <button {...getReferenceProps({ ref: refs.setReference })} />
          {open && <div role="tooltip" {...getFloatingProps({ ref: refs.setFloating })} />}
        </React.Fragment>
      );
    }

    render(<App />);
    const button = screen.getByRole('button');

    await act(async () => {
      button.focus();
    });

    window.dispatchEvent(new Event('blur'));
    fireEvent.focus(button);

    await act(async () => {
      vi.advanceTimersByTime(200);
    });

    expect(screen.queryByRole('tooltip')).toBe(null);
  });
});

describe('window focus listeners', () => {
  const { render } = createRenderer();

  it('shares the blur listener until the last enabled trigger leaves', async () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const blurListeners = () =>
      add.mock.calls.filter(([type]) => type === 'blur').length -
      remove.mock.calls.filter(([type]) => type === 'blur').length;

    function Triggers({ disableFirst = false }) {
      return (
        <React.Fragment>
          <Tooltip.Root>
            <Tooltip.Trigger disabled={disableFirst}>First</Tooltip.Trigger>
          </Tooltip.Root>
          <Tooltip.Root>
            <Tooltip.Trigger>Second</Tooltip.Trigger>
          </Tooltip.Root>
        </React.Fragment>
      );
    }

    const { setProps, unmount } = await render(<Triggers />);
    expect(blurListeners()).toBe(1);
    await setProps({ disableFirst: true });
    expect(blurListeners()).toBe(1);
    await unmount();
    expect(blurListeners()).toBe(0);
  });
});
