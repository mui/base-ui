import { beforeAll, expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { screen, act, fireEvent, waitFor, reactMajor } from '@mui/internal-test-utils';
import { NumberField } from '@base-ui/react/number-field';
import {
  createRenderer,
  describeConformance,
  isJSDOM,
  pasteText,
  fireTouch,
  resetBrowserPointer,
} from '#test-utils';
import { platform } from '@base-ui/utils/platform';

const isWebKit = platform.engine.webkit;

// TODO (@Janpot): Contribute https://github.com/testing-library/user-event/issues/903 and
// rely on `user.pointer()` instead.
let currentPos = { clientX: 0, clientY: 0 };

function createPointerDownEvent(elm: HTMLElement) {
  const box = elm.getBoundingClientRect();
  const centerX = box.left + box.width / 2;
  const centerY = box.top + box.height / 2;
  currentPos = { clientX: centerX, clientY: centerY };
  return new PointerEvent('pointerdown', {
    bubbles: true,
    ...currentPos,
  });
}

function createPointerMoveEvent({ movementX = 0, movementY = 0 }) {
  currentPos = {
    clientX: currentPos.clientX + movementX,
    clientY: currentPos.clientY + movementY,
  };
  return new PointerEvent('pointermove', {
    bubbles: true,
    ...currentPos,
    movementX,
    movementY,
  });
}

describe('<NumberField.ScrubArea />', () => {
  const { render, clock } = createRenderer();

  describeConformance(<NumberField.ScrubArea />, () => ({
    refInstanceof: window.HTMLSpanElement,
    render: async (node) => {
      return render(<NumberField.Root>{node}</NumberField.Root>);
    },
  }));

  it('has presentation role', async () => {
    await render(
      <NumberField.Root>
        <NumberField.ScrubArea />
      </NumberField.Root>,
    );
    expect(screen.queryByRole('presentation')).not.toBe(null);
  });

  describe('touch input', () => {
    function createTouch(identifier: number) {
      return { identifier, clientX: 0, clientY: 0 };
    }

    async function renderScrubArea() {
      await render(
        <NumberField.Root defaultValue={0}>
          <NumberField.Input />
          <NumberField.ScrubArea data-testid="scrub-area" />
        </NumberField.Root>,
      );
      return { scrubArea: screen.getByTestId('scrub-area') };
    }

    it('blocks scrolling for a single-touch scrub', async () => {
      const { scrubArea } = await renderScrubArea();
      const notCanceled = fireTouch(scrubArea, 'touchstart', {
        touches: [createTouch(1)],
      });
      expect(notCanceled).toBe(false);
    });

    it('leaves multi-touch gestures such as pinch-zoom to the browser', async () => {
      const { scrubArea } = await renderScrubArea();
      const notCanceled = fireTouch(scrubArea, 'touchstart', {
        touches: [createTouch(1), createTouch(2)],
      });
      expect(notCanceled).toBe(true);
    });
  });

  describe('pointerdown guards', () => {
    async function renderScrubArea(props?: NumberField.Root.Props) {
      await render(
        <NumberField.Root defaultValue={0} data-testid="root" {...props}>
          <NumberField.Input />
          <NumberField.ScrubArea data-testid="scrub-area">
            <NumberField.ScrubAreaCursor />
          </NumberField.ScrubArea>
        </NumberField.Root>,
      );
      return {
        scrubArea: screen.getByTestId('scrub-area'),
        root: screen.getByTestId('root'),
      };
    }

    it('ignores non-primary pointer buttons', async () => {
      const { scrubArea, root } = await renderScrubArea();

      await act(async () => {
        scrubArea.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 1 }));
      });

      expect(root).not.toHaveAttribute('data-scrubbing');
    });

    it('does not start scrubbing when the field is read-only', async () => {
      const { scrubArea, root } = await renderScrubArea({ readOnly: true });

      await act(async () => {
        scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
      });

      expect(root).not.toHaveAttribute('data-scrubbing');
    });

    it('keeps a selection the consumer sets in onFocus when a mouse press focuses the input', async () => {
      await render(
        <NumberField.Root defaultValue={100}>
          <NumberField.Input onFocus={(event) => event.currentTarget.select()} />
          <NumberField.ScrubArea data-testid="scrub-area" />
        </NumberField.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('textbox');

      await act(async () => {
        screen
          .getByTestId('scrub-area')
          .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }));
      });

      expect(input).toHaveFocus();
      expect(input.selectionStart).toBe(0);
      expect(input.selectionEnd).toBe(input.value.length);
    });
  });

  // Only run the following tests in Chromium/Firefox.
  if (isJSDOM || isWebKit) {
    return;
  }

  it('should increment or decrement the value when scrubbing with the pointer', async () => {
    await render(
      <NumberField.Root defaultValue={0}>
        <NumberField.Input />
        <NumberField.ScrubArea data-testid="scrub-area">
          <NumberField.ScrubAreaCursor />
        </NumberField.ScrubArea>
      </NumberField.Root>,
    );

    const scrubArea = screen.getByTestId('scrub-area');
    const input = screen.getByRole('textbox');

    await act(async () => {
      scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
      scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: -10 }));
    });

    expect(input).toHaveValue('-10');
    await act(async () => {
      scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 5 }));
    });

    expect(input).toHaveValue('-5');

    await act(async () => {
      scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: -2 }));
    });

    expect(input).toHaveValue('-7');
  });

  it.each([
    { name: 'through zero', start: 0.3, step: 0.1, movementX: -3, expected: 0 },
    {
      name: 'at high precision',
      start: 0.8,
      step: 1e-16,
      movementX: 5,
      expected: 0.8000000000000005,
    },
  ])(
    'applies the full pointer movement when scrubbing $name',
    async ({ start, step, movementX, expected }) => {
      const onValueChange = vi.fn();

      await render(
        <NumberField.Root defaultValue={start} step={step} onValueChange={onValueChange}>
          <NumberField.Input />
          <NumberField.ScrubArea data-testid="scrub-area">
            <NumberField.ScrubAreaCursor />
          </NumberField.ScrubArea>
        </NumberField.Root>,
      );

      const scrubArea = screen.getByTestId('scrub-area');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX }));
      });

      expect(onValueChange.mock.lastCall?.[0]).toBe(expected);
    },
  );

  it('tracks visual viewport scale and removes scrub listeners after pointer lock exits', async () => {
    const visualViewport = window.visualViewport;
    if (!visualViewport) {
      throw new Error('Expected visualViewport in a browser test.');
    }

    let scale = 2;
    const scaleGetter = vi.spyOn(visualViewport, 'scale', 'get').mockImplementation(() => scale);
    const addEventListener = vi.spyOn(window, 'addEventListener');
    const removeEventListener = vi.spyOn(window, 'removeEventListener');
    const pointerLock = vi
      .spyOn(document.body, 'requestPointerLock')
      .mockImplementation(() => Promise.resolve());

    try {
      await render(
        <NumberField.Root defaultValue={0} data-testid="root">
          <NumberField.Input />
          <NumberField.ScrubArea data-testid="scrub-area">
            <NumberField.ScrubAreaCursor data-testid="cursor" />
          </NumberField.ScrubArea>
        </NumberField.Root>,
      );

      const scrubArea = screen.getByTestId('scrub-area');
      const root = screen.getByTestId('root');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
      });

      const cursor = screen.getByTestId('cursor');
      expect(cursor.style.transform).toContain('scale(0.5)');

      scale = 4;
      await act(async () => {
        window.dispatchEvent(createPointerMoveEvent({ movementX: 4 }));
      });
      expect(cursor.style.transform).toContain('scale(0.25)');

      const pointerUpListener = addEventListener.mock.calls.find(([type]) => type === 'pointerup');
      const pointerMoveListener = addEventListener.mock.calls.find(
        ([type]) => type === 'pointermove',
      );
      expect(pointerUpListener).toBeDefined();
      expect(pointerMoveListener).toBeDefined();

      await act(async () => {
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      });

      // Firefox releases pointer lock after pointerup.
      await waitFor(() =>
        expect(removeEventListener).toHaveBeenCalledWith('pointerup', pointerUpListener?.[1], true),
      );
      expect(root).not.toHaveAttribute('data-scrubbing');
      expect(screen.queryByTestId('cursor')).toBe(null);
      expect(removeEventListener).toHaveBeenCalledWith(
        'pointermove',
        pointerMoveListener?.[1],
        true,
      );
    } finally {
      scaleGetter.mockRestore();
      addEventListener.mockRestore();
      removeEventListener.mockRestore();
      pointerLock.mockRestore();
    }
  });

  it('clears the root scrubbing state when the scrub area unmounts mid-scrub', async () => {
    function App(props: { scrubAreaMounted: boolean }) {
      return (
        <NumberField.Root defaultValue={0} data-testid="root">
          <NumberField.Input />
          {props.scrubAreaMounted && (
            <NumberField.ScrubArea data-testid="scrub-area">
              <NumberField.ScrubAreaCursor />
            </NumberField.ScrubArea>
          )}
        </NumberField.Root>
      );
    }

    const { setProps } = await render(<App scrubAreaMounted />);

    const scrubArea = screen.getByTestId('scrub-area');
    const root = screen.getByTestId('root');

    await act(async () => {
      scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
      scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: -10 }));
    });

    expect(root).toHaveAttribute('data-scrubbing');

    // Unmount the scrub area before pointerup; the root must not stay stuck in the scrubbing state.
    await act(async () => {
      setProps({ scrubAreaMounted: false });
    });

    expect(root).not.toHaveAttribute('data-scrubbing');
  });

  it('syncs the visible input value when scrubbing after pasting', async () => {
    const onValueChange = vi.fn();

    await render(
      <NumberField.Root defaultValue={10} onValueChange={onValueChange}>
        <NumberField.Input />
        <NumberField.ScrubArea data-testid="scrub-area">
          <NumberField.ScrubAreaCursor />
        </NumberField.ScrubArea>
      </NumberField.Root>,
    );

    const scrubArea = screen.getByTestId('scrub-area');
    const input = screen.getByRole('textbox') as HTMLInputElement;

    // Select the existing value so the paste replaces it rather than inserting at the caret.
    await act(async () => input.focus());
    input.select();
    pasteText(input, '20');

    expect(input).toHaveValue('20');
    expect(onValueChange.mock.lastCall?.[0]).toBe(20);

    await act(async () => {
      scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
      scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 2 }));
    });

    expect(onValueChange.mock.lastCall?.[0]).toBe(22);
    expect(input).toHaveValue('22');
  });

  it('calls onValueChange while scrubbing and onValueCommitted on pointerup', async () => {
    const onValueChange = vi.fn();
    const onValueCommitted = vi.fn();

    await render(
      <NumberField.Root
        defaultValue={0}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input />
        <NumberField.ScrubArea data-testid="scrub-area">
          <NumberField.ScrubAreaCursor />
        </NumberField.ScrubArea>
      </NumberField.Root>,
    );

    const scrubArea = screen.getByTestId('scrub-area');

    await act(async () => {
      scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
      scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 3 }));
    });

    // One or more changes depending on pixel sensitivity and environment
    expect(onValueChange.mock.calls.length).toBeGreaterThan(0);

    await act(async () => {
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });

    await waitFor(() => expect(onValueCommitted).toHaveBeenCalledTimes(1));

    const lastChange = onValueChange.mock.lastCall?.[0];
    const committed = onValueCommitted.mock.calls[0][0];
    expect(committed).toBe(lastChange);
  });

  it('steps from typed text whose change was canceled and commits the stepped value', async () => {
    const onValueChange = vi.fn((_value, details) => {
      if (details.reason === 'input-change') {
        details.cancel();
      }
    });
    const onValueCommitted = vi.fn();

    await render(
      <NumberField.Root
        defaultValue={1}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input />
        <NumberField.ScrubArea data-testid="scrub-area">
          <NumberField.ScrubAreaCursor />
        </NumberField.ScrubArea>
      </NumberField.Root>,
    );

    const scrubArea = screen.getByTestId('scrub-area');
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());

    fireEvent.change(input, { target: { value: '5' } });
    expect(input).toHaveValue('5');
    onValueChange.mockClear();

    await act(async () => {
      scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
      scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 2 }));
    });
    await act(async () => {
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });

    expect(onValueChange.mock.calls.map((call) => call[0])).toEqual([7]);
    await waitFor(() => expect(onValueCommitted.mock.calls.map((call) => call[0])).toEqual([7]));
  });

  it.each([
    { name: 'without moving', movementX: 0 },
    { name: 'after a canceled scrub', movementX: 2 },
  ])(
    'commits the current value on release $name when the controlled value changes mid-scrub',
    async ({ movementX }) => {
      const onValueCommitted = vi.fn();

      function ControlledNumberField() {
        const [value, setValue] = React.useState<number | null>(1);
        return (
          <React.Fragment>
            <NumberField.Root
              value={value}
              onValueChange={(_value, details) => details.cancel()}
              onValueCommitted={onValueCommitted}
            >
              <NumberField.Input />
              <NumberField.ScrubArea data-testid="scrub-area">
                <NumberField.ScrubAreaCursor />
              </NumberField.ScrubArea>
            </NumberField.Root>
            <button type="button" onClick={() => setValue(10)}>
              Set 10
            </button>
          </React.Fragment>
        );
      }

      await render(<ControlledNumberField />);

      const scrubArea = screen.getByTestId('scrub-area');
      const input = screen.getByRole('textbox');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX }));
      });
      expect(input).toHaveValue('1');

      fireEvent.click(screen.getByRole('button', { name: 'Set 10' }));
      expect(input).toHaveValue('10');

      await act(async () => {
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      });

      await waitFor(() => expect(onValueCommitted.mock.calls.map((call) => call[0])).toEqual([10]));
    },
  );

  it('commits the current value on release when a boundary no-op follows a controlled change mid-scrub', async () => {
    const onValueCommitted = vi.fn();

    function ControlledNumberField() {
      const [value, setValue] = React.useState<number | null>(1);
      return (
        <React.Fragment>
          <NumberField.Root
            value={value}
            max={10}
            onValueChange={setValue}
            onValueCommitted={onValueCommitted}
          >
            <NumberField.Input />
            <NumberField.ScrubArea data-testid="scrub-area">
              <NumberField.ScrubAreaCursor />
            </NumberField.ScrubArea>
          </NumberField.Root>
          <button type="button" onClick={() => setValue(10)}>
            Set 10
          </button>
        </React.Fragment>
      );
    }

    await render(<ControlledNumberField />);

    const scrubArea = screen.getByTestId('scrub-area');
    const input = screen.getByRole('textbox');

    await act(async () => {
      scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
      scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 2 }));
    });
    expect(input).toHaveValue('3');

    fireEvent.click(screen.getByRole('button', { name: 'Set 10' }));
    expect(input).toHaveValue('10');

    await act(async () => {
      scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 2 }));
    });
    await act(async () => {
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });

    expect(input).toHaveValue('10');
    await waitFor(() => expect(onValueCommitted.mock.calls.map((call) => call[0])).toEqual([10]));
  });

  it('commits the last applied step on release when a later step is canceled', async () => {
    const onValueCommitted = vi.fn();
    let cancelChanges = false;

    // Controlled and pinned to 1, so the applied step differs from the stored value.
    await render(
      <NumberField.Root
        value={1}
        onValueChange={(_value, details) => {
          if (cancelChanges) {
            details.cancel();
          }
        }}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input />
        <NumberField.ScrubArea data-testid="scrub-area">
          <NumberField.ScrubAreaCursor />
        </NumberField.ScrubArea>
      </NumberField.Root>,
    );

    const scrubArea = screen.getByTestId('scrub-area');

    await act(async () => {
      scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
      scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 2 }));
    });
    cancelChanges = true;
    await act(async () => {
      scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 2 }));
    });
    await act(async () => {
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });

    await waitFor(() => expect(onValueCommitted.mock.calls.map((call) => call[0])).toEqual([3]));
  });

  it('commits once when a canceled scrub is followed by blurring the typed text', async () => {
    const onValueCommitted = vi.fn();

    await render(
      <NumberField.Root
        defaultValue={5}
        onValueChange={(_value, details) => {
          if (details.reason === 'scrub') {
            details.cancel();
          }
        }}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input />
        <NumberField.ScrubArea data-testid="scrub-area">
          <NumberField.ScrubAreaCursor />
        </NumberField.ScrubArea>
      </NumberField.Root>,
    );

    const scrubArea = screen.getByTestId('scrub-area');
    const input = screen.getByRole('textbox');
    await act(async () => input.focus());

    fireEvent.change(input, { target: { value: '10' } });

    await act(async () => {
      scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
      scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 2 }));
    });
    await act(async () => {
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });

    expect(input).toHaveValue('10');
    await waitFor(() => expect(onValueCommitted.mock.calls.map((call) => call[0])).toEqual([10]));

    await act(async () => input.blur());

    expect(onValueCommitted.mock.calls.length).toBe(1);
  });

  it.each([
    { name: 'without moving', movementX: 0, cancelScrub: false },
    { name: 'after a canceled scrub', movementX: 2, cancelScrub: true },
  ])(
    'commits the current value on release $name after an external controlled change',
    async ({ movementX, cancelScrub }) => {
      const onValueCommitted = vi.fn();
      let shouldCancelScrub = false;

      function ControlledNumberField() {
        const [value, setValue] = React.useState<number | null>(1);
        return (
          <React.Fragment>
            <NumberField.Root
              value={value}
              onValueChange={(nextValue, details) => {
                if (shouldCancelScrub && details.reason === 'scrub') {
                  details.cancel();
                  return;
                }
                setValue(nextValue);
              }}
              onValueCommitted={onValueCommitted}
            >
              <NumberField.Input />
              <NumberField.ScrubArea data-testid="scrub-area">
                <NumberField.ScrubAreaCursor />
              </NumberField.ScrubArea>
            </NumberField.Root>
            <button type="button" onClick={() => setValue(10)}>
              Set 10
            </button>
          </React.Fragment>
        );
      }

      await render(<ControlledNumberField />);

      const scrubArea = screen.getByTestId('scrub-area');
      const input = screen.getByRole('textbox');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 2 }));
      });
      await act(async () => {
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      });
      await waitFor(() => expect(onValueCommitted.mock.calls.map((call) => call[0])).toEqual([3]));

      fireEvent.click(screen.getByRole('button', { name: 'Set 10' }));
      expect(input).toHaveValue('10');
      onValueCommitted.mockClear();
      shouldCancelScrub = cancelScrub;

      await act(async () => {
        scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX }));
      });
      await act(async () => {
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      });

      expect(input).toHaveValue('10');
      await waitFor(() => expect(onValueCommitted.mock.calls.map((call) => call[0])).toEqual([10]));
    },
  );

  // Gecko defers the pointer lock release by 20ms, so the scrub is still live right after
  // `pointerup` there; that path is covered by `NumberFieldScrubArea.gecko.test.tsx`.
  it.skipIf(platform.engine.gecko)(
    'ignores pointer movement once the scrub has ended',
    async () => {
      await render(
        <NumberField.Root defaultValue={0}>
          <NumberField.Input />
          <NumberField.ScrubArea data-testid="scrub-area">
            <NumberField.ScrubAreaCursor />
          </NumberField.ScrubArea>
        </NumberField.Root>,
      );

      const scrubArea = screen.getByTestId('scrub-area');
      const input = screen.getByRole('textbox');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 10 }));
      });

      expect(input).toHaveValue('10');

      await act(async () => {
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
        window.dispatchEvent(createPointerMoveEvent({ movementX: 10 }));
      });

      expect(input).toHaveValue('10');
    },
  );

  describe.skipIf(reactMajor < 19)('React.Activity', () => {
    it('does not resume scrubbing when a hidden scrub area is revealed again', async () => {
      const Activity = (
        React as typeof React & {
          Activity: React.ComponentType<{ mode: 'visible' | 'hidden'; children: React.ReactNode }>;
        }
      ).Activity;

      function App(props: { visible: boolean }) {
        return (
          <Activity mode={props.visible ? 'visible' : 'hidden'}>
            <NumberField.Root defaultValue={0}>
              <NumberField.Input />
              <NumberField.ScrubArea data-testid="scrub-area">
                <NumberField.ScrubAreaCursor />
              </NumberField.ScrubArea>
            </NumberField.Root>
          </Activity>
        );
      }

      const { setProps } = await render(<App visible />);

      const scrubArea = screen.getByTestId('scrub-area');
      const input = screen.getByRole('textbox');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 10 }));
      });

      expect(input).toHaveValue('10');

      // Hiding tears the effects down mid-scrub without unmounting; revealing re-runs them.
      await act(async () => setProps({ visible: false }));
      await act(async () => setProps({ visible: true }));

      // No pointer is down anymore, so a bare mouse move must not change the value.
      await act(async () => {
        window.dispatchEvent(createPointerMoveEvent({ movementX: 10 }));
      });

      expect(screen.getByRole('textbox')).toHaveValue('10');
    });
  });

  describe('prop: pixelSensitivity', () => {
    it('does not change the value for a zero-distance move when sensitivity is 0', async () => {
      const onValueChange = vi.fn();

      await render(
        // `snapOnStep` makes a zero-amount step observable: it would snap 3.5 down to 3.
        <NumberField.Root defaultValue={3.5} step={1} snapOnStep onValueChange={onValueChange}>
          <NumberField.Input />
          <NumberField.ScrubArea data-testid="scrub-area" pixelSensitivity={0}>
            <NumberField.ScrubAreaCursor />
          </NumberField.ScrubArea>
        </NumberField.Root>,
      );

      const scrubArea = screen.getByTestId('scrub-area');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 0 }));
      });

      expect(screen.getByRole('textbox')).toHaveValue(new Intl.NumberFormat().format(3.5));
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('should only increment if the pointer movement was greater than or equal to the value', async () => {
      await render(
        <NumberField.Root defaultValue={0}>
          <NumberField.Input />
          <NumberField.ScrubArea data-testid="scrub-area" pixelSensitivity={5}>
            <NumberField.ScrubAreaCursor />
          </NumberField.ScrubArea>
        </NumberField.Root>,
      );

      const scrubArea = screen.getByTestId('scrub-area');
      const input = screen.getByRole('textbox');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: -2 }));
      });

      expect(input).toHaveValue('0');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 2 }));
      });

      expect(input).toHaveValue('0');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 1 }));
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 1 }));
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 1 }));
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 1 }));
      });

      expect(input).toHaveValue('0');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 1 }));
      });

      expect(input).toHaveValue('1');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 5 }));
      });

      expect(input).toHaveValue('6');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: -4 }));
      });

      expect(input).toHaveValue('6');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: -1 }));
      });

      expect(input).toHaveValue('5');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 5 }));
      });

      expect(input).toHaveValue('10');
    });
  });

  describe('prop: teleportDistance', () => {
    it('wraps the virtual cursor around the allowed bounds', async () => {
      // Headless Chromium denies pointer lock, which unmounts the virtual cursor mid-test.
      const pointerLock = vi
        .spyOn(document.body, 'requestPointerLock')
        .mockImplementation(() => Promise.resolve());

      try {
        await render(
          <NumberField.Root defaultValue={0}>
            <NumberField.Input />
            {/* Pin the scrub area so the bounds don't shift as the value (and input width) grows. */}
            <NumberField.ScrubArea
              data-testid="scrub-area"
              teleportDistance={100}
              style={{ position: 'fixed', left: 100, top: 100, width: 20, height: 20 }}
            >
              <NumberField.ScrubAreaCursor data-testid="cursor" />
            </NumberField.ScrubArea>
          </NumberField.Root>,
        );

        const scrubArea = screen.getByTestId('scrub-area');

        await act(async () => {
          scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
        });

        const cursor = screen.getByTestId('cursor');
        // The bare cursor has no size, so its wrap coordinates are the bounds themselves.
        expect(cursor.offsetWidth).toBe(0);

        // Past the right bound (120 + 100 / 2): the cursor reappears at the left one.
        await act(async () => {
          scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 5000 }));
        });
        expect(cursor.style.transform).toContain('translate3d(50px,');

        // And symmetrically past the left bound (100 - 100 / 2).
        await act(async () => {
          scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: -5000 }));
        });
        expect(cursor.style.transform).toContain('translate3d(170px,');
      } finally {
        pointerLock.mockRestore();
      }
    });
  });

  describe('prop: direction', () => {
    it('scrubs on vertical movement when direction is vertical', async () => {
      await render(
        <NumberField.Root defaultValue={0}>
          <NumberField.Input />
          <NumberField.ScrubArea data-testid="scrub-area" direction="vertical">
            <NumberField.ScrubAreaCursor />
          </NumberField.ScrubArea>
        </NumberField.Root>,
      );

      const scrubArea = screen.getByTestId('scrub-area');
      const input = screen.getByRole('textbox');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 10 }));
      });

      expect(input).toHaveValue('0');

      // Upward movement (negative Y) increases the value.
      await act(async () => {
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementY: -10 }));
      });

      expect(input).toHaveValue('10');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementY: 4 }));
      });

      expect(input).toHaveValue('6');
    });

    it('should only scrub if the pointer moved in the given direction', async () => {
      await render(
        <NumberField.Root defaultValue={0}>
          <NumberField.Input />
          <NumberField.ScrubArea data-testid="scrub-area" direction="horizontal">
            <NumberField.ScrubAreaCursor />
          </NumberField.ScrubArea>
        </NumberField.Root>,
      );

      const scrubArea = screen.getByTestId('scrub-area');
      const input = screen.getByRole('textbox');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 10 }));
      });

      expect(input).toHaveValue('10');

      await act(async () => {
        scrubArea.dispatchEvent(createPointerMoveEvent({ movementY: 10 }));
      });

      expect(input).toHaveValue('10');
    });
  });

  it('ignores pointer moves after the release', async () => {
    const onValueChange = vi.fn();
    await render(
      <NumberField.Root defaultValue={0} onValueChange={onValueChange}>
        <NumberField.Input />
        <NumberField.ScrubArea data-testid="scrub-area">
          <NumberField.ScrubAreaCursor />
        </NumberField.ScrubArea>
      </NumberField.Root>,
    );
    const scrubArea = screen.getByTestId('scrub-area');
    const input = screen.getByRole('textbox');

    await act(async () => {
      scrubArea.dispatchEvent(createPointerDownEvent(scrubArea));
      scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: 10 }));
    });
    expect(input).toHaveValue('10');

    // Firefox handles the release after a delay.
    await act(async () => {
      scrubArea.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      scrubArea.dispatchEvent(createPointerMoveEvent({ movementX: -100 }));
    });

    expect(input).toHaveValue('10');
    expect(onValueChange).toHaveBeenCalledTimes(1);
  });

  describe('native clicks', () => {
    beforeAll(resetBrowserPointer);

    clock.withFakeTimers();

    it('should fire onClick once when clicked without scrubbing', async () => {
      const handleClick = vi.fn();

      await render(
        <NumberField.Root defaultValue={0}>
          <NumberField.ScrubArea
            data-testid="scrub-area"
            onClick={handleClick}
            style={{ display: 'inline-block', width: 100, height: 40 }}
          >
            <NumberField.ScrubAreaCursor />
          </NumberField.ScrubArea>
          <NumberField.Input />
        </NumberField.Root>,
      );

      // Real browser input, so the native click and the synthesized one can both happen.
      const { userEvent: browserUser } = await import('vitest/browser');
      await act(() => browserUser.click(screen.getByTestId('scrub-area')));
      // Firefox defers pointer release, which in turn schedules the fallback click.
      clock.runToLast();
      clock.runToLast();

      expect(handleClick).toHaveBeenCalledTimes(1);
    });
  });

  it('should fire onClick on child elements', async () => {
    const handleScrubAreaClick = vi.fn();
    const handleLabelClick = vi.fn();

    const { user } = await render(
      <NumberField.Root defaultValue={0}>
        <NumberField.ScrubArea onClick={handleScrubAreaClick}>
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
          <label onClick={handleLabelClick}>Amount</label>
          <NumberField.ScrubAreaCursor />
        </NumberField.ScrubArea>
      </NumberField.Root>,
    );

    await user.click(screen.getByText('Amount'));

    expect(handleLabelClick.mock.calls.length).toBe(1);
    expect(handleScrubAreaClick.mock.calls.length).toBe(1);
  });
});
