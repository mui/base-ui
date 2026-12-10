import { describe, expect, test, vi } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import {
  fireEvent,
  flushMicrotasks,
  ignoreActWarnings,
  render,
  screen,
} from '@mui/internal-test-utils';
import { createRenderer, isJSDOM } from '#test-utils';
import { Checkbox } from '@base-ui/react/checkbox';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { FloatingFocusManager } from '../focus/FloatingFocusManager';
import { FloatingPortal } from './FloatingPortal';
import { useFloating } from '../../../../test/floating-ui-tests/useFloating';
import { FloatingPortalLite } from './FloatingPortalLite';
import type { UseFloatingPortalNodeProps } from './FloatingPortal';

interface AppProps {
  container?: UseFloatingPortalNodeProps['container'];
}

function App(props: AppProps) {
  const [open, setOpen] = React.useState(false);
  const { refs } = useFloating({
    open,
    onOpenChange: setOpen,
  });

  return (
    <React.Fragment>
      <button data-testid="reference" ref={refs.setReference} onClick={() => setOpen(!open)} />
      <FloatingPortal {...props}>
        {open && <div ref={refs.setFloating} data-testid="floating" />}
      </FloatingPortal>
    </React.Fragment>
  );
}

describe.skipIf(!isJSDOM)('FloatingPortal', () => {
  test('allows custom containers', async () => {
    const customRoot = document.createElement('div');
    customRoot.id = 'custom-root';
    document.body.appendChild(customRoot);
    render(<App container={customRoot} />);
    fireEvent.click(screen.getByTestId('reference'));

    await flushMicrotasks();

    const parent = screen.getByTestId('floating').parentElement;
    expect(parent?.hasAttribute('data-base-ui-portal')).toBe(true);
    expect(parent?.parentElement).toBe(customRoot);
    customRoot.remove();
  });

  test('allows refs as containers', async () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const ref = { current: el };
    render(<App container={ref} />);
    fireEvent.click(screen.getByTestId('reference'));
    await flushMicrotasks();
    const parent = screen.getByTestId('floating').parentElement;
    expect(parent?.hasAttribute('data-base-ui-portal')).toBe(true);
    expect(parent?.parentElement).toBe(el);
    document.body.removeChild(el);
  });

  test('allows containers to be initially null', async () => {
    function RootApp() {
      const [container, setContainer] = React.useState<HTMLElement | null>(null);
      const [renderContainer, setRenderContainer] = React.useState(false);

      React.useEffect(() => {
        setRenderContainer(true);
      }, []);

      return (
        <React.Fragment>
          {renderContainer && <div ref={setContainer} data-testid="root" />}
          <App container={container} />
        </React.Fragment>
      );
    }

    render(<RootApp />);

    fireEvent.click(screen.getByTestId('reference'));
    await flushMicrotasks();

    const subRoot = screen.getByTestId('floating').parentElement;
    const root = screen.getByTestId('root');
    expect(root).toBe(subRoot?.parentElement);
  });

  test('reattaches the portal when the container changes', async () => {
    const customRoot = document.createElement('div');
    document.body.appendChild(customRoot);

    try {
      function RootSwitcher() {
        const [container, setContainer] =
          React.useState<UseFloatingPortalNodeProps['container']>(undefined);

        return (
          <React.Fragment>
            <App container={container} />
            <button onClick={() => setContainer(undefined)} data-testid="use-undefined" />
            <button onClick={() => setContainer(customRoot)} data-testid="use-element" />
          </React.Fragment>
        );
      }

      render(<RootSwitcher />);

      fireEvent.click(screen.getByTestId('reference'));

      expect((await screen.findByTestId('floating')).parentElement?.parentElement).toBe(
        document.body,
      );

      fireEvent.click(screen.getByTestId('use-element'));

      expect((await screen.findByTestId('floating')).parentElement?.parentElement).toBe(customRoot);

      fireEvent.click(screen.getByTestId('use-undefined'));

      const floatingInBodyAgain = await screen.findByTestId('floating');
      expect(floatingInBodyAgain.parentElement?.parentElement).toBe(document.body);
      expect(customRoot.contains(floatingInBodyAgain)).toBe(false);
    } finally {
      customRoot.remove();
    }
  });

  test('forwards HTML props to the portal element', async () => {
    render(
      <FloatingPortal data-testid="portal-element" className="closed">
        <div />
      </FloatingPortal>,
    );

    await flushMicrotasks();

    const portal = document.querySelector('[data-testid="portal-element"]') as HTMLElement | null;
    expect(portal).not.toBeNull();
    expect(portal).toHaveClass('closed');
    expect(portal).toHaveAttribute('data-base-ui-portal');
  });

  test('uses the rendered portal ID for the aria-owns relationship', async () => {
    function Test() {
      const { context, refs } = useFloating({ open: true });

      return (
        <FloatingPortal id="custom-portal">
          <FloatingFocusManager store={context.rootStore} modal={false}>
            <div ref={refs.setFloating} />
          </FloatingFocusManager>
        </FloatingPortal>
      );
    }

    render(<Test />);
    await flushMicrotasks();

    expect(document.querySelector('[aria-owns]')).toHaveAttribute('aria-owns', 'custom-portal');
  });

  test('FloatingPortalLite forwards HTML props to the portal element', async () => {
    render(
      <FloatingPortalLite data-testid="lite-portal">
        <div />
      </FloatingPortalLite>,
    );

    await flushMicrotasks();

    const portal = document.querySelector('[data-testid="lite-portal"]');
    expect(portal).not.toBeNull();
  });
});

describe.each([
  { name: 'FloatingPortal', Portal: FloatingPortal },
  { name: 'FloatingPortalLite', Portal: FloatingPortalLite },
])('$name container resolution', ({ Portal }) => {
  const { render: renderPortal } = createRenderer();

  test.each([
    { ancestor: true, strict: false },
    { ancestor: true, strict: true },
    { ancestor: false, strict: false },
    { ancestor: false, strict: true },
  ])(
    'mounts directly inside a ref attached later in the commit (ancestor=$ancestor, strict=$strict)',
    async ({ ancestor, strict }) => {
      const parents = new Set<ParentNode | null>();
      function Test() {
        const container = React.useRef<HTMLDivElement>(null);
        const content = (
          <Portal
            container={container}
            ref={(node) => {
              if (node) {
                parents.add(node.parentNode);
              }
            }}
          >
            <div data-testid="content" />
          </Portal>
        );
        return ancestor ? (
          <div ref={container} data-testid="container">
            {content}
          </div>
        ) : (
          <React.Fragment>
            {content}
            <div ref={container} data-testid="container" />
          </React.Fragment>
        );
      }

      await renderPortal(<Test />, { strict });

      const container = screen.getByTestId('container');
      expect(container).toContainElement(screen.getByTestId('content'));
      // The portal must never mount in the fallback container, even temporarily.
      expect(parents).toEqual(new Set([container]));
    },
  );

  test('mounts inside an ancestor ref before the next paint', async () => {
    ignoreActWarnings();
    let show = () => {};

    function Content() {
      const container = React.useRef<HTMLDivElement>(null);
      return (
        <div ref={container} data-testid="container">
          <Portal container={container}>
            <div data-testid="content" />
          </Portal>
        </div>
      );
    }

    function Test() {
      const [visible, setVisible] = React.useState(false);
      show = () => setVisible(true);
      return visible ? <Content /> : null;
    }

    // StrictMode is off: React 18 replays the effects at passive priority, which defers the mount.
    await renderPortal(<Test />, { strict: false });
    expect(screen.queryByTestId('container')).toBe(null);

    // Both callbacks run in one frame with a microtask checkpoint between them, so the second
    // one sees the DOM that the browser paints after the commit outside act().
    const mountedBeforePaint = await new Promise<boolean>((resolve) => {
      requestAnimationFrame(() => ReactDOM.flushSync(show));
      requestAnimationFrame(() => {
        resolve(screen.getByTestId('container').contains(screen.queryByTestId('content')));
      });
    });

    expect(mountedBeforePaint).toBe(true);
  });

  test
    .skipIf(isJSDOM || !React.ViewTransition || typeof document.startViewTransition !== 'function')
    .each([
      { name: 'mounts once inside an ancestor ref', ancestor: true, action: 'none' },
      { name: 'mounts once inside a later sibling ref', ancestor: false, action: 'none' },
      {
        name: 'mounts once inside a ref replaced by cascading layout updates',
        ancestor: false,
        action: 'replace',
      },
      { name: 'skips mounting when the container is cleared', ancestor: false, action: 'clear' },
    ])('$name without canceling a view transition', async ({ ancestor, action }) => {
    ignoreActWarnings();
    const mounts: boolean[] = [];
    const startViewTransition = document.startViewTransition.bind(document);
    const startViewTransitionSpy = vi.spyOn(document, 'startViewTransition');
    const started = new Promise<ReturnType<typeof startViewTransition>>((resolve) => {
      startViewTransitionSpy.mockImplementation((...args) => {
        const transition = startViewTransition(...args);
        resolve(transition);
        return transition;
      });
    });

    function Child() {
      const node = React.useRef<HTMLDivElement>(null);
      useIsoLayoutEffect(() => {
        mounts.push(node.current?.isConnected ?? false);
      }, []);
      return (
        <div ref={node} data-testid="content">
          Content
        </div>
      );
    }

    function PortalContent() {
      const container = React.useRef<HTMLDivElement>(null);
      const [step, setStep] = React.useState(0);

      useIsoLayoutEffect(() => {
        if (action !== 'none' && step < 2) {
          setStep(step + 1);
        }
      }, [step]);

      const containerId = action === 'replace' && step === 2 ? 'second' : 'first';
      const content = (
        <Portal container={action === 'clear' && step === 2 ? null : container}>
          <Child />
        </Portal>
      );
      return ancestor ? (
        <div ref={container} data-testid={containerId}>
          {content}
        </div>
      ) : (
        <React.Fragment>
          {content}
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

    try {
      await renderPortal(<Test />, { strict: false });
      expect(screen.queryByTestId('content')).toBe(null);

      // act() flushes pending React effects and can cancel the native transition itself.
      screen.getByRole('button', { name: 'Show' }).click();
      const transition = await started;
      const readiness = await transition.ready.then(
        () => 'ready',
        (error: Error) => error.name,
      );
      await transition.finished;

      const canceled = action === 'clear';
      const container = screen.getByTestId(action === 'replace' ? 'second' : 'first');
      expect(screen.queryByTestId('content')?.parentElement?.parentElement ?? null).toBe(
        canceled ? null : container,
      );
      expect(mounts).toEqual(canceled ? [] : [true]);
      expect(readiness).toBe('ready');
    } finally {
      startViewTransitionSpy.mockRestore();
    }
  });

  test.skipIf(
    isJSDOM ||
      !React.ViewTransition ||
      !React.Activity ||
      typeof document.startViewTransition !== 'function',
  )('does not cancel a view transition that reveals a hidden pending portal', async () => {
    ignoreActWarnings();
    const startViewTransition = document.startViewTransition.bind(document);
    const startViewTransitionSpy = vi.spyOn(document, 'startViewTransition');
    const started = new Promise<ReturnType<typeof startViewTransition>>((resolve) => {
      startViewTransitionSpy.mockImplementation((...args) => {
        const transition = startViewTransition(...args);
        resolve(transition);
        return transition;
      });
    });

    function Test() {
      const container = React.useRef<HTMLDivElement>(null);
      const [show, setShow] = React.useState(false);
      const [visible, setVisible] = React.useState(true);

      useIsoLayoutEffect(() => {
        // Hide the portal before its container check commits.
        if (show) {
          setVisible(false);
        }
      }, [show]);

      return (
        <React.Fragment>
          <button onClick={() => setShow(true)}>Show</button>
          <button onClick={() => React.startTransition(() => setVisible(true))}>Reveal</button>
          <React.ViewTransition>
            <div>
              <React.Activity mode={visible ? 'visible' : 'hidden'}>
                {show && (
                  <div ref={container} data-testid="container">
                    <Portal container={container}>
                      <div data-testid="content" />
                    </Portal>
                  </div>
                )}
              </React.Activity>
            </div>
          </React.ViewTransition>
        </React.Fragment>
      );
    }

    try {
      await renderPortal(<Test />, { strict: false });

      // act() flushes pending React effects and can cancel the native transition itself.
      screen.getByRole('button', { name: 'Show' }).click();
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
      expect(screen.queryByTestId('content')).toBe(null);

      screen.getByRole('button', { name: 'Reveal' }).click();
      const transition = await started;
      const readiness = await transition.ready.then(
        () => 'ready',
        (error: Error) => error.name,
      );
      await transition.finished;

      expect(screen.getByTestId('container')).toContainElement(screen.getByTestId('content'));
      expect(readiness).toBe('ready');
    } finally {
      startViewTransitionSpy.mockRestore();
    }
  });

  test.skipIf(isJSDOM)(
    'keeps content connected when an indicator exit removes the container in the same checkpoint',
    async () => {
      ignoreActWarnings();
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
      const content = React.createRef<HTMLDivElement>();
      let showPortal = () => {};

      function Test() {
        const container = React.useRef<HTMLSpanElement>(null);
        const [visible, setVisible] = React.useState(false);
        showPortal = () => setVisible(true);
        return (
          <React.Fragment>
            <style>{`
              @keyframes indicator-exit { from { opacity: 1; } to { opacity: 0; } }
              .indicator[data-ending-style] { animation: indicator-exit 100ms paused; }
            `}</style>
            {visible && (
              <Portal container={container}>
                <div ref={content} />
              </Portal>
            )}
            <Checkbox.Root defaultChecked>
              <Checkbox.Indicator className="indicator" data-testid="indicator">
                {visible && <span ref={container} />}
              </Checkbox.Indicator>
            </Checkbox.Root>
          </React.Fragment>
        );
      }

      const { user } = await renderPortal(<Test />, { strict: false });
      await user.click(screen.getByRole('checkbox'));
      // Wait until the indicator has registered its own completion handler.
      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });

      const indicator = screen.getByTestId('indicator');
      expect(indicator).toHaveAttribute('data-ending-style');
      const [animation] = indicator.getAnimations();

      // Mirror the indicator's completion chain, so this runs right after it queues its unmount.
      const portalShown = Promise.all([animation.finished.then(() => {})]).then(() => {
        ReactDOM.flushSync(showPortal);
      });
      animation.finish();
      await portalShown;
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });

      expect(screen.queryByTestId('indicator')).toBe(null);
      expect(content.current?.isConnected).toBe(true);
    },
  );

  test('mounts children once in a connected container when a later update replaces its ref', async () => {
    const mounts: boolean[] = [];

    function Child() {
      const node = React.useRef<HTMLDivElement>(null);
      useIsoLayoutEffect(() => {
        mounts.push(node.current?.isConnected ?? false);
      }, []);
      return <div ref={node} data-testid="content" />;
    }

    function Test() {
      const container = React.useRef<HTMLDivElement>(null);
      const [step, setStep] = React.useState(0);

      useIsoLayoutEffect(() => {
        if (step < 2) {
          setStep(step + 1);
        }
      }, [step]);

      const containerId = step < 2 ? 'first' : 'second';
      return (
        <React.Fragment>
          <Portal container={container} data-testid="portal">
            <Child />
          </Portal>
          <div key={containerId} ref={container} data-testid={containerId} />
        </React.Fragment>
      );
    }

    await renderPortal(<Test />, { strict: false });

    expect(screen.getByTestId('portal').parentElement).toBe(screen.getByTestId('second'));
    expect(mounts).toEqual([true]);
  });

  test('mounts deeply nested portals inside their ancestor refs', async () => {
    function Nested({ remaining }: { remaining: number }) {
      const container = React.useRef<HTMLDivElement>(null);
      return (
        <div ref={container} data-testid="nested-container">
          <Portal container={container} data-testid="nested-portal">
            {remaining > 1 ? <Nested remaining={remaining - 1} /> : <div data-testid="leaf" />}
          </Portal>
        </div>
      );
    }

    await renderPortal(<Nested remaining={18} />, { strict: false });

    expect(screen.getByTestId('leaf')).toBeInTheDocument();
    expect(screen.getAllByTestId('nested-portal').map((node) => node.parentElement)).toEqual(
      screen.getAllByTestId('nested-container'),
    );
  });

  test('batches sibling portals without adding commits for each container ref', async () => {
    let commitCount = 0;

    function Item() {
      const container = React.useRef<HTMLDivElement>(null);
      return (
        <div ref={container} data-testid="container">
          <Portal container={container}>
            <div data-testid="content" />
          </Portal>
        </div>
      );
    }

    function Test({ count }: { count: number }) {
      return (
        <React.Profiler
          id="portals"
          onRender={() => {
            commitCount += 1;
          }}
        >
          {Array.from({ length: count }, (_, index) => (
            <Item key={index} />
          ))}
        </React.Profiler>
      );
    }

    const { unmount } = await renderPortal(<Test count={1} />, { strict: false });
    expect(screen.getByTestId('container')).toContainElement(screen.getByTestId('content'));
    const singlePortalCommitCount = commitCount;
    expect(singlePortalCommitCount).toBeGreaterThan(0);
    unmount();
    commitCount = 0;

    await renderPortal(<Test count={20} />, { strict: false });

    expect(screen.getAllByTestId('content')).toHaveLength(20);
    expect(
      screen.getAllByTestId('content').map((node) => node.parentElement?.parentElement),
    ).toEqual(screen.getAllByTestId('container'));
    expect(commitCount).toBe(singlePortalCommitCount);
  });

  test.each([{ nested: false }, { nested: true }])(
    'uses the fallback container when a ref stays empty (nested=$nested)',
    async ({ nested }) => {
      const container = React.createRef<HTMLDivElement>();
      const content = (
        <Portal container={container} data-testid="portal">
          <div data-testid="content" />
        </Portal>
      );

      await renderPortal(
        nested ? <FloatingPortal data-testid="parent">{content}</FloatingPortal> : content,
      );

      const fallback = nested ? screen.getByTestId('parent') : document.body;
      expect(screen.getByTestId('portal').parentElement).toBe(fallback);
      expect(fallback).toContainElement(screen.getByTestId('content'));
    },
  );

  test.each([{ clear: false }, { clear: true }])(
    'cancels a queued container check when the container prop changes (clear=$clear)',
    async ({ clear }) => {
      function Test() {
        const firstContainer = React.useRef<HTMLDivElement>(null);
        const secondContainer = React.useRef<HTMLDivElement>(null);
        const [step, setStep] = React.useState(0);

        useIsoLayoutEffect(() => {
          if (step < 2) {
            setStep(step + 1);
          }
        }, [step]);

        const nextContainer = clear ? null : secondContainer.current;
        return (
          <React.Fragment>
            <Portal container={step < 2 ? firstContainer : nextContainer} data-testid="portal">
              <div data-testid="content" />
            </Portal>
            <div ref={firstContainer} data-testid="first" />
            <div ref={secondContainer} data-testid="second" />
          </React.Fragment>
        );
      }

      await renderPortal(<Test />, { strict: false });

      expect(screen.getByTestId('first')).toBeEmptyDOMElement();
      expect(screen.queryByTestId('portal')?.parentElement ?? null).toBe(
        clear ? null : screen.getByTestId('second'),
      );
    },
  );

  describe('tab order of non-modal portal content', () => {
    function Test() {
      const { context, refs } = useFloating({ open: true });

      return (
        <React.Fragment>
          <button data-testid="outside" />
          <FloatingPortal>
            <button data-testid="inside" />
            <FloatingFocusManager store={context.rootStore} modal={false} closeOnFocusOut={false}>
              <div ref={refs.setFloating} />
            </FloatingFocusManager>
          </FloatingPortal>
        </React.Fragment>
      );
    }

    test('restores the tab order when focus returns without a related target', async () => {
      render(<Test />);
      await flushMicrotasks();

      const inside = screen.getByTestId('inside');
      fireEvent.focusOut(inside, { relatedTarget: screen.getByTestId('outside') });
      expect(inside).toHaveAttribute('tabindex', '-1');

      // As when a popup in a sibling portal returns focus after its focused element was removed.
      fireEvent.focusIn(inside, { relatedTarget: null });

      expect(inside).not.toHaveAttribute('tabindex');
      expect(inside).not.toHaveAttribute('data-tabindex');
    });

    test('keeps the tab order when focus leaves without a related target', async () => {
      render(<Test />);
      await flushMicrotasks();

      const inside = screen.getByTestId('inside');
      fireEvent.focusOut(inside, { relatedTarget: null });

      expect(inside).not.toHaveAttribute('tabindex');
    });
  });
});

describe.each([
  { name: 'FloatingPortal', Portal: FloatingPortal },
  { name: 'FloatingPortalLite', Portal: FloatingPortalLite },
])('$name event propagation', ({ Portal }) => {
  const { render: renderPortal } = createRenderer();

  test('dispatches a bubbling event from the portal to React ancestors once', async () => {
    const handleClick = vi.fn();
    const { user } = await renderPortal(
      <div onClick={handleClick}>
        <Portal>
          <button data-testid="inside" />
        </Portal>
      </div>,
    );

    await user.click(screen.getByTestId('inside'));

    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  test('dispatches a bubbling event from the portal to the portal element once', async () => {
    const handleClick = vi.fn();
    const { user } = await renderPortal(
      <Portal onClick={handleClick}>
        <button data-testid="inside" />
      </Portal>,
    );

    await user.click(screen.getByTestId('inside'));

    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  test('dispatches a bubbling event from a nested portal to each ancestor once', async () => {
    const handleClick = vi.fn();
    const handlePortalClick = vi.fn();
    const { user } = await renderPortal(
      <div onClick={handleClick}>
        <Portal onClick={handlePortalClick}>
          <Portal>
            <button data-testid="inside" />
          </Portal>
        </Portal>
      </div>,
    );

    await user.click(screen.getByTestId('inside'));

    expect(handleClick).toHaveBeenCalledTimes(1);
    expect(handlePortalClick).toHaveBeenCalledTimes(1);
  });
});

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

const ownChild = <span data-testid="own-child" />;

/** Records whether the content was connected when it mounted. */
function createMountTracker() {
  const mounts: boolean[] = [];

  function Content() {
    const node = React.useRef<HTMLDivElement>(null);
    useIsoLayoutEffect(() => {
      mounts.push(node.current?.isConnected ?? false);
    }, []);
    return <div ref={node} data-testid="content" />;
  }

  return { mounts, Content };
}

// Every case renders the content it receives as `children` once, as the `render` prop requires.
const renderProps: {
  name: string;
  render: NonNullable<FloatingPortal.Props<any>['render']>;
  hasOwnChild: boolean;
}[] = [
  { name: 'an element', render: <div />, hasOwnChild: false },
  {
    name: 'an element with its own children',
    render: <div>{ownChild}</div>,
    hasOwnChild: true,
  },
  {
    name: 'a function that adds its own children before the content',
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
];

describe.each([
  { name: 'FloatingPortal', Portal: FloatingPortal },
  { name: 'FloatingPortalLite', Portal: FloatingPortalLite },
])('$name prop: render', ({ Portal }) => {
  const { render: renderPortal } = createRenderer();

  describe.each(renderProps)('$name', ({ render: renderProp, hasOwnChild }) => {
    test('renders the content after the own children of the portal element', async () => {
      await renderPortal(
        <Portal data-testid="portal" render={renderProp}>
          <div data-testid="content" />
        </Portal>,
      );

      const portal = screen.getByTestId('portal');
      expect(portal).toHaveAttribute('data-base-ui-portal');
      expect(Array.from(portal.children)).toEqual([
        ...(hasOwnChild ? [screen.getByTestId('own-child')] : []),
        screen.getByTestId('content'),
      ]);
    });

    test('dispatches a bubbling event from the content to React ancestors once', async () => {
      const handleClick = vi.fn();
      const { user } = await renderPortal(
        <div onClick={handleClick}>
          <Portal render={renderProp}>
            <button data-testid="content" />
          </Portal>
        </div>,
      );

      await user.click(screen.getByTestId('content'));

      expect(handleClick).toHaveBeenCalledTimes(1);
    });

    test('dispatches a bubbling event from the content to the portal element once', async () => {
      const handleClick = vi.fn();
      const { user } = await renderPortal(
        <Portal render={renderProp} onClick={handleClick}>
          <button data-testid="content" />
        </Portal>,
      );

      await user.click(screen.getByTestId('content'));

      expect(handleClick).toHaveBeenCalledTimes(1);
    });

    test('dispatches a bubbling event from a nested portal to each ancestor once', async () => {
      const handleClick = vi.fn();
      const handlePortalClick = vi.fn();
      const handleInnerPortalClick = vi.fn();
      const { user } = await renderPortal(
        <div onClick={handleClick}>
          <Portal render={renderProp} onClick={handlePortalClick}>
            <Portal render={renderProp} onClick={handleInnerPortalClick}>
              <button data-testid="content" />
            </Portal>
          </Portal>
        </div>,
      );

      await user.click(screen.getByTestId('content'));

      expect(handleClick).toHaveBeenCalledTimes(1);
      expect(handlePortalClick).toHaveBeenCalledTimes(1);
      expect(handleInnerPortalClick).toHaveBeenCalledTimes(1);
    });

    test('mounts the content once when the portal element is replaced', async () => {
      const { mounts, Content } = createMountTracker();

      const { setProps } = await renderPortal(
        <Portal data-testid="portal" render={<article />}>
          <Content />
        </Portal>,
        { strict: false },
      );

      const article = screen.getByTestId('portal');
      expect(mounts).toEqual([true]);

      await setProps({ render: renderProp });

      expect(article).not.toBeInTheDocument();
      expect(screen.getByTestId('content').parentElement).toBe(screen.getByTestId('portal'));
      expect(mounts).toEqual([true, true]);
    });
  });

  test('does not render the content when a render component drops its children', async () => {
    await renderPortal(
      <Portal data-testid="portal" render={<FixedMarkup />}>
        <div data-testid="content" />
      </Portal>,
    );

    const portal = screen.getByTestId('portal');
    expect(portal).toHaveAttribute('data-base-ui-portal');
    expect(Array.from(portal.children)).toEqual([screen.getByTestId('own-child')]);
    expect(screen.queryByTestId('content')).toBe(null);
  });

  test('keeps the content mounted when the render element gains its own children', async () => {
    const { mounts, Content } = createMountTracker();

    const { setProps } = await renderPortal(
      <Portal data-testid="portal" render={<PassThrough />}>
        <Content />
      </Portal>,
      { strict: false },
    );

    expect(mounts).toEqual([true]);

    await setProps({ render: <PassThrough>{ownChild}</PassThrough> });

    expect(Array.from(screen.getByTestId('portal').children)).toEqual([
      screen.getByTestId('own-child'),
      screen.getByTestId('content'),
    ]);
    expect(mounts).toEqual([true]);
  });

  test('remounts the content once when a render component moves its children', async () => {
    const { mounts, Content } = createMountTracker();

    const { setProps } = await renderPortal(
      <Portal render={<Layout variant="main" />}>
        <Content />
      </Portal>,
      { strict: false },
    );

    expect(screen.getByTestId('content').parentElement?.tagName).toBe('MAIN');
    expect(mounts).toEqual([true]);

    await setProps({ render: <Layout variant="section" /> });

    expect(screen.getByTestId('content').parentElement?.tagName).toBe('SECTION');
    expect(mounts).toEqual([true, true]);
  });

  test('mounts a nested portal directly inside the portal element of a render component', async () => {
    const parents = new Set<ParentNode | null>();

    await renderPortal(
      <FloatingPortal data-testid="outer" render={<PassThrough />}>
        <Portal
          ref={(node) => {
            if (node) {
              parents.add(node.parentNode);
            }
          }}
        >
          <div data-testid="content" />
        </Portal>
      </FloatingPortal>,
    );

    // The nested portal must never mount in the fallback container, even temporarily.
    expect(parents).toEqual(new Set([screen.getByTestId('outer')]));
    expect(screen.getByTestId('outer')).toContainElement(screen.getByTestId('content'));
  });
});
