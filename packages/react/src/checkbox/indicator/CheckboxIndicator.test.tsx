import { expect, vi, describe, beforeEach, it, afterEach } from 'vitest';
import * as React from 'react';
import { Checkbox } from '@base-ui/react/checkbox';
import { createRenderer, describeConformance, isJSDOM } from '#test-utils';
import { fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { CheckboxRootContext } from '../root/CheckboxRootContext';

const testContext = {
  checked: true,
  disabled: false,
  readOnly: false,
  required: false,
  indeterminate: false,
  dirty: false,
  touched: false,
  valid: null,
  filled: false,
  focused: false,
};

describe('<Checkbox.Indicator />', () => {
  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render } = createRenderer();

  describeConformance(<Checkbox.Indicator />, () => ({
    refInstanceof: window.HTMLSpanElement,
    render(node) {
      return render(
        <CheckboxRootContext.Provider value={testContext}>{node}</CheckboxRootContext.Provider>,
      );
    },
  }));

  it('throws a descriptive error when rendered outside <Checkbox.Root>', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<Checkbox.Indicator />)).rejects.toThrow(
        'CheckboxRootContext is missing. Checkbox parts must be placed within <Checkbox.Root>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('should not render indicator by default', async () => {
    await render(
      <Checkbox.Root>
        <Checkbox.Indicator data-testid="indicator" />
      </Checkbox.Root>,
    );
    const indicator = screen.queryByTestId('indicator');
    expect(indicator).toBe(null);
  });

  it('should render indicator when checked', async () => {
    await render(
      <Checkbox.Root checked>
        <Checkbox.Indicator data-testid="indicator" />
      </Checkbox.Root>,
    );
    const indicator = screen.getByTestId('indicator');
    expect(indicator).not.toBe(null);
  });

  describe('prop: keepMounted', () => {
    it('should keep indicator mounted when unchecked', async () => {
      await render(
        <Checkbox.Root>
          <Checkbox.Indicator data-testid="indicator" keepMounted />
        </Checkbox.Root>,
      );
      const indicator = screen.getByTestId('indicator');
      expect(indicator).not.toBe(null);
    });

    it('should keep indicator mounted when checked', async () => {
      await render(
        <Checkbox.Root checked>
          <Checkbox.Indicator data-testid="indicator" keepMounted />
        </Checkbox.Root>,
      );
      const indicator = screen.getByTestId('indicator');
      expect(indicator).not.toBe(null);
    });

    it('should keep indicator mounted when indeterminate', async () => {
      await render(
        <Checkbox.Root indeterminate>
          <Checkbox.Indicator data-testid="indicator" keepMounted />
        </Checkbox.Root>,
      );
      const indicator = screen.getByTestId('indicator');
      expect(indicator).not.toBe(null);
    });
  });

  it('should remove the indicator when there is no exit animation defined', async ({ skip }) => {
    if (isJSDOM) {
      skip();
    }

    function Test() {
      const [checked, setChecked] = React.useState(true);
      return (
        <div>
          <button onClick={() => setChecked(false)}>Close</button>
          <Checkbox.Root checked={checked}>
            <Checkbox.Indicator data-testid="indicator" />
          </Checkbox.Root>
        </div>
      );
    }

    const { user } = await render(<Test />);

    expect(screen.getByTestId('indicator')).not.toBe(null);

    const closeButton = screen.getByText('Close');

    await user.click(closeButton);

    await waitFor(() => {
      expect(screen.queryByTestId('indicator')).toBe(null);
    });
  });

  it.skipIf(isJSDOM)('keeps the indicator mounted after exit with keepMounted', async () => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

    let animationFinished = false;
    const notifyAnimationFinished = () => {
      animationFinished = true;
    };

    function Test() {
      const style = `
        @keyframes test-anim {
          to {
            opacity: 0;
          }
        }

        .animation-test-indicator[data-ending-style] {
          animation: test-anim 1ms;
        }
      `;

      const [checked, setChecked] = React.useState(true);

      return (
        <div>
          {/* eslint-disable-next-line react/no-danger */}
          <style dangerouslySetInnerHTML={{ __html: style }} />
          <button onClick={() => setChecked(false)}>Close</button>
          <Checkbox.Root checked={checked}>
            <Checkbox.Indicator
              className="animation-test-indicator"
              data-testid="indicator"
              onAnimationEnd={notifyAnimationFinished}
              keepMounted
            />
          </Checkbox.Root>
        </div>
      );
    }

    const { user } = await render(<Test />);
    const indicator = screen.getByTestId('indicator');

    const closeButton = screen.getByText('Close');
    await user.click(closeButton);

    await waitFor(() => {
      expect(animationFinished).toBe(true);
    });
    expect(screen.getByTestId('indicator')).toBe(indicator);
    expect(indicator).not.toHaveAttribute('data-ending-style');
  });

  describe.skipIf(isJSDOM)('animations', () => {
    afterEach(() => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
    });

    it('triggers enter animation via data-starting-style when mounting', async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      let transitionFinished = false;
      const getAnimations = vi.fn((): Animation[] => []);

      function notifyTransitionFinished() {
        transitionFinished = true;
      }

      function handleIndicatorRef(element: HTMLSpanElement | null) {
        if (element) {
          element.getAnimations = getAnimations;
        }
      }

      const style = `
        .animation-test-indicator {
          transition: opacity 1ms;
        }

        .animation-test-indicator[data-starting-style],
        .animation-test-indicator[data-ending-style] {
          opacity: 0;
        }
      `;

      function Test() {
        const [checked, setChecked] = React.useState(false);

        function handleCheck() {
          setChecked(true);
        }

        return (
          <div>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: style }} />
            <button onClick={handleCheck}>Check</button>
            <Checkbox.Root checked={checked}>
              <Checkbox.Indicator
                className="animation-test-indicator"
                data-testid="indicator"
                onTransitionEnd={notifyTransitionFinished}
                ref={handleIndicatorRef}
              />
            </Checkbox.Root>
          </div>
        );
      }

      const { user } = await render(<Test />);
      expect(screen.queryByTestId('indicator')).toBe(null);

      await user.click(screen.getByText('Check'));

      await waitFor(() => {
        expect(transitionFinished).toBe(true);
      });

      expect(screen.getByTestId('indicator')).not.toBe(null);
      expect(getAnimations).not.toHaveBeenCalled();
    });

    it('applies data-ending-style before unmount', async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      const style = `
        @keyframes test-anim {
          to {
            opacity: 0;
          }
        }

        .animation-test-indicator[data-ending-style] {
          animation: test-anim 1ms;
        }
      `;

      function Test() {
        const [checked, setChecked] = React.useState(true);

        function handleUncheck() {
          setChecked(false);
        }

        return (
          <div>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: style }} />
            <button onClick={handleUncheck}>Uncheck</button>
            <Checkbox.Root checked={checked}>
              <Checkbox.Indicator className="animation-test-indicator" data-testid="indicator" />
            </Checkbox.Root>
          </div>
        );
      }

      await render(<Test />);
      expect(screen.getByTestId('indicator')).not.toBe(null);

      // `user.click` can yield a frame, which is long enough for the 1ms animation to finish.
      fireEvent.click(screen.getByText('Uncheck'));

      expect(screen.getByTestId('indicator')).toHaveAttribute('data-ending-style');

      await waitFor(() => {
        expect(screen.queryByTestId('indicator')).toBe(null);
      });
    });

    it('removes all indicators in a single commit when multiple checkboxes are unchecked', async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      const style = `
        @keyframes test-anim {
          to {
            opacity: 0;
          }
        }

        .animation-test-indicator[data-ending-style] {
          animation: test-anim 1ms;
        }
      `;

      const indicatorCounts: number[] = [];

      function Test() {
        const [checked, setChecked] = React.useState(true);

        function handleUncheck() {
          setChecked(false);
        }

        return (
          <div>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: style }} />
            <button onClick={handleUncheck}>Uncheck</button>
            <React.Profiler
              id="checkboxes"
              onRender={() => {
                indicatorCounts.push(
                  document.querySelectorAll('[data-testid^="indicator-"]').length,
                );
              }}
            >
              {Array.from({ length: 10 }, (_, index) => (
                <Checkbox.Root checked={checked} key={index}>
                  <Checkbox.Indicator
                    className="animation-test-indicator"
                    data-testid={`indicator-${index}`}
                  />
                </Checkbox.Root>
              ))}
            </React.Profiler>
          </div>
        );
      }

      const { user } = await render(<Test />);

      const commitsBeforeUncheck = indicatorCounts.length;

      await user.click(screen.getByText('Uncheck'));

      await waitFor(() => {
        expect(screen.queryByTestId('indicator-0')).toBe(null);
      });
      expect(screen.queryByTestId('indicator-9')).toBe(null);

      const countsAfterUncheck = indicatorCounts.slice(commitsBeforeUncheck);
      expect(countsAfterUncheck).toContain(0);
      expect(countsAfterUncheck.every((count) => count === 0 || count === 10)).toBe(true);
    });
  });

  it('sets checked/unchecked data attributes and omits both when indeterminate', async () => {
    await render(
      <div>
        <Checkbox.Root checked>
          <Checkbox.Indicator data-testid="checked" />
        </Checkbox.Root>
        <Checkbox.Root>
          <Checkbox.Indicator keepMounted data-testid="unchecked" />
        </Checkbox.Root>
        <Checkbox.Root indeterminate>
          <Checkbox.Indicator data-testid="indeterminate" />
        </Checkbox.Root>
      </div>,
    );

    expect(screen.getByTestId('checked')).toHaveAttribute('data-checked', '');
    expect(screen.getByTestId('checked')).not.toHaveAttribute('data-unchecked');
    expect(screen.getByTestId('unchecked')).toHaveAttribute('data-unchecked', '');
    expect(screen.getByTestId('unchecked')).not.toHaveAttribute('data-checked');
    expect(screen.getByTestId('indeterminate')).toHaveAttribute('data-indeterminate', '');
    expect(screen.getByTestId('indeterminate')).not.toHaveAttribute('data-checked');
    expect(screen.getByTestId('indeterminate')).not.toHaveAttribute('data-unchecked');
  });
});
