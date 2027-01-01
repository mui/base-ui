import { afterEach, expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { Tabs } from '@base-ui/react/tabs';
import { act, reactMajor, screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, describeConformance, isJSDOM, waitSingleFrame } from '#test-utils';

describe('<Tabs.Panel />', () => {
  const { render } = createRenderer();

  describeConformance(<Tabs.Panel value="1" keepMounted />, () => ({
    render: (node) => render(<Tabs.Root>{node}</Tabs.Root>),
    refInstanceof: window.HTMLDivElement,
  }));

  it('tracks custom ids on a kept-mounted panel', async () => {
    function Test({ renderPanel }: { renderPanel?: Tabs.Panel.Props['render'] }) {
      return (
        <Tabs.Root value="a">
          <Tabs.List>
            <Tabs.Tab value="a">A</Tabs.Tab>
            <Tabs.Tab value="b">B</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel
            value="b"
            id="panel-prop"
            render={renderPanel}
            keepMounted
            data-testid="panel"
          />
        </Tabs.Root>
      );
    }

    const { setProps } = await render(<Test />);
    const tab = screen.getByRole('tab', { name: 'B' });
    expect(screen.getByTestId('panel')).toHaveAttribute('hidden');
    expect(tab).toHaveAttribute('aria-controls', 'panel-prop');

    await setProps({ renderPanel: <section id="rendered-panel" /> });
    expect(screen.getByTestId('panel')).toHaveAttribute('id', 'rendered-panel');
    expect(tab).toHaveAttribute('aria-controls', 'rendered-panel');

    await setProps({ renderPanel: <section id={undefined} /> });
    expect(screen.getByTestId('panel')).not.toHaveAttribute('id');
    expect(tab).not.toHaveAttribute('aria-controls');

    await setProps({ renderPanel: <section id="" /> });
    expect(screen.getByTestId('panel')).toHaveAttribute('id', '');
    expect(tab).not.toHaveAttribute('aria-controls');

    await setProps({ renderPanel: (props: React.ComponentProps<'div'>) => <div {...props} /> });
    expect(tab).toHaveAttribute('aria-controls', 'panel-prop');
  });

  it('throws a descriptive error when rendered outside <Tabs.Root>', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<Tabs.Panel value="1" keepMounted />)).rejects.toThrow(
        'TabsRootContext is missing. Tabs parts must be placed within <Tabs.Root>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  describe('panels sharing a value', () => {
    it('keeps the surviving registration when a shadowed panel unmounts', async () => {
      function App() {
        const [shadowedMounted, setShadowedMounted] = React.useState(true);

        return (
          <React.Fragment>
            <button type="button" onClick={() => setShadowedMounted(false)}>
              unmount shadowed
            </button>
            <Tabs.Root value="a">
              <Tabs.List>
                <Tabs.Tab value="a">A</Tabs.Tab>
                <Tabs.Tab value="b">B</Tabs.Tab>
              </Tabs.List>
              {shadowedMounted && <Tabs.Panel value="b" keepMounted data-testid="shadowed" />}
              <Tabs.Panel value="b" keepMounted data-testid="owner" />
            </Tabs.Root>
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);

      const tabB = screen.getAllByRole('tab')[1];
      const owner = screen.getByTestId('owner');

      // The last panel to register owns the value.
      expect(tabB).toHaveAttribute('aria-controls', owner.id);

      await user.click(screen.getByRole('button', { name: 'unmount shadowed' }));

      expect(screen.queryByTestId('shadowed')).toBe(null);
      expect(tabB).toHaveAttribute('aria-controls', owner.id);
    });

    it('keeps the owner linked when a shadowed panel changes id and unmounts', async () => {
      function Test({ showShadowed, id }: { showShadowed: boolean; id?: string }) {
        return (
          <Tabs.Root defaultValue="a">
            <Tabs.List>
              <Tabs.Tab value="a">A</Tabs.Tab>
            </Tabs.List>
            {showShadowed && (
              <Tabs.Panel
                value="a"
                render={id ? <div id={id} /> : undefined}
                data-testid="shadowed"
              />
            )}
            <Tabs.Panel value="a" data-testid="owner" />
          </Tabs.Root>
        );
      }

      const { setProps } = await render(<Test showShadowed />);
      const tab = screen.getByRole('tab');
      const owner = screen.getByTestId('owner');
      expect(tab).toHaveAttribute('aria-controls', owner.id);

      await setProps({ id: 'new-shadowed' });
      expect(screen.getByTestId('shadowed')).toHaveAttribute('id', 'new-shadowed');
      expect(tab).toHaveAttribute('aria-controls', owner.id);

      await setProps({ showShadowed: false });
      expect(screen.queryByTestId('shadowed')).toBeNull();
      expect(tab).toHaveAttribute('aria-controls', owner.id);
    });
  });

  it('updates retained panel indices when a preceding panel is removed', async () => {
    function Test({ showFirst }: { showFirst: boolean }) {
      return (
        <Tabs.Root defaultValue="two">
          <Tabs.List>
            {showFirst && <Tabs.Tab value="one" />}
            <Tabs.Tab value="two" />
          </Tabs.List>
          {showFirst && <Tabs.Panel value="one" keepMounted data-testid="first" />}
          <Tabs.Panel value="two" keepMounted data-testid="second" />
        </Tabs.Root>
      );
    }

    const { setProps } = await render(<Test showFirst />);
    const second = screen.getByTestId('second');
    expect(screen.getByTestId('first')).toHaveAttribute('data-index', '0');
    expect(second).toHaveAttribute('data-index', '1');

    await setProps({ showFirst: false });
    expect(second).toHaveAttribute('data-index', '0');
  });

  describe('Suspense integration', () => {
    it.skipIf(reactMajor < 19)(
      'renders a panel that suspends when opened with the boundary outside the root',
      async () => {
        function createSuspensePromise() {
          let resolvePromise: ((value: string) => void) | null = null;
          const promise = new Promise<string>((resolve) => {
            resolvePromise = resolve;
          });

          return {
            promise,
            resolve(value: string) {
              if (!resolvePromise) {
                throw new Error('Suspense promise resolver not initialized.');
              }
              resolvePromise(value);
            },
          };
        }

        const suspender = createSuspensePromise();

        function SuspendingChild() {
          return <div>{React.use(suspender.promise)}</div>;
        }

        const handleValueChange = vi.fn();

        await render(
          <React.Suspense fallback={<div>Loading…</div>}>
            <Tabs.Root defaultValue="a" onValueChange={handleValueChange}>
              <Tabs.List>
                <Tabs.Tab value="a">Tab A</Tabs.Tab>
                <Tabs.Tab value="b">Tab B</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value="a">Panel A</Tabs.Panel>
              <Tabs.Panel value="b">
                <SuspendingChild />
              </Tabs.Panel>
            </Tabs.Root>
          </React.Suspense>,
        );

        const tabB = screen.getByRole('tab', { name: 'Tab B' });

        // `user.click` warns when this interaction suspends via `React.use`,
        // so use the lower-level DOM click inside an awaited act scope.
        await act(async () => {
          tabB.click();
        });

        await screen.findByText('Loading…');

        await act(async () => {
          suspender.resolve('Panel B');
          await Promise.resolve();
        });

        await screen.findByText('Panel B');
        expect(handleValueChange.mock.calls).toHaveLength(1);
        expect(handleValueChange.mock.calls[0][0]).toBe('b');
        expect(handleValueChange.mock.calls[0][1].reason).toBe('none');
      },
    );
  });

  describe.skipIf(isJSDOM)('animations', () => {
    afterEach(() => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
    });

    it('triggers enter animation via data-starting-style when mounting', async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      let transitionFinished = false;
      const notifyTransitionFinished = () => {
        transitionFinished = true;
      };

      const style = `
        .animation-test-panel {
          transition: opacity 1ms;
        }

        .animation-test-panel[data-starting-style],
        .animation-test-panel[data-ending-style] {
          opacity: 0;
        }
      `;

      const { user } = await render(
        <div>
          {/* eslint-disable-next-line react/no-danger */}
          <style dangerouslySetInnerHTML={{ __html: style }} />
          <Tabs.Root defaultValue="one">
            <Tabs.List>
              <Tabs.Tab value="one">One</Tabs.Tab>
              <Tabs.Tab value="two">Two</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="one">Panel one</Tabs.Panel>
            <Tabs.Panel
              className="animation-test-panel"
              data-testid="panel-two"
              onTransitionEnd={notifyTransitionFinished}
              value="two"
            >
              Panel two
            </Tabs.Panel>
          </Tabs.Root>
        </div>,
      );

      expect(screen.queryByTestId('panel-two')).toBeNull();

      await user.click(screen.getByRole('tab', { name: 'Two' }));

      await waitFor(() => {
        expect(transitionFinished).toBe(true);
      });

      expect(screen.getByTestId('panel-two')).not.toBeNull();
    });

    it('releases the tab on exit and reindexes panels without rerendering the tab on unmount', async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      const style = `
        @keyframes test-anim {
          to {
            opacity: 0;
          }
        }

        .animation-test-panel[data-ending-style] {
          animation: test-anim 1s paused;
        }
      `;

      const handleTabRender = vi.fn();
      const { user } = await render(
        <div>
          {/* eslint-disable-next-line react/no-danger */}
          <style dangerouslySetInnerHTML={{ __html: style }} />
          <Tabs.Root defaultValue="one">
            <Tabs.List>
              <Tabs.Tab
                value="one"
                render={(props) => {
                  handleTabRender();
                  return <button type="button" {...props} />;
                }}
              >
                One
              </Tabs.Tab>
              <Tabs.Tab value="two">Two</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel className="animation-test-panel" data-testid="panel-one" value="one">
              Panel one
            </Tabs.Panel>
            <Tabs.Panel data-testid="panel-two" value="two">
              Panel two
            </Tabs.Panel>
          </Tabs.Root>
        </div>,
      );

      const tab = screen.getByRole('tab', { name: 'One' });
      const first = screen.getByTestId('panel-one');
      expect(tab).toHaveAttribute('aria-controls', first.id);
      expect(first).toHaveAttribute('data-index', '0');

      await user.click(screen.getByRole('tab', { name: 'Two' }));

      const second = screen.getByTestId('panel-two');
      // Give the exit handler time to detect the paused animation.
      await act(async () => {
        await waitSingleFrame();
        await waitSingleFrame();
      });

      expect(first).toBeInTheDocument();
      expect(first).toHaveAttribute('data-ending-style');
      expect(first).toHaveAttribute('data-index', '0');
      expect(second).toHaveAttribute('data-index', '1');
      expect(tab).not.toHaveAttribute('aria-controls');

      handleTabRender.mockClear();
      const [animation] = first.getAnimations();
      expect(animation.playState).toBe('paused');
      animation.finish();
      await waitFor(() => expect(second).toHaveAttribute('data-index', '0'));
      expect(screen.queryByTestId('panel-one')).toBeNull();
      expect(handleTabRender).not.toHaveBeenCalled();
    });
  });
});
