import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { expect, vi, describe, it, onTestFinished } from 'vitest';
import { ignoreActWarnings, screen } from '@mui/internal-test-utils';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { Checkbox } from '@base-ui/react/checkbox';
import { isJSDOM } from '#test-utils';
import type { createRenderer } from '#test-utils';
import { FloatingPortal } from '../src/utils/popups/portal/FloatingPortal';

type WrapperProps = React.ComponentProps<'div'>;

// Spreads everything, as most custom elements do.
const PassThrough = React.forwardRef(function PassThrough(
  props: WrapperProps,
  ref: React.ForwardedRef<HTMLDivElement>,
) {
  return <div {...props} ref={ref} />;
});

const OnlyChild = React.forwardRef(function OnlyChild(
  props: WrapperProps,
  ref: React.ForwardedRef<HTMLDivElement>,
) {
  const { children, ...other } = props;
  return (
    <div {...other} ref={ref}>
      {React.Children.only(children)}
    </div>
  );
});

const Slot = React.forwardRef(function Slot(
  props: WrapperProps,
  ref: React.ForwardedRef<HTMLDivElement>,
) {
  const { children, ...other } = props;
  return React.cloneElement(
    React.Children.only(children) as React.ReactElement<React.RefAttributes<HTMLDivElement>>,
    { ...other, ref },
  );
});

const DefaultSlot = React.forwardRef(function DefaultSlot(
  props: WrapperProps,
  ref: React.ForwardedRef<HTMLDivElement>,
) {
  const { children = <div />, ...other } = props;
  return React.cloneElement(
    React.Children.only(children) as React.ReactElement<React.RefAttributes<HTMLDivElement>>,
    { ...other, ref },
  );
});

const FixedMarkup = React.forwardRef(function FixedMarkup(
  props: WrapperProps,
  ref: React.ForwardedRef<HTMLDivElement>,
) {
  const { children, ...other } = props;
  return (
    <div {...other} ref={ref}>
      <span data-testid="own-child" />
    </div>
  );
});

const Layout = React.forwardRef(function Layout(
  props: WrapperProps & { variant: 'main' | 'section' },
  ref: React.ForwardedRef<HTMLDivElement>,
) {
  const { variant, children, ...other } = props;
  return (
    <div {...other} ref={ref}>
      {variant === 'main' ? <main>{children}</main> : <section>{children}</section>}
    </div>
  );
});

// Renders the tag of its `as` prop, as styled components do.
const As = React.forwardRef(function As(
  props: WrapperProps & { as: 'article' | 'section' },
  ref: React.ForwardedRef<HTMLElement>,
) {
  const { as: Tag, ...other } = props;
  return <Tag {...other} ref={ref} />;
});

const ownChild = <span data-testid="own-child" />;

// Every case renders the popup it receives as `children` once, or clones the element that
// receives the portal props, as the `render` prop requires.
const renderProps: Array<{
  name: string;
  render: PortalProps['render'];
  hasOwnChild: boolean;
}> = [
  { name: 'an element', render: <div />, hasOwnChild: false },
  {
    name: 'an element with its own children',
    render: <div>{ownChild}</div>,
    hasOwnChild: true,
  },
  {
    name: 'a function that adds its own children before the popup',
    render: (props) => (
      <div {...props}>
        {ownChild}
        {props.children}
      </div>
    ),
    hasOwnChild: true,
  },
  {
    name: 'a function that wraps the portal element',
    render: (props) => (
      <section>
        <div {...props} />
      </section>
    ),
    hasOwnChild: false,
  },
  {
    name: 'a function that returns a portal',
    render: (props) => ReactDOM.createPortal(<div {...props} />, document.body),
    hasOwnChild: false,
  },
  {
    name: 'a component that spreads its props',
    render: <PassThrough />,
    hasOwnChild: false,
  },
  {
    name: 'a function that returns a component that spreads its props',
    render: (props) => <PassThrough {...props} />,
    hasOwnChild: false,
  },
  {
    name: 'a component that requires a single child',
    render: <OnlyChild>{ownChild}</OnlyChild>,
    hasOwnChild: true,
  },
  {
    name: 'a component that clones its only child',
    render: (
      <Slot>
        <div />
      </Slot>
    ),
    hasOwnChild: false,
  },
  {
    name: 'a component that clones a default child',
    render: <DefaultSlot />,
    hasOwnChild: false,
  },
  {
    name: 'a function that returns a component that clones a default child',
    render: (props) => <DefaultSlot {...props} />,
    hasOwnChild: false,
  },
  {
    name: 'a component that clones its only child, nested in another',
    render: (
      <Slot>
        <Slot>
          <div />
        </Slot>
      </Slot>
    ),
    hasOwnChild: false,
  },
];

/**
 * Behavior of a popup's `Portal` part: where it mounts the popup and how events from the popup
 * reach the portal element and the React ancestors.
 */
export function portalConformanceTests(config: PortalConformanceTestsConfig) {
  const { render, createComponent, exhaustive = false, childrenBubbleToPortal = true } = config;

  const getPopup = () => screen.getByTestId('popup');

  function withContainer(run: (container: HTMLElement) => Promise<void>) {
    return async () => {
      const container = document.body.appendChild(document.createElement('div'));
      try {
        await run(container);
      } finally {
        container.remove();
      }
    };
  }

  describe('Portal conformance', () => {
    describe('prop: container', () => {
      it(
        'renders the popup inside an element',
        withContainer(async (container) => {
          await render(createComponent({ portal: { container } }));
          expect(container).toContainElement(getPopup());
        }),
      );

      it(
        'renders the popup inside the element of a ref',
        withContainer(async (container) => {
          await render(createComponent({ portal: { container: { current: container } } }));
          expect(container).toContainElement(getPopup());
        }),
      );

      it('renders the popup inside a container that is set after the first render', async () => {
        function Test() {
          const [container, setContainer] = React.useState<HTMLElement | null>(null);
          const [showContainer, setShowContainer] = React.useState(false);
          React.useEffect(() => {
            setShowContainer(true);
          }, []);
          return (
            <React.Fragment>
              {showContainer && <div ref={setContainer} data-testid="container" />}
              {createComponent({ portal: { container } })}
            </React.Fragment>
          );
        }

        await render(<Test />);

        expect(screen.getByTestId('container')).toContainElement(getPopup());
      });

      it(
        'moves the popup when the container changes',
        withContainer(async (container) => {
          function Test(props: { container?: HTMLElement }) {
            return createComponent({ portal: { container: props.container } });
          }

          const { setProps } = await render(<Test />);
          expect(container).not.toContainElement(getPopup());

          await setProps({ container });
          expect(container).toContainElement(getPopup());

          await setProps({ container: undefined });
          expect(getPopup()).toBeInTheDocument();
          expect(container).not.toContainElement(getPopup());
        }),
      );

      it.each([
        { name: 'an ancestor', ancestor: true, strict: false },
        { name: 'an ancestor', ancestor: true, strict: true },
        { name: 'a later sibling', ancestor: false, strict: false },
        { name: 'a later sibling', ancestor: false, strict: true },
      ])(
        'mounts only inside the ref of $name attached in the same commit (strict: $strict)',
        async ({ ancestor, strict }) => {
          const parents = new Set<ParentNode | null>();
          function Test() {
            const container = React.useRef<HTMLDivElement>(null);
            const popup = createComponent({
              portal: {
                container,
                ref: (node: HTMLElement | null) => {
                  if (node) {
                    parents.add(node.parentNode);
                  }
                },
              },
            });
            return ancestor ? (
              <div ref={container} data-testid="container">
                {popup}
              </div>
            ) : (
              <React.Fragment>
                {popup}
                <div ref={container} data-testid="container" />
              </React.Fragment>
            );
          }

          await render(<Test />, { strict });

          const container = screen.getByTestId('container');
          expect(container).toContainElement(getPopup());
          // The portal never mounts in the default container, even temporarily.
          expect(parents).toEqual(new Set([container]));
        },
      );
    });

    describe('event propagation', () => {
      it
        .skipIf(!childrenBubbleToPortal)
        .each([{ stopPropagation: false }, { stopPropagation: true }])(
        'dispatches a nested popup click once per ancestor (stopPropagation: $stopPropagation)',
        async ({ stopPropagation }) => {
          const ancestorClick = vi.fn();
          const outerPortalClick = vi.fn();
          const innerPortalClick = vi.fn((event: React.MouseEvent) => {
            if (stopPropagation) {
              event.stopPropagation();
            }
          });
          const { user } = await render(
            <div onClick={ancestorClick}>
              {createComponent({
                portal: { onClick: outerPortalClick },
                children: createComponent({
                  portal: { onClick: innerPortalClick },
                  children: <button>Nested action</button>,
                }),
              })}
            </div>,
          );

          await user.click(screen.getByRole('button', { name: 'Nested action' }));

          expect(innerPortalClick).toHaveBeenCalledTimes(1);
          expect(outerPortalClick).toHaveBeenCalledTimes(stopPropagation ? 0 : 1);
          expect(ancestorClick).toHaveBeenCalledTimes(stopPropagation ? 0 : 1);
        },
      );

      it('dispatches a bubbling event from the popup to React ancestors once', async () => {
        const handleClick = vi.fn();
        const { user } = await render(<div onClick={handleClick}>{createComponent({})}</div>);

        await user.click(getPopup());

        expect(handleClick).toHaveBeenCalledTimes(1);
      });

      it('dispatches a bubbling event from the popup to the portal element once', async () => {
        const handleClick = vi.fn();
        const { user } = await render(createComponent({ portal: { onClick: handleClick } }));

        await user.click(getPopup());

        expect(handleClick).toHaveBeenCalledTimes(1);
      });
    });

    if (exhaustive) {
      // Records whether its node is in the document when it mounts.
      function createMountRecorder() {
        const mounts: boolean[] = [];
        function Child() {
          const node = React.useRef<HTMLDivElement>(null);
          useIsoLayoutEffect(() => {
            mounts.push(node.current?.isConnected ?? false);
          }, []);
          return <div ref={node} data-testid="content" />;
        }
        return { mounts, Child };
      }

      describe('container resolution', () => {
        // Re-renders twice in layout effects, to cascade updates in the commit that mounts it.
        function useCascadingUpdates() {
          const [step, setStep] = React.useState(0);
          useIsoLayoutEffect(() => {
            if (step < 2) {
              setStep(step + 1);
            }
          }, [step]);
          return step;
        }

        it('mounts inside an ancestor ref before the next paint', async () => {
          ignoreActWarnings();
          let show = () => {};

          function Content() {
            const container = React.useRef<HTMLDivElement>(null);
            return (
              <div ref={container} data-testid="container">
                {createComponent({ portal: { container } })}
              </div>
            );
          }

          function Test() {
            const [visible, setVisible] = React.useState(false);
            show = () => setVisible(true);
            return visible ? <Content /> : null;
          }

          // React 18 replays the effects of StrictMode at passive priority, which defers the mount.
          await render(<Test />, { strict: false });

          // Both callbacks run in one frame with a microtask checkpoint between them, so the second
          // one sees the DOM that the browser paints after the commit outside act().
          const mountedBeforePaint = await new Promise<boolean>((resolve) => {
            requestAnimationFrame(() => ReactDOM.flushSync(show));
            requestAnimationFrame(() => {
              resolve(screen.getByTestId('container').contains(screen.queryByTestId('popup')));
            });
          });

          expect(mountedBeforePaint).toBe(true);
        });

        it('mounts the popup once in a connected container when later updates replace its ref', async () => {
          const { mounts, Child } = createMountRecorder();

          function Test() {
            const container = React.useRef<HTMLDivElement>(null);
            const containerId = useCascadingUpdates() < 2 ? 'first' : 'second';
            return (
              <React.Fragment>
                {createComponent({
                  portal: { container, 'data-testid': 'portal' },
                  children: <Child />,
                })}
                <div key={containerId} ref={container} data-testid={containerId} />
              </React.Fragment>
            );
          }

          await render(<Test />, { strict: false });

          expect(screen.getByTestId('portal').parentElement).toBe(screen.getByTestId('second'));
          expect(mounts).toEqual([true]);
        });

        it.each([
          { name: 'moves the popup to', clear: false },
          { name: 'does not mount the popup in the default container for', clear: true },
        ])('$name a container that replaces a ref before it attaches', async ({ clear }) => {
          function Test() {
            const firstContainer = React.useRef<HTMLDivElement>(null);
            const secondContainer = React.useRef<HTMLDivElement>(null);
            const step = useCascadingUpdates();
            const nextContainer = clear ? null : secondContainer.current;
            return (
              <React.Fragment>
                {createComponent({
                  portal: {
                    container: step < 2 ? firstContainer : nextContainer,
                    'data-testid': 'portal',
                  },
                })}
                <div ref={firstContainer} data-testid="first" />
                <div ref={secondContainer} data-testid="second" />
              </React.Fragment>
            );
          }

          await render(<Test />, { strict: false });

          expect(screen.getByTestId('first')).toBeEmptyDOMElement();
          expect(screen.queryByTestId('portal')?.parentElement ?? null).toBe(
            clear ? null : screen.getByTestId('second'),
          );
        });

        it('renders the popup in the default container when a ref stays empty', async () => {
          await render(
            createComponent({ portal: { container: { current: null }, 'data-testid': 'portal' } }),
          );

          expect(screen.getByTestId('portal').parentElement).toBe(document.body);
          expect(screen.getByTestId('portal')).toContainElement(getPopup());
        });

        it.each([
          { name: 'without a container', container: undefined },
          { name: 'with an empty ref', container: { current: null } },
        ])('mounts a popup $name inside the portal it is rendered in', async ({ container }) => {
          await render(
            <FloatingPortal data-testid="outer-portal">
              {createComponent({ portal: { container, 'data-testid': 'inner-portal' } })}
            </FloatingPortal>,
          );

          expect(screen.getByTestId('inner-portal').parentElement).toBe(
            screen.getByTestId('outer-portal'),
          );
        });

        it('mounts deeply nested popups inside the refs of their ancestors', async () => {
          function Nested(props: { remaining: number }) {
            const container = React.useRef<HTMLDivElement>(null);
            return (
              <div ref={container} data-testid="nested-container">
                {createComponent({
                  portal: { container, 'data-testid': 'nested-portal' },
                  children:
                    props.remaining > 1 ? (
                      <Nested remaining={props.remaining - 1} />
                    ) : (
                      <div data-testid="leaf" />
                    ),
                })}
              </div>
            );
          }

          // Each level waits for the ref of its container, so the checks cascade through all of
          // them. Nesting this many modal popups takes a few seconds.
          await render(<Nested remaining={18} />, { strict: false });

          expect(screen.getByTestId('leaf')).toBeInTheDocument();
          expect(screen.getAllByTestId('nested-portal').map((node) => node.parentElement)).toEqual(
            screen.getAllByTestId('nested-container'),
          );
        }, 20_000);

        it('mounts sibling popups in their ancestor refs without a commit for each', async () => {
          let commitCount = 0;

          function Item() {
            const container = React.useRef<HTMLDivElement>(null);
            return (
              <div ref={container} data-testid="container">
                {createComponent({ portal: { container } })}
              </div>
            );
          }

          function Test(props: { count: number }) {
            return (
              <React.Profiler
                id="portals"
                onRender={() => {
                  commitCount += 1;
                }}
              >
                {Array.from({ length: props.count }, (_, index) => (
                  <Item key={index} />
                ))}
              </React.Profiler>
            );
          }

          const { unmount } = await render(<Test count={1} />, { strict: false });
          expect(screen.getByTestId('container')).toContainElement(getPopup());
          const singleCommitCount = commitCount;
          unmount();
          commitCount = 0;

          await render(<Test count={20} />, { strict: false });

          const containers = screen.getAllByTestId('container');
          expect(containers).toHaveLength(20);
          containers.forEach((container) => {
            expect(container.querySelector('[data-testid="popup"]')).not.toBe(null);
          });
          expect(commitCount).toBe(singleCommitCount);
        });

        it.skipIf(isJSDOM)(
          'keeps the popup connected when an exit animation removes its container in the same checkpoint',
          async () => {
            ignoreActWarnings();
            globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
            const content = React.createRef<HTMLDivElement>();
            let showPopup = () => {};

            function Test() {
              const container = React.useRef<HTMLSpanElement>(null);
              const [visible, setVisible] = React.useState(false);
              showPopup = () => setVisible(true);
              return (
                <React.Fragment>
                  <style>{`
                    @keyframes indicator-exit { from { opacity: 1; } to { opacity: 0; } }
                    .indicator[data-ending-style] { animation: indicator-exit 100ms paused; }
                  `}</style>
                  {visible &&
                    createComponent({ portal: { container }, children: <div ref={content} /> })}
                  <Checkbox.Root defaultChecked>
                    <Checkbox.Indicator className="indicator" data-testid="indicator">
                      {visible && <span ref={container} />}
                    </Checkbox.Indicator>
                  </Checkbox.Root>
                </React.Fragment>
              );
            }

            const { user } = await render(<Test />, { strict: false });
            await user.click(screen.getByRole('checkbox'));
            // Wait until the indicator has registered its own completion handler.
            await new Promise((resolve) => {
              requestAnimationFrame(() => requestAnimationFrame(resolve));
            });

            const indicator = screen.getByTestId('indicator');
            expect(indicator).toHaveAttribute('data-ending-style');
            const [animation] = indicator.getAnimations();

            // Mirrors the completion chain of the indicator, so this runs right after it queues
            // its unmount.
            const popupShown = Promise.all([animation.finished.then(() => {})]).then(() => {
              ReactDOM.flushSync(showPopup);
            });
            animation.finish();
            await popupShown;
            await new Promise((resolve) => {
              requestAnimationFrame(resolve);
            });

            expect(screen.queryByTestId('indicator')).toBe(null);
            expect(content.current?.isConnected).toBe(true);
          },
        );

        describe.skipIf(
          isJSDOM || !React.ViewTransition || typeof document.startViewTransition !== 'function',
        )('during a view transition', () => {
          // Resolves with the transition that the next `startViewTransition` call starts.
          function interceptViewTransition() {
            const startViewTransition = document.startViewTransition.bind(document);
            const spy = vi.spyOn(document, 'startViewTransition');
            // The reset after each test would leave a stub that starts no transition.
            onTestFinished(() => spy.mockRestore());
            return new Promise<ViewTransition>((resolve) => {
              spy.mockImplementation((...args) => {
                const transition = startViewTransition(...args);
                resolve(transition);
                return transition;
              });
            });
          }

          async function settle(transition: ViewTransition) {
            const readiness = await transition.ready.then(
              () => 'ready',
              (error: Error) => error.name,
            );
            await transition.finished;
            return readiness;
          }

          it.each([
            { name: 'mounts once inside an ancestor ref', ancestor: true, action: 'none' },
            { name: 'mounts once inside a later sibling ref', ancestor: false, action: 'none' },
            {
              name: 'mounts once inside a ref replaced by cascading layout updates',
              ancestor: false,
              action: 'replace',
            },
            {
              name: 'skips mounting when the container is cleared',
              ancestor: false,
              action: 'clear',
            },
          ])('$name without canceling the transition', async ({ ancestor, action }) => {
            ignoreActWarnings();
            const started = interceptViewTransition();
            const { mounts, Child } = createMountRecorder();

            function PortalContent() {
              const container = React.useRef<HTMLDivElement>(null);
              const cascadedStep = useCascadingUpdates();
              const step = action === 'none' ? 0 : cascadedStep;
              const containerId = action === 'replace' && step === 2 ? 'second' : 'first';
              const popup = createComponent({
                portal: {
                  container: action === 'clear' && step === 2 ? null : container,
                  'data-testid': 'portal',
                },
                children: <Child />,
              });
              return ancestor ? (
                <div ref={container} data-testid={containerId}>
                  {popup}
                </div>
              ) : (
                <React.Fragment>
                  {popup}
                  <div key={containerId} ref={container} data-testid={containerId} />
                </React.Fragment>
              );
            }

            function Test() {
              const [show, setShow] = React.useState(false);
              return (
                <React.Fragment>
                  <button onClick={() => React.startTransition(() => setShow(true))}>Show</button>
                  <React.ViewTransition>
                    <div>{show ? <PortalContent /> : 'Before'}</div>
                  </React.ViewTransition>
                </React.Fragment>
              );
            }

            await render(<Test />, { strict: false });
            expect(screen.queryByTestId('content')).toBe(null);

            // act() flushes pending React effects and can cancel the native transition itself.
            screen.getByRole('button', { name: 'Show' }).click();
            const readiness = await settle(await started);

            const cleared = action === 'clear';
            expect(screen.queryByTestId('portal')?.parentElement ?? null).toBe(
              cleared ? null : screen.getByTestId(action === 'replace' ? 'second' : 'first'),
            );
            expect(mounts).toEqual(cleared ? [] : [true]);
            expect(readiness).toBe('ready');
          });

          it.skipIf(!React.Activity)(
            'does not cancel a transition that reveals a hidden pending popup',
            async () => {
              ignoreActWarnings();
              const started = interceptViewTransition();

              function Test() {
                const container = React.useRef<HTMLDivElement>(null);
                const [show, setShow] = React.useState(false);
                const [visible, setVisible] = React.useState(true);

                useIsoLayoutEffect(() => {
                  // Hide the popup before its container check commits.
                  if (show) {
                    setVisible(false);
                  }
                }, [show]);

                return (
                  <React.Fragment>
                    <button onClick={() => setShow(true)}>Show</button>
                    <button onClick={() => React.startTransition(() => setVisible(true))}>
                      Reveal
                    </button>
                    <React.ViewTransition>
                      <div>
                        <React.Activity mode={visible ? 'visible' : 'hidden'}>
                          {show && (
                            <div ref={container} data-testid="container">
                              {createComponent({ portal: { container } })}
                            </div>
                          )}
                        </React.Activity>
                      </div>
                    </React.ViewTransition>
                  </React.Fragment>
                );
              }

              await render(<Test />, { strict: false });

              // act() flushes pending React effects and can cancel the native transition itself.
              screen.getByRole('button', { name: 'Show' }).click();
              await new Promise((resolve) => {
                requestAnimationFrame(resolve);
              });
              expect(screen.queryByTestId('popup')).toBe(null);

              screen.getByRole('button', { name: 'Reveal' }).click();
              const readiness = await settle(await started);

              expect(screen.getByTestId('container')).toContainElement(getPopup());
              expect(readiness).toBe('ready');
            },
          );
        });
      });

      describe('prop: render', () => {
        describe.each(renderProps)('$name', ({ render: renderProp, hasOwnChild }) => {
          it('renders the popup after the own children of the portal element', async () => {
            await render(
              createComponent({ portal: { 'data-testid': 'portal', render: renderProp } }),
            );

            const portal = screen.getByTestId('portal');
            expect(portal).toHaveAttribute('data-base-ui-portal');
            expect(portal).toContainElement(getPopup());
            expect(portal.firstElementChild === screen.queryByTestId('own-child')).toBe(
              hasOwnChild,
            );
          });

          it('dispatches a bubbling event from the popup to React ancestors once', async () => {
            const handleClick = vi.fn();
            const { user } = await render(
              <div onClick={handleClick}>
                {createComponent({ portal: { render: renderProp } })}
              </div>,
            );

            await user.click(getPopup());

            expect(handleClick).toHaveBeenCalledTimes(1);
          });

          it('dispatches a bubbling event from the popup to the portal element once', async () => {
            const handleClick = vi.fn();
            const { user } = await render(
              createComponent({ portal: { render: renderProp, onClick: handleClick } }),
            );

            await user.click(getPopup());

            expect(handleClick).toHaveBeenCalledTimes(1);
          });

          it('dispatches a nested popup click once per ancestor', async () => {
            const ancestorClick = vi.fn();
            const outerPortalClick = vi.fn();
            const innerPortalClick = vi.fn();
            const { user } = await render(
              <div onClick={ancestorClick}>
                {createComponent({
                  portal: { render: renderProp, onClick: outerPortalClick },
                  children: createComponent({
                    portal: { render: renderProp, onClick: innerPortalClick },
                    children: <button>Nested action</button>,
                  }),
                })}
              </div>,
            );

            // A render that portals to `document.body` moves a nested popup out of a modal popup,
            // which hides it from the accessibility tree.
            await user.click(screen.getByText('Nested action'));

            expect(innerPortalClick).toHaveBeenCalledTimes(1);
            expect(outerPortalClick).toHaveBeenCalledTimes(1);
            expect(ancestorClick).toHaveBeenCalledTimes(1);
          });

          it('mounts the popup content in the document when the portal element is replaced', async () => {
            const { mounts, Child } = createMountRecorder();

            function Test(props: { render: PortalProps['render'] }) {
              return createComponent({
                portal: { 'data-testid': 'portal', render: props.render },
                children: <Child />,
              });
            }

            const { setProps } = await render(<Test render={<article />} />, { strict: false });
            const article = screen.getByTestId('portal');
            expect(mounts).toEqual([true]);

            await setProps({ render: renderProp });

            expect(article).not.toBeInTheDocument();
            expect(screen.getByTestId('portal')).toContainElement(getPopup());
            expect(mounts).toEqual([true, true]);
          });
        });

        it('does not render the popup when a render component drops its children', async () => {
          await render(
            createComponent({ portal: { 'data-testid': 'portal', render: <FixedMarkup /> } }),
          );

          const portal = screen.getByTestId('portal');
          expect(portal).toHaveAttribute('data-base-ui-portal');
          expect(portal.firstElementChild).toBe(screen.getByTestId('own-child'));
          expect(screen.queryByTestId('popup')).toBe(null);
        });

        it('keeps the popup mounted when the render element gains its own children', async () => {
          const { mounts, Child } = createMountRecorder();

          function Test(props: { render: PortalProps['render'] }) {
            return createComponent({
              portal: { 'data-testid': 'portal', render: props.render },
              children: <Child />,
            });
          }

          const { setProps } = await render(<Test render={<PassThrough />} />, { strict: false });
          expect(mounts).toEqual([true]);

          await setProps({ render: <PassThrough>{ownChild}</PassThrough> });

          const portal = screen.getByTestId('portal');
          expect(portal.firstElementChild).toBe(screen.getByTestId('own-child'));
          expect(portal).toContainElement(getPopup());
          expect(mounts).toEqual([true]);
        });

        it('remounts the popup once when a render component moves its children', async () => {
          const { mounts, Child } = createMountRecorder();

          function Test(props: { variant: 'main' | 'section' }) {
            return createComponent({
              portal: { render: <Layout variant={props.variant} /> },
              children: <Child />,
            });
          }

          const { setProps } = await render(<Test variant="main" />, { strict: false });
          expect(getPopup().closest('main, section')?.tagName).toBe('MAIN');
          expect(mounts).toEqual([true]);

          await setProps({ variant: 'section' });

          expect(getPopup().closest('main, section')?.tagName).toBe('SECTION');
          expect(mounts).toEqual([true, true]);
        });

        it('merges the portal props into the child of a slot and keeps its ref', async () => {
          const childRef = React.createRef<HTMLDivElement>();
          const childClick = vi.fn();
          const portalClick = vi.fn();
          const { user } = await render(
            createComponent({
              portal: {
                'data-testid': 'portal',
                className: 'portal',
                onClick: portalClick,
                render: (
                  <Slot>
                    <div ref={childRef} className="child" onClick={childClick} />
                  </Slot>
                ),
              },
            }),
          );

          const portal = screen.getByTestId('portal');
          expect(childRef.current).toBe(portal);
          expect(portal).toHaveClass('child', 'portal');

          await user.click(getPopup());

          expect(childClick).toHaveBeenCalledTimes(1);
          expect(portalClick).toHaveBeenCalledTimes(1);
        });

        it('hosts several own children of a slot and the popup in a fallback element', async () => {
          await render(
            createComponent({
              portal: {
                'data-testid': 'portal',
                render: (
                  <Slot>
                    {ownChild}
                    <article data-testid="article" />
                  </Slot>
                ),
              },
            }),
          );

          const portal = screen.getByTestId('portal');
          expect(portal.tagName).toBe('DIV');
          expect(portal.children[0]).toBe(screen.getByTestId('own-child'));
          expect(portal.children[1]).toBe(screen.getByTestId('article'));
          expect(portal).toContainElement(getPopup());
        });

        it('mounts a popup directly inside the portal element of a render component it is rendered in', async () => {
          const parents = new Set<ParentNode | null>();

          await render(
            <FloatingPortal data-testid="outer-portal" render={<PassThrough />}>
              {createComponent({
                portal: {
                  ref: (node: HTMLElement | null) => {
                    if (node) {
                      parents.add(node.parentNode);
                    }
                  },
                },
              })}
            </FloatingPortal>,
          );

          // The popup never mounts in the default container, even temporarily.
          expect(parents).toEqual(new Set([screen.getByTestId('outer-portal')]));
        });

        it.each<{ name: string; before: PortalProps['render']; after: PortalProps['render'] }>([
          { name: 'an element', before: <article />, after: <section /> },
          {
            name: 'a function',
            before: (props) => <article {...props} />,
            after: (props) => <section {...props} />,
          },
          { name: 'a component prop', before: <As as="article" />, after: <As as="section" /> },
        ])(
          'mounts a nested popup only inside the live portal element when $name replaces it',
          async ({ before, after }) => {
            const attachments: Array<[ParentNode | null, boolean]> = [];

            function Test(props: { render: PortalProps['render'] }) {
              return (
                <FloatingPortal data-testid="outer-portal" render={props.render}>
                  {createComponent({
                    portal: {
                      ref: (node: HTMLElement | null) => {
                        if (node) {
                          attachments.push([node.parentNode, node.isConnected]);
                        }
                      },
                    },
                  })}
                </FloatingPortal>
              );
            }

            const { setProps } = await render(<Test render={before} />, { strict: false });
            const article = screen.getByTestId('outer-portal');

            await setProps({ render: after });

            const section = screen.getByTestId('outer-portal');
            expect(section.tagName).toBe('SECTION');
            expect(attachments).toEqual([
              [article, true],
              [section, true],
            ]);
          },
        );
      });
    }
  });
}

interface PortalProps {
  container?: HTMLElement | ShadowRoot | null | React.RefObject<HTMLElement | ShadowRoot | null>;
  render?: React.ReactElement | ((props: React.HTMLAttributes<any>) => React.ReactElement);
  ref?: React.Ref<HTMLDivElement>;
  onClick?: React.MouseEventHandler;
  className?: string;
  'data-testid'?: string;
}

export interface PortalConformanceTestsConfig {
  /**
   * Render function returned from `createRenderer`.
   */
  render: ReturnType<typeof createRenderer>['render'];
  /**
   * Returns an open popup. It must spread `portal` on the `Portal` part, and render the popup
   * element with `data-testid="popup"` containing `children`.
   */
  createComponent: (props: {
    portal?: PortalProps;
    children?: React.ReactNode;
  }) => React.JSX.Element;
  /**
   * Whether events from `children` reach the Portal part's handlers through the React tree.
   * A navigation menu renders its content through the item that owns it instead.
   * @default true
   */
  childrenBubbleToPortal?: boolean;
  /**
   * Whether to run the `render` prop matrix. Enable it on one popup per portal implementation.
   * @default false
   */
  exhaustive?: boolean;
}
