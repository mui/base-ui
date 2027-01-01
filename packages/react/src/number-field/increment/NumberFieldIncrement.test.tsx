import { expect, describe, it, onTestFinished, vi } from 'vitest';
import { act, screen, fireEvent } from '@mui/internal-test-utils';
import { platform } from '@base-ui/utils/platform';
import { NumberField } from '@base-ui/react/number-field';
import { createRenderer, describeConformance, isJSDOM } from '#test-utils';
import { CHANGE_VALUE_TICK_DELAY, START_AUTO_CHANGE_DELAY } from '../utils/constants';

// Mirrors the touch settle delay in `usePressAndHold`.
const TOUCH_TIMEOUT = 50;

describe('<NumberField.Increment />', () => {
  const { render, clock } = createRenderer();

  describeConformance(<NumberField.Increment />, () => ({
    refInstanceof: window.HTMLButtonElement,
    testRenderPropWith: 'button',
    button: true,
    render(node) {
      return render(<NumberField.Root>{node}</NumberField.Root>);
    },
  }));

  describe('press and hold', () => {
    clock.withFakeTimers();

    function TestNumberField() {
      return (
        <NumberField.Root defaultValue={0}>
          <NumberField.Increment />
          <NumberField.Input />
        </NumberField.Root>
      );
    }

    it('stops the hold on release when an ancestor stops pointerup propagation', async () => {
      await render(
        <div onPointerUp={(event) => event.stopPropagation()}>
          <NumberField.Root defaultValue={0}>
            <NumberField.Increment />
            <NumberField.Input />
          </NumberField.Root>
        </div>,
      );

      const button = screen.getByRole('button');
      const input = screen.getByRole('textbox');

      fireEvent.pointerDown(button, { pointerType: 'mouse' });

      expect(input).toHaveValue('1');

      fireEvent.pointerUp(button, { pointerType: 'mouse' });
      fireEvent.mouseUp(button);

      clock.tick(START_AUTO_CHANGE_DELAY);
      clock.tick(CHANGE_VALUE_TICK_DELAY);
      clock.tick(CHANGE_VALUE_TICK_DELAY);

      expect(input).toHaveValue('1');
    });

    it('starts the hold once a touch press settles and ignores the compatibility click', async () => {
      await render(<TestNumberField />);

      const input = screen.getByRole('textbox');
      const increment = screen.getByRole('button', { name: 'Increase' });

      fireEvent.touchStart(increment);
      fireEvent.pointerDown(increment, { pointerType: 'touch' });

      expect(input).toHaveValue('0');

      clock.tick(TOUCH_TIMEOUT);

      expect(input).toHaveValue('1');

      clock.tick(START_AUTO_CHANGE_DELAY);
      clock.tick(CHANGE_VALUE_TICK_DELAY);
      clock.tick(CHANGE_VALUE_TICK_DELAY);

      expect(input).toHaveValue('3');

      fireEvent.pointerUp(increment, { pointerType: 'touch' });
      fireEvent.touchEnd(increment);
      fireEvent.click(increment, { detail: 1 });

      clock.tick(CHANGE_VALUE_TICK_DELAY);

      expect(input).toHaveValue('3');
    });

    it.each([
      { name: 'during the hold', canceledAfter: START_AUTO_CHANGE_DELAY, expected: '1' },
      { name: 'before the hold starts', canceledAfter: 0, expected: '0' },
    ])('stops when the browser cancels the touch $name', async ({ canceledAfter, expected }) => {
      await render(<TestNumberField />);

      const input = screen.getByRole('textbox');
      const increment = screen.getByRole('button', { name: 'Increase' });

      fireEvent.touchStart(increment);
      fireEvent.pointerDown(increment, { pointerType: 'touch' });
      clock.tick(canceledAfter);
      fireEvent.pointerCancel(increment, { pointerType: 'touch' });

      clock.tick(TOUCH_TIMEOUT);
      clock.tick(START_AUTO_CHANGE_DELAY);
      clock.tick(CHANGE_VALUE_TICK_DELAY);
      clock.tick(CHANGE_VALUE_TICK_DELAY);

      expect(input).toHaveValue(expected);

      // The canceled touch has no click, so the next one is an action of its own.
      fireEvent.click(increment, { detail: 1 });

      expect(input).toHaveValue(String(Number(expected) + 1));
    });

    it('handles a click without a pointer press', async () => {
      await render(<TestNumberField />);

      const input = screen.getByRole('textbox');
      const increment = screen.getByRole('button', { name: 'Increase' });

      // NVDA in Firefox clicks with the `detail` of a mouse, without any pointer event.
      fireEvent.click(increment, { detail: 1 });

      expect(input).toHaveValue('1');

      // A press released out of the button doesn't click it.
      fireEvent.pointerDown(increment, { pointerType: 'mouse' });
      fireEvent.mouseLeave(increment);
      fireEvent.pointerUp(document.body, { pointerType: 'mouse' });

      expect(input).toHaveValue('2');

      fireEvent.click(increment, { detail: 1 });

      expect(input).toHaveValue('3');
    });

    it('steps once per mouse click inside a closed shadow root', async () => {
      const host = document.body.appendChild(document.createElement('div'));
      const shadowRoot = host.attachShadow({ mode: 'closed' });
      const container = shadowRoot.appendChild(document.createElement('div'));
      onTestFinished(() => host.remove());

      await render(<TestNumberField />, { container });

      const input = shadowRoot.querySelector('input')!;
      const increment = shadowRoot.querySelector('button')!;

      fireEvent.pointerDown(increment, { pointerType: 'mouse' });
      fireEvent.pointerUp(increment, { pointerType: 'mouse' });

      expect(input).toHaveValue('1');

      fireEvent.click(increment, { detail: 1 });

      expect(input).toHaveValue('1');
    });

    it('handles a click without a pointer after a touch hold', async () => {
      await render(<TestNumberField />);

      const input = screen.getByRole('textbox');
      const increment = screen.getByRole('button', { name: 'Increase' });

      fireEvent.touchStart(increment);
      fireEvent.pointerDown(increment, { pointerType: 'touch' });
      clock.tick(TOUCH_TIMEOUT);
      fireEvent.pointerUp(increment, { pointerType: 'touch' });
      fireEvent.touchEnd(increment);
      fireEvent.click(increment, { detail: 1 });

      expect(input).toHaveValue('1');

      // Assistive technology activates the button with a click that has no `detail`.
      fireEvent.click(increment, { detail: 0 });

      expect(input).toHaveValue('2');
    });

    it('does not start the hold when the touch moves like a scroll', async () => {
      await render(<TestNumberField />);

      const input = screen.getByRole('textbox');
      const increment = screen.getByRole('button', { name: 'Increase' });

      fireEvent.touchStart(increment);
      fireEvent.pointerDown(increment, { pointerType: 'touch', clientX: 0, clientY: 0 });
      fireEvent.pointerMove(increment, { pointerType: 'touch', clientX: 0, clientY: 20 });

      clock.tick(TOUCH_TIMEOUT);
      clock.tick(START_AUTO_CHANGE_DELAY);
      clock.tick(CHANGE_VALUE_TICK_DELAY);

      expect(input).toHaveValue('0');
    });

    it('treats a touch press with several small moves as a tap', async () => {
      await render(<TestNumberField />);

      const input = screen.getByRole('textbox');
      const increment = screen.getByRole('button', { name: 'Increase' });

      fireEvent.touchStart(increment);
      fireEvent.pointerDown(increment, { pointerType: 'touch', clientX: 0, clientY: 0 });
      fireEvent.pointerMove(increment, { pointerType: 'touch', clientX: 1, clientY: 0 });
      fireEvent.pointerMove(increment, { pointerType: 'touch', clientX: 2, clientY: 0 });
      fireEvent.pointerMove(increment, { pointerType: 'touch', clientX: 3, clientY: 0 });

      clock.tick(TOUCH_TIMEOUT);
      clock.tick(START_AUTO_CHANGE_DELAY);

      expect(input).toHaveValue('0');

      fireEvent.pointerUp(increment, { pointerType: 'touch' });
      fireEvent.touchEnd(increment);
      fireEvent.click(increment, { detail: 1 });

      expect(input).toHaveValue('1');
    });
  });

  it('places the caret at the end of the input when a mouse press focuses it', async () => {
    await render(
      <NumberField.Root defaultValue={100}>
        <NumberField.Increment />
        <NumberField.Input />
      </NumberField.Root>,
    );

    const button = screen.getByRole('button');
    const input = screen.getByRole<HTMLInputElement>('textbox');

    fireEvent.pointerDown(button, { pointerType: 'mouse', button: 0 });

    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(input.value.length);
    expect(input.selectionEnd).toBe(input.value.length);
  });

  describe('prop: snapOnStep', () => {
    it('should increment by exact step without rounding when snapOnStep is false', async () => {
      await render(
        <NumberField.Root defaultValue={2.7} step={2} snapOnStep={false}>
          <NumberField.Increment />
          <NumberField.Input />
        </NumberField.Root>,
      );

      const button = screen.getByRole('button');
      fireEvent.click(button);

      expect(screen.getByRole('textbox')).toHaveValue((4.7).toLocaleString());
    });

    it('should snap on increment when snapOnStep is true', async () => {
      await render(
        <NumberField.Root defaultValue={1.3} snapOnStep>
          <NumberField.Increment />
          <NumberField.Input />
        </NumberField.Root>,
      );

      const button = screen.getByRole('button');
      fireEvent.click(button);

      expect(screen.getByRole('textbox')).toHaveValue('2');

      fireEvent.change(screen.getByRole('textbox'), { target: { value: '1.9' } });
      fireEvent.click(button);

      expect(screen.getByRole('textbox')).toHaveValue('2');

      fireEvent.change(screen.getByRole('textbox'), { target: { value: '-0.2' } });
      fireEvent.click(button);

      expect(screen.getByRole('textbox')).toHaveValue('0');
    });

    it('should increment with respect to the min value', async () => {
      await render(
        <NumberField.Root defaultValue={1} min={1} step={2} snapOnStep>
          <NumberField.Increment />
          <NumberField.Input />
        </NumberField.Root>,
      );

      const button = screen.getByRole('button');
      const input = screen.getByRole('textbox');

      fireEvent.click(button);
      expect(input).toHaveValue('3');

      fireEvent.click(button);
      expect(input).toHaveValue('5');

      fireEvent.change(input, { target: { value: '1.112' } });
      fireEvent.click(button);
      expect(input).toHaveValue('3');

      fireEvent.change(input, { target: { value: '0.999' } });
      fireEvent.click(button);
      expect(input).toHaveValue('1');
    });
  });

  // A label forwards its click to the first button inside it, which got no press of its own.
  it.skipIf(isJSDOM || platform.engine.webkit)(
    'ignores the click that a wrapping label forwards',
    async () => {
      const onDecrementClick = vi.fn();
      await render(
        <label>
          <span>Amount</span>
          <NumberField.Root defaultValue={5}>
            <NumberField.Decrement onClick={onDecrementClick} />
            <NumberField.Input />
            <NumberField.Increment />
          </NumberField.Root>
        </label>,
      );

      const { userEvent: browserUser } = await import('vitest/browser');
      const input = screen.getByRole('textbox');

      await act(() => browserUser.click(screen.getByText('Amount')));

      expect(onDecrementClick).toHaveBeenCalledTimes(1);
      expect(input).toHaveValue('5');

      await act(() => browserUser.click(screen.getByRole('button', { name: 'Decrease' })));

      expect(input).toHaveValue('4');
    },
  );
});
