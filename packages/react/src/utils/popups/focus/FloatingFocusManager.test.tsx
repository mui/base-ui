import { test, vi, expect, beforeEach, describe } from 'vitest';
/* eslint-disable jsx-a11y/role-has-required-aria-props */
/* eslint-disable no-promise-executor-return */
/* eslint-disable react/function-component-definition */

/* eslint-disable react/jsx-fragments */
import userEvent from '@testing-library/user-event';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import {
  flushMicrotasks,
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@mui/internal-test-utils';
import * as React from 'react';
import * as ReactDOMClient from 'react-dom/client';
import { isJSDOM, useTestInteractions } from '#test-utils';
import { FloatingFocusManager } from './FloatingFocusManager';
import { PopupTreeNode, PopupTree, usePopupNodeId, usePopupParentNodeId } from '../tree/PopupTree';
import { FloatingPortal } from '../portal/FloatingPortal';
import { useClick } from '../interactions/useClick';
import { useDismiss } from '../interactions/useDismiss';
import { useFloating } from '../../../../test/floating-ui-tests/useFloating';
import type { FloatingFocusManagerProps } from './FloatingFocusManager';
import { Main as Navigation } from '../../../../test/floating-ui-tests/Navigation';
import { useHoverPopupInteraction } from '../interactions/useHoverPopupInteraction';
import { useHoverTriggerInteraction } from '../interactions/useHoverTriggerInteraction';

// TODO (@Janpot) It looks like the toHaveFocus assertion from @mui/internal-test-utils
// is not working correctly with iframes and nested documents. Helper as a workaround
// until fixed.
function isFocused(element: Element): boolean {
  let doc = element.ownerDocument;
  let current: Element = element;

  while (doc) {
    if (doc.activeElement !== current) {
      return false;
    }

    // Move up to the parent document
    const frame = doc.defaultView?.frameElement; // the <iframe> hosting this doc
    if (!frame) {
      return true;
    }

    current = frame;
    doc = frame.ownerDocument;
  }

  return true;
}

beforeEach(() => {
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(
    (callback: FrameRequestCallback): number => {
      callback(0);
      return 0;
    },
  );

  Object.defineProperty(HTMLElement.prototype, 'inert', {
    configurable: true,
    enumerable: false,
    writable: true,
    value: true,
  });
});

function App(
  props: Partial<
    Omit<FloatingFocusManagerProps, 'initialFocus'> & {
      initialFocus?: 'two' | boolean;
    }
  >,
) {
  const ref = React.useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = React.useState(false);
  const { refs, context } = useFloating({
    open,
    onOpenChange: setOpen,
  });

  return (
    <>
      <button data-testid="reference" ref={refs.setReference} onClick={() => setOpen(!open)} />
      {open && (
        <FloatingFocusManager
          {...props}
          initialFocus={props.initialFocus === 'two' ? ref : props.initialFocus}
          store={context.rootStore}
        >
          <div role="dialog" ref={refs.setFloating} data-testid="floating">
            <button data-testid="one">close</button>
            <button data-testid="two" ref={ref}>
              confirm
            </button>
            <button data-testid="three" onClick={() => setOpen(false)}>
              x
            </button>
            {props.children}
          </div>
        </FloatingFocusManager>
      )}
      <div tabIndex={0} data-testid="last">
        outside
      </div>
    </>
  );
}

function RadioApp() {
  const [open, setOpen] = React.useState(false);
  const { refs, context } = useFloating({
    open,
    onOpenChange: setOpen,
  });

  return (
    <>
      <button data-testid="reference" ref={refs.setReference} onClick={() => setOpen(!open)} />
      {open && (
        <FloatingFocusManager store={context.rootStore}>
          <div role="dialog" ref={refs.setFloating}>
            <input type="radio" name="group" data-testid="radio-one" />
            <input type="radio" name="group" defaultChecked data-testid="radio-two" />
            <button data-testid="after-radio">after</button>
          </div>
        </FloatingFocusManager>
      )}
    </>
  );
}

function MouseDownApp() {
  const [open, setOpen] = React.useState(false);
  const { refs, context } = useFloating({
    open,
    onOpenChange: setOpen,
  });
  const { getReferenceProps, getFloatingProps } = useTestInteractions([
    useClick(context.rootStore, { event: 'mousedown' }),
  ]);

  return (
    <>
      <button data-testid="reference" {...getReferenceProps({ ref: refs.setReference })} />
      {open && (
        <FloatingFocusManager store={context.rootStore}>
          <div role="dialog" {...getFloatingProps({ ref: refs.setFloating })}>
            <button data-testid="one">close</button>
          </div>
        </FloatingFocusManager>
      )}
    </>
  );
}

interface DialogProps {
  open?: boolean;
  render: (props: { close: () => void }) => React.ReactNode;
  children: React.JSX.Element;
}

function Dialog({ render, open: passedOpen = false, children }: DialogProps) {
  const [open, setOpen] = React.useState(passedOpen);
  const nodeId = usePopupNodeId();

  const { refs, context } = useFloating({
    open,
    onOpenChange: setOpen,
    nodeId,
  });

  const { getReferenceProps, getFloatingProps } = useTestInteractions([
    useClick(context.rootStore),
    useDismiss(context.rootStore, { bubbles: false }),
  ]);

  return (
    <PopupTreeNode id={nodeId}>
      {React.cloneElement(
        children,
        getReferenceProps({ ref: refs.setReference, ...children.props }),
      )}
      <FloatingPortal>
        {open && (
          <FloatingFocusManager store={context.rootStore}>
            <div {...getFloatingProps({ ref: refs.setFloating })}>
              {render({
                close: () => setOpen(false),
              })}
            </div>
          </FloatingFocusManager>
        )}
      </FloatingPortal>
    </PopupTreeNode>
  );
}

describe('FloatingFocusManager', () => {
  describe.skipIf(!isJSDOM)('JSDOM-only coverage', () => {
    describe('prop: initialFocus', () => {
      test('default behavior focuses first tabbable element', async () => {
        render(<App />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('one')).toHaveFocus();
      });

      test('default behavior focuses the checked radio in a named group', async () => {
        render(<RadioApp />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('radio-two')).toHaveFocus();
      });

      test('ref', async () => {
        render(<App initialFocus="two" />);
        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('two')).toHaveFocus();
      });

      test('respects autoFocus', async () => {
        render(
          <App>
            <input autoFocus data-testid="input" />
          </App>,
        );
        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();
        expect(screen.getByTestId('input')).toHaveFocus();
      });

      test('focuses without a frame delay when a screen reader press opens it', async () => {
        render(<MouseDownApp />);

        // A screen reader press is a `mousedown` with `detail: 0`.
        fireEvent.mouseDown(screen.getByTestId('reference'), { detail: 0 });

        vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
        await flushMicrotasks();

        expect(screen.getByTestId('one')).toHaveFocus();
      });

      test('keeps the frame delay for a real mouse press', async () => {
        render(<MouseDownApp />);

        fireEvent.mouseDown(screen.getByTestId('reference'), { detail: 1 });

        vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
        await flushMicrotasks();

        expect(screen.getByTestId('one')).not.toHaveFocus();
      });
    });

    describe('prop: returnFocus', () => {
      test('when true', async () => {
        const { rerender } = render(<App />);

        screen.getByTestId('reference').focus();
        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('one')).toHaveFocus();

        act(() => screen.getByTestId('two').focus());

        rerender(<App returnFocus={false} />);

        expect(screen.getByTestId('two')).toHaveFocus();

        fireEvent.click(screen.getByTestId('three'));
        expect(screen.getByTestId('reference')).not.toHaveFocus();
      });

      test('when false', async () => {
        render(<App returnFocus={false} />);

        screen.getByTestId('reference').focus();
        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('one')).toHaveFocus();

        fireEvent.click(screen.getByTestId('three'));
        expect(screen.getByTestId('reference')).not.toHaveFocus();
      });

      test('ref', async () => {
        function Test() {
          const ref = React.useRef<HTMLInputElement | null>(null);
          return (
            <div>
              <input />
              <input data-testid="focus-target" ref={ref} />
              <input />
              <App returnFocus={ref} />
            </div>
          );
        }

        render(<Test />);
        screen.getByTestId('reference').focus();
        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        fireEvent.click(screen.getByTestId('three'));
        await flushMicrotasks();
        expect(screen.getByTestId('focus-target')).toHaveFocus();
      });

      test('calls a function while refs inside the floating element are still set', async () => {
        function Test() {
          const inputRef = React.useRef<HTMLInputElement | null>(null);
          return (
            <App returnFocus={() => screen.getByTestId(inputRef.current?.value ?? 'reference')}>
              <input ref={inputRef} defaultValue="last" />
            </App>
          );
        }

        render(<Test />);
        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        fireEvent.click(screen.getByTestId('three'));
        await flushMicrotasks();

        expect(screen.getByTestId('last')).toHaveFocus();
      });

      test('always returns to the reference for nested elements', async () => {
        const NestedDialog: React.FC<DialogProps> = (props) => {
          const parentId = usePopupParentNodeId();

          if (parentId == null) {
            return (
              <PopupTree>
                <Dialog {...props} />
              </PopupTree>
            );
          }

          return <Dialog {...props} />;
        };

        render(
          <NestedDialog
            render={({ close }) => (
              <>
                <NestedDialog
                  render={({ close }) => (
                    <button onClick={close} data-testid="close-nested-dialog" />
                  )}
                >
                  <button data-testid="open-nested-dialog" />
                </NestedDialog>
                <button onClick={close} data-testid="close-dialog" />
              </>
            )}
          >
            <button data-testid="open-dialog" />
          </NestedDialog>,
        );

        await userEvent.click(screen.getByTestId('open-dialog'));
        await userEvent.click(screen.getByTestId('open-nested-dialog'));

        expect(screen.getByTestId('close-nested-dialog')).toBeInTheDocument();

        fireEvent.pointerDown(document.body);

        expect(screen.queryByTestId('close-nested-dialog')).not.toBeInTheDocument();

        fireEvent.pointerDown(document.body);

        expect(screen.queryByTestId('close-dialog')).not.toBeInTheDocument();
      });

      test('return to the first focusable descendent of the reference, if the reference is not focusable', async () => {
        render(
          <Dialog render={({ close }) => <button onClick={close} data-testid="close-dialog" />}>
            <div data-testid="non-focusable-reference">
              <button data-testid="open-dialog" />
            </div>
          </Dialog>,
        );
        screen.getByTestId('open-dialog').focus();
        await userEvent.keyboard('{Enter}');

        expect(screen.getByTestId('close-dialog')).toBeInTheDocument();

        await userEvent.keyboard('{Esc}');

        expect(screen.queryByTestId('close-dialog')).not.toBeInTheDocument();

        expect(screen.getByTestId('open-dialog')).toHaveFocus();
      });

      test('preserves tabbable context next to reference element if removed (modal)', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);
          const [removed, setRemoved] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const click = useClick(context.rootStore);

          const { getReferenceProps, getFloatingProps } = useTestInteractions([click]);

          return (
            <>
              {!removed && (
                <button ref={refs.setReference} {...getReferenceProps()} data-testid="reference" />
              )}
              {isOpen && (
                <FloatingPortal>
                  <FloatingFocusManager store={context.rootStore}>
                    <div ref={refs.setFloating} {...getFloatingProps()}>
                      <button
                        data-testid="remove"
                        onClick={() => {
                          setRemoved(true);
                          setIsOpen(false);
                        }}
                      >
                        remove
                      </button>
                    </div>
                  </FloatingFocusManager>
                </FloatingPortal>
              )}
              <button data-testid="fallback" />
            </>
          );
        }

        render(<App />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        fireEvent.click(screen.getByTestId('remove'));
        await flushMicrotasks();

        await userEvent.tab();

        expect(screen.getByTestId('fallback')).toHaveFocus();
      });

      test('preserves tabbable context next to reference element if removed (non-modal)', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);
          const [removed, setRemoved] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const click = useClick(context.rootStore);

          const { getReferenceProps, getFloatingProps } = useTestInteractions([click]);

          return (
            <>
              {!removed && (
                <button ref={refs.setReference} {...getReferenceProps()} data-testid="reference" />
              )}
              {isOpen && (
                <FloatingPortal>
                  <FloatingFocusManager store={context.rootStore} modal={false}>
                    <div ref={refs.setFloating} {...getFloatingProps()}>
                      <button
                        data-testid="remove"
                        onClick={() => {
                          setRemoved(true);
                          setIsOpen(false);
                        }}
                      >
                        remove
                      </button>
                    </div>
                  </FloatingFocusManager>
                </FloatingPortal>
              )}
              <button data-testid="fallback" />
            </>
          );
        }

        render(<App />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        fireEvent.click(screen.getByTestId('remove'));
        await flushMicrotasks();

        await userEvent.tab();

        expect(screen.getByTestId('fallback')).toHaveFocus();
      });

      test.skipIf(!isJSDOM)(
        'does not return focus to reference on outside press when preventScroll is not supported',
        async () => {
          function App() {
            const [isOpen, setIsOpen] = React.useState(false);

            const { refs, context } = useFloating({
              open: isOpen,
              onOpenChange: setIsOpen,
            });

            const click = useClick(context.rootStore);
            const dismiss = useDismiss(context.rootStore);

            const { getReferenceProps, getFloatingProps } = useTestInteractions([click, dismiss]);

            return (
              <>
                <button ref={refs.setReference} {...getReferenceProps()}>
                  reference
                </button>
                {isOpen && (
                  <FloatingFocusManager store={context.rootStore}>
                    <div ref={refs.setFloating} {...getFloatingProps()} data-testid="floating" />
                  </FloatingFocusManager>
                )}
              </>
            );
          }

          render(<App />);

          await userEvent.click(screen.getByText('reference'));
          await flushMicrotasks();

          expect(screen.getByTestId('floating')).toHaveFocus();

          await userEvent.click(document.body);
          await flushMicrotasks();

          expect(screen.getByText('reference')).not.toHaveFocus();
        },
      );

      test('returns focus to reference on outside press when preventScroll is supported', async () => {
        const originalFocus = HTMLElement.prototype.focus;
        Object.defineProperty(HTMLElement.prototype, 'focus', {
          configurable: true,
          writable: true,
          value(options: any) {
            // eslint-disable-next-line @typescript-eslint/no-unused-expressions
            options && options.preventScroll;
            return originalFocus.call(this, options);
          },
        });

        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const click = useClick(context.rootStore);
          const dismiss = useDismiss(context.rootStore);

          const { getReferenceProps, getFloatingProps } = useTestInteractions([click, dismiss]);

          return (
            <>
              <button ref={refs.setReference} {...getReferenceProps()}>
                reference
              </button>
              {isOpen && (
                <FloatingFocusManager store={context.rootStore}>
                  <div ref={refs.setFloating} {...getFloatingProps()} data-testid="floating" />
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);

        await userEvent.click(screen.getByText('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('floating')).toHaveFocus();

        await userEvent.click(document.body);
        await flushMicrotasks();

        expect(screen.getByText('reference')).toHaveFocus();

        HTMLElement.prototype.focus = originalFocus;
      });

      test('passes focusVisible when returning focus after keyboard close', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const click = useClick(context.rootStore);
          const dismiss = useDismiss(context.rootStore);

          const { getReferenceProps, getFloatingProps } = useTestInteractions([click, dismiss]);

          return (
            <>
              <button ref={refs.setReference} {...getReferenceProps()}>
                reference
              </button>
              {isOpen && (
                <FloatingFocusManager store={context.rootStore}>
                  <div ref={refs.setFloating} {...getFloatingProps()} data-testid="floating" />
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);

        const reference = screen.getByText('reference');
        await userEvent.click(reference);
        await flushMicrotasks();

        expect(screen.getByTestId('floating')).toHaveFocus();

        const focusSpy = vi.spyOn(reference, 'focus');

        try {
          await userEvent.keyboard('{Escape}');

          await waitFor(() => {
            expect(focusSpy).toHaveBeenCalledWith({
              preventScroll: true,
              focusVisible: true,
            });
          });
        } finally {
          focusSpy.mockRestore();
        }
      });

      test('omits focusVisible when returning focus after pointer close', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const click = useClick(context.rootStore);
          const dismiss = useDismiss(context.rootStore);

          const { getReferenceProps, getFloatingProps } = useTestInteractions([click, dismiss]);

          return (
            <>
              <button ref={refs.setReference} {...getReferenceProps()}>
                reference
              </button>
              {isOpen && (
                <FloatingFocusManager store={context.rootStore}>
                  <div ref={refs.setFloating} {...getFloatingProps()} data-testid="floating" />
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);

        const reference = screen.getByText('reference');
        await userEvent.click(reference);
        await flushMicrotasks();

        expect(screen.getByTestId('floating')).toHaveFocus();

        const focusSpy = vi.spyOn(reference, 'focus');

        try {
          // Closing with a pointer must not force `:focus-visible`; `focusVisible`
          // is omitted entirely so the browser's own heuristics decide.
          await userEvent.click(reference);

          await waitFor(() => {
            expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
          });
          expect(focusSpy).not.toHaveBeenCalledWith(
            expect.objectContaining({ focusVisible: true }),
          );
        } finally {
          focusSpy.mockRestore();
        }
      });

      test('does not return focus while open when the reference changes', async () => {
        function App(props: { useSecond?: boolean }) {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({ open: isOpen, onOpenChange: setIsOpen });

          const click = useClick(context.rootStore);
          const { getReferenceProps, getFloatingProps } = useTestInteractions([click]);

          return (
            <>
              <button
                data-testid="first"
                ref={props.useSecond ? undefined : refs.setReference}
                {...getReferenceProps()}
              />
              <button data-testid="second" ref={props.useSecond ? refs.setReference : undefined} />
              {isOpen && (
                <FloatingFocusManager store={context.rootStore}>
                  <div ref={refs.setFloating} {...getFloatingProps()}>
                    <button data-testid="child" />
                    <button data-testid="close" onClick={() => setIsOpen(false)} />
                  </div>
                </FloatingFocusManager>
              )}
            </>
          );
        }

        const { rerender } = render(<App />);

        await userEvent.click(screen.getByTestId('first'));
        await flushMicrotasks();

        const child = screen.getByTestId('child');
        await act(async () => {
          child.focus();
        });

        // The return-focus effect re-arms for the new reference while the popup stays open, so
        // the cleanup's queued return focus must be cancelled rather than yank focus mid-open.
        rerender(<App useSecond />);
        await flushMicrotasks();

        expect(child).toHaveFocus();

        await userEvent.click(screen.getByTestId('close'));
        await flushMicrotasks();

        // The cancelled job must not have left return focus suppressed for the real close.
        expect(screen.getByTestId('second')).toHaveFocus();
      });

      test('does not insert fallback element when return element is falsy', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({ open: isOpen, onOpenChange: setIsOpen });

          const click = useClick(context.rootStore);
          const { getReferenceProps, getFloatingProps } = useTestInteractions([click]);

          return (
            <>
              <button data-testid="reference" ref={refs.setReference} {...getReferenceProps()} />
              <FloatingPortal>
                {isOpen && (
                  <FloatingFocusManager store={context.rootStore} returnFocus={() => undefined}>
                    <div ref={refs.setFloating} {...getFloatingProps()}>
                      <button data-testid="close" onClick={() => setIsOpen(false)} />
                    </div>
                  </FloatingFocusManager>
                )}
              </FloatingPortal>
            </>
          );
        }

        render(<App />);

        const reference = screen.getByTestId('reference');
        await userEvent.click(reference);
        await flushMicrotasks();

        expect(reference.nextElementSibling).toBeNull();

        await userEvent.click(screen.getByTestId('close'));

        await waitFor(() => {
          expect(screen.queryByTestId('close')).toBeNull();
        });

        expect(reference.nextElementSibling).toBeNull();
      });
    });

    describe('iframe focus navigation', () => {
      function App({ iframe }: { iframe: HTMLElement }) {
        return (
          <div>
            <a href="#">prev iframe link</a>
            <Popover
              portalRef={iframe}
              render={() => (
                <div data-testid="popover">
                  <a href="#">popover link 1</a>
                  <a href="#">popover link 2</a>
                </div>
              )}
            >
              <button>Open</button>
            </Popover>
            <a href="#">next iframe link</a>
          </div>
        );
      }

      function Popover({
        children,
        render,
        portalRef,
      }: {
        children: React.ReactElement;
        render: () => React.ReactNode;
        portalRef?: HTMLElement;
      }) {
        const [open, setOpen] = React.useState(false);

        const { floatingStyles, refs, context } = useFloating({
          open,
          onOpenChange: setOpen,
        });

        const click = useClick(context.rootStore);
        const dismiss = useDismiss(context.rootStore);

        const { getReferenceProps, getFloatingProps } = useTestInteractions([click, dismiss]);

        return (
          <>
            {React.cloneElement(children, getReferenceProps({ ref: refs.setReference }))}
            {open && (
              <FloatingPortal container={portalRef}>
                <FloatingFocusManager store={context.rootStore} modal={false}>
                  <div ref={refs.setFloating} style={floatingStyles} {...getFloatingProps()}>
                    {render()}
                  </div>
                </FloatingFocusManager>
              </FloatingPortal>
            )}
          </>
        );
      }

      function IframeApp() {
        React.useEffect(() => {
          function createIframe() {
            const innerRoot = document.querySelector('#innerRoot');
            const iframe = document.createElement('iframe');
            iframe.setAttribute('data-testid', 'iframe');
            iframe.src = 'about:blank';
            iframe.style.height = '300px';

            innerRoot?.appendChild(iframe);

            // Properly open, write, and close the iframe document.
            const iframeDoc = iframe.contentWindow?.document;
            if (iframeDoc) {
              iframeDoc.open();
              iframeDoc.write(`<div id="rootIframe"></div>`);
              iframeDoc.close();
            }

            const rootIframe = iframe.contentWindow?.document.getElementById('rootIframe');
            return rootIframe;
          }

          const root = createIframe();
          if (root) {
            ReactDOMClient.createRoot(root).render(<App iframe={root} />);
          }
        }, []);

        return (
          <>
            <a href="#">Outside link 1</a>
            <div id="innerRoot" />
            <a href="#">Outside link 2</a>
          </>
        );
      }

      /* eslint-disable testing-library/prefer-screen-queries */
      // "Should not already be working"(?) when trying to click within the iframe
      // https://github.com/react/react/pull/32441
      test.skipIf(!isJSDOM)('tabs from the popover to the next element in the iframe', async () => {
        render(<IframeApp />);

        const iframe: HTMLIFrameElement = await screen.findByTestId('iframe');
        const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
        const iframeWithin = iframeDoc ? within(iframeDoc.body) : screen;

        // The popover renders inside an iframe and the renderer's `user` is bound to the
        // top-level document, so user-event needs an instance for the iframe's document.
        // eslint-disable-next-line base-ui-test/no-standalone-user-event-setup
        const user = userEvent.setup({ document: iframeDoc });

        await user.click(iframeWithin.getByRole('button', { name: 'Open' }));

        expect(iframeWithin.getByTestId('popover')).toBeInTheDocument();

        await user.tab();
        await user.tab();

        expect(isFocused(iframeWithin.getByText('next iframe link'))).toBe(true);
      });

      // "Should not already be working"(?) when trying to click within the iframe
      // https://github.com/react/react/pull/32441
      test.skipIf(!isJSDOM)(
        'shift+tab from the popover to the previous element in the iframe',
        async () => {
          render(<IframeApp />);

          const iframe: HTMLIFrameElement = await screen.findByTestId('iframe');
          const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
          const iframeWithin = iframeDoc ? within(iframeDoc.body) : screen;

          // The popover renders inside an iframe and the renderer's `user` is bound to the
          // top-level document, so user-event needs an instance for the iframe's document.
          // eslint-disable-next-line base-ui-test/no-standalone-user-event-setup
          const user = userEvent.setup({ document: iframeDoc });

          await user.click(iframeWithin.getByRole('button', { name: 'Open' }));

          expect(iframeWithin.getByTestId('popover')).toBeInTheDocument();

          await user.tab({ shift: true });

          expect(isFocused(iframeWithin.getByRole('button', { name: 'Open' }))).toBe(true);
        },
      );
    });
    /* eslint-enable testing-library/prefer-screen-queries */

    describe('prop: modal', () => {
      test('when true', async () => {
        render(<App modal />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        await userEvent.tab();
        expect(screen.getByTestId('two')).toHaveFocus();

        await userEvent.tab();
        expect(screen.getByTestId('three')).toHaveFocus();

        await userEvent.tab();
        expect(screen.getByTestId('one')).toHaveFocus();

        await userEvent.tab({ shift: true });
        expect(screen.getByTestId('three')).toHaveFocus();

        await userEvent.tab({ shift: true });
        expect(screen.getByTestId('two')).toHaveFocus();

        await userEvent.tab({ shift: true });
        expect(screen.getByTestId('one')).toHaveFocus();

        await userEvent.tab({ shift: true });
        expect(screen.getByTestId('three')).toHaveFocus();

        await userEvent.tab();
        expect(screen.getByTestId('one')).toHaveFocus();
      });

      test('wraps focus within the same frame as the Tab', async () => {
        render(<App modal />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        act(() => screen.getByTestId('three').focus());
        expect(screen.getByTestId('three')).toHaveFocus();

        vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);

        await userEvent.tab();
        expect(screen.getByTestId('one')).toHaveFocus();

        await userEvent.tab({ shift: true });
        expect(screen.getByTestId('three')).toHaveFocus();
      });

      test('when false', async () => {
        render(<App modal={false} />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        await userEvent.tab();
        expect(screen.getByTestId('two')).toHaveFocus();

        await userEvent.tab();
        expect(screen.getByTestId('three')).toHaveFocus();

        await userEvent.tab();

        // Wait for the setTimeout that wraps onOpenChange(false).
        await act(() => new Promise((resolve) => setTimeout(resolve)));

        // Focus leaving the floating element closes it.
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

        expect(screen.getByTestId('last')).toHaveFocus();
      });

      test('closeOnFocusOut: false keeps a non-modal element open when focus leaves', async () => {
        render(<App modal={false} closeOnFocusOut={false} />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('floating')).toBeInTheDocument();

        await userEvent.tab();
        expect(screen.getByTestId('two')).toHaveFocus();

        await userEvent.tab();
        expect(screen.getByTestId('three')).toHaveFocus();

        // Move focus out of the floating element entirely.
        await userEvent.tab();

        // Wait for the (potential) setTimeout that wraps onOpenChange(false).
        await act(() => new Promise((resolve) => setTimeout(resolve)));

        // With `closeOnFocusOut={false}`, focus leaving the floating element does not close it.
        expect(screen.getByTestId('floating')).toBeInTheDocument();
        expect(screen.getByTestId('last')).toHaveFocus();
      });

      test('clicking a nested click trigger does not suppress the next focus-out close', async () => {
        function App() {
          const [open, setOpen] = React.useState(false);
          const { refs, context } = useFloating({
            open,
            onOpenChange: setOpen,
          });

          return (
            <>
              <button
                data-testid="reference"
                ref={refs.setReference}
                onClick={() => setOpen(true)}
              />
              {open && (
                <FloatingFocusManager store={context.rootStore} modal={false}>
                  <div role="dialog" ref={refs.setFloating} data-testid="floating">
                    <button data-base-ui-click-trigger="" data-testid="nested-trigger" />
                  </div>
                </FloatingFocusManager>
              )}
              <button data-testid="last" />
            </>
          );
        }

        render(<App />);

        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        await userEvent.click(screen.getByTestId('nested-trigger'));
        await act(() => new Promise((resolve) => setTimeout(resolve)));

        await userEvent.tab();
        await act(() => new Promise((resolve) => setTimeout(resolve)));

        expect(screen.queryByTestId('floating')).not.toBeInTheDocument();
        expect(screen.getByTestId('last')).toHaveFocus();
      });

      test('false - comboboxes do not hide all other nodes', async () => {
        function App() {
          const [open, setOpen] = React.useState(false);
          const { refs, context } = useFloating({
            open,
            onOpenChange: setOpen,
          });

          return (
            <>
              <input
                role="combobox"
                data-testid="reference"
                ref={refs.setReference}
                onFocus={() => setOpen(true)}
              />
              <button data-testid="btn-1" />
              <button data-testid="btn-2" />
              {open && (
                <FloatingFocusManager store={context.rootStore} modal={false}>
                  <div role="listbox" ref={refs.setFloating} data-testid="floating" />
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);

        fireEvent.focus(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('reference')).not.toHaveAttribute('inert');
        expect(screen.getByTestId('floating')).not.toHaveAttribute('inert');
        expect(screen.getByTestId('btn-1')).not.toHaveAttribute('inert');
        expect(screen.getByTestId('btn-2')).not.toHaveAttribute('inert');
      });

      test('fallback to floating element when it has no tabbable content', async () => {
        function App() {
          const { refs, context } = useFloating({ open: true });
          return (
            <>
              <button data-testid="reference" ref={refs.setReference} />
              <FloatingFocusManager store={context.rootStore} modal>
                <div ref={refs.setFloating} data-testid="floating" tabIndex={-1} />
              </FloatingFocusManager>
            </>
          );
        }

        render(<App />);
        await flushMicrotasks();

        await waitFor(() => {
          expect(screen.getByTestId('floating')).toHaveFocus();
        });
        await userEvent.tab();
        expect(screen.getByTestId('floating')).toHaveFocus();
        await userEvent.tab({ shift: true });
        expect(screen.getByTestId('floating')).toHaveFocus();
      });

      test('mixed modality and nesting', async () => {
        interface Props {
          open?: boolean;
          modal?: boolean;
          render: (props: { close: () => void }) => React.ReactNode;
          children?: React.JSX.Element;
          sideChildren?: React.JSX.Element;
        }

        const Dialog = ({
          render,
          open: controlledOpen,
          modal = true,
          children,
          sideChildren,
        }: Props) => {
          const [internalOpen, setOpen] = React.useState(false);
          const nodeId = usePopupNodeId();
          const open = controlledOpen !== undefined ? controlledOpen : internalOpen;

          const { refs, context } = useFloating({
            open,
            onOpenChange: setOpen,
            nodeId,
          });

          const { getReferenceProps, getFloatingProps } = useTestInteractions([
            useClick(context.rootStore),
            useDismiss(context.rootStore, { bubbles: false }),
          ]);

          return (
            <PopupTreeNode id={nodeId}>
              {children &&
                React.cloneElement(
                  children,
                  getReferenceProps({ ref: refs.setReference, ...children.props }),
                )}
              <FloatingPortal>
                {open && (
                  <FloatingFocusManager store={context.rootStore} modal={modal}>
                    <div {...getFloatingProps({ ref: refs.setFloating })}>
                      {render({
                        close: () => setOpen(false),
                      })}
                    </div>
                  </FloatingFocusManager>
                )}
              </FloatingPortal>
              {sideChildren}
            </PopupTreeNode>
          );
        };

        const NestedDialog: React.FC<Props> = (props) => {
          const parentId = usePopupParentNodeId();

          if (parentId == null) {
            return (
              <PopupTree>
                <Dialog {...props} />
              </PopupTree>
            );
          }

          return <Dialog {...props} />;
        };

        const App = () => {
          const [sideDialogOpen, setSideDialogOpen] = React.useState(false);
          return (
            <NestedDialog
              modal={false}
              render={({ close }) => (
                <>
                  <button onClick={close} data-testid="close-dialog" />
                  <button
                    onClick={() => setSideDialogOpen(true)}
                    data-testid="open-nested-dialog"
                  />
                </>
              )}
              sideChildren={
                <NestedDialog
                  modal
                  open={sideDialogOpen}
                  render={({ close }) => (
                    <button onClick={close} data-testid="close-nested-dialog" />
                  )}
                />
              }
            >
              <button data-testid="open-dialog" />
            </NestedDialog>
          );
        };

        render(<App />);

        await userEvent.click(screen.getByTestId('open-dialog'));
        await userEvent.click(screen.getByTestId('open-nested-dialog'));

        expect(screen.getByTestId('close-dialog')).toBeInTheDocument();
        expect(screen.getByTestId('close-nested-dialog')).toBeInTheDocument();
      });

      test('true - applies aria-hidden to outside nodes', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);
          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          return (
            <>
              <input
                data-testid="reference"
                ref={refs.setReference}
                onClick={() => setIsOpen((v) => !v)}
              />
              <div data-testid="outside-wrapper">
                <div data-testid="aria-live" aria-live="polite" />
                <button data-testid="btn-1" />
                <button data-testid="btn-2" />
              </div>
              {isOpen && (
                <FloatingFocusManager store={context.rootStore}>
                  <div ref={refs.setFloating} data-testid="floating" />
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('reference')).toHaveAttribute('aria-hidden', 'true');
        expect(screen.getByTestId('floating')).not.toHaveAttribute('aria-hidden');
        expect(screen.getByTestId('aria-live')).not.toHaveAttribute('aria-hidden');
        expect(screen.getByTestId('btn-1')).toHaveAttribute('aria-hidden', 'true');
        expect(screen.getByTestId('btn-2')).toHaveAttribute('aria-hidden', 'true');

        fireEvent.click(screen.getByTestId('reference'));

        expect(screen.getByTestId('reference')).not.toHaveAttribute('aria-hidden');
        expect(screen.getByTestId('aria-live')).not.toHaveAttribute('aria-hidden');
        expect(screen.getByTestId('btn-1')).not.toHaveAttribute('aria-hidden');
        expect(screen.getByTestId('btn-2')).not.toHaveAttribute('aria-hidden');
      });

      test('true - keeps supplied inside elements outside the floating node exposed to assistive tech', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);
          const dismissRef = React.useRef<HTMLButtonElement | null>(null);
          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          return (
            <>
              <input
                data-testid="reference"
                ref={refs.setReference}
                onClick={() => setIsOpen((v) => !v)}
              />
              <div data-testid="outside-wrapper">
                <button data-testid="outside-button" />
              </div>
              {isOpen && (
                <FloatingFocusManager
                  store={context.rootStore}
                  getInsideElements={() => [dismissRef.current]}
                >
                  <>
                    <div ref={refs.setFloating} data-testid="floating" />
                    <button ref={dismissRef} data-testid="dismiss" />
                  </>
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('floating')).not.toHaveAttribute('aria-hidden');
        expect(screen.getByTestId('dismiss')).not.toHaveAttribute('aria-hidden');
        expect(screen.getByTestId('outside-wrapper')).toHaveAttribute('aria-hidden', 'true');
      });

      test('false - does not apply inert to outside nodes', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);
          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          return (
            <>
              <input
                data-testid="reference"
                ref={refs.setReference}
                onClick={() => setIsOpen((v) => !v)}
              />
              <div data-testid="outside-wrapper">
                <div data-testid="aria-live" aria-live="polite" />
                <button data-testid="btn-1" />
                <button data-testid="btn-2" />
              </div>
              {isOpen && (
                <FloatingFocusManager store={context.rootStore} modal={false}>
                  <div role="listbox" ref={refs.setFloating} data-testid="floating" />
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('floating')).not.toHaveAttribute('inert');
        expect(screen.getByTestId('aria-live')).not.toHaveAttribute('inert');
        expect(screen.getByTestId('btn-1')).not.toHaveAttribute('inert');
        expect(screen.getByTestId('btn-2')).not.toHaveAttribute('inert');
        expect(screen.getByTestId('reference')).toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('outside-wrapper')).toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('btn-1')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('btn-2')).not.toHaveAttribute('data-base-ui-inert');

        fireEvent.click(screen.getByTestId('reference'));

        expect(screen.getByTestId('reference')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('outside-wrapper')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('btn-1')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('btn-2')).not.toHaveAttribute('data-base-ui-inert');
      });

      test('false - keeps marker on top-level outside ancestor when reference has siblings', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);
          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          return (
            <>
              <div data-testid="outside-wrapper">
                <input
                  data-testid="reference"
                  ref={refs.setReference}
                  onClick={() => setIsOpen((v) => !v)}
                />
                <button data-testid="btn-1" />
                <button data-testid="btn-2" />
                <div data-testid="nested-wrapper">
                  <button data-testid="nested-btn" />
                </div>
              </div>
              <div data-testid="outside-sibling" />
              {isOpen && (
                <FloatingFocusManager store={context.rootStore} modal={false}>
                  <div role="listbox" ref={refs.setFloating} data-testid="floating" />
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('floating')).not.toHaveAttribute('inert');
        expect(screen.getByTestId('outside-wrapper')).toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('outside-sibling')).toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('reference')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('btn-1')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('btn-2')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('nested-wrapper')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('nested-btn')).not.toHaveAttribute('data-base-ui-inert');

        fireEvent.click(screen.getByTestId('reference'));

        expect(screen.getByTestId('outside-wrapper')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('outside-sibling')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('reference')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('btn-1')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('btn-2')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('nested-wrapper')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('nested-btn')).not.toHaveAttribute('data-base-ui-inert');
      });
    });

    describe('prop: disabled', () => {
      test('true -> false', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);
          const [disabled, setDisabled] = React.useState(true);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          return (
            <>
              <button
                data-testid="reference"
                ref={refs.setReference}
                onClick={() => setIsOpen((v) => !v)}
              />
              <button data-testid="toggle" onClick={() => setDisabled((v) => !v)} />
              {isOpen && (
                <FloatingFocusManager store={context.rootStore} disabled={disabled}>
                  <div ref={refs.setFloating} data-testid="floating" role="dialog" />
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();
        expect(screen.getByTestId('floating')).not.toHaveFocus();
        fireEvent.click(screen.getByTestId('toggle'));
        await flushMicrotasks();
        await waitFor(() => {
          expect(screen.getByTestId('floating')).toHaveFocus();
        });
      });

      test('when false', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);
          const [disabled, setDisabled] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const click = useClick(context.rootStore);

          const { getReferenceProps, getFloatingProps } = useTestInteractions([click]);

          return (
            <>
              <button data-testid="reference" ref={refs.setReference} {...getReferenceProps()} />
              <button data-testid="toggle" onClick={() => setDisabled((v) => !v)} />
              {isOpen && (
                <FloatingFocusManager store={context.rootStore} disabled={disabled}>
                  <div ref={refs.setFloating} data-testid="floating" {...getFloatingProps()} />
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();
        expect(screen.getByTestId('floating')).toHaveFocus();
      });

      test('supports keepMounted behavior', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const click = useClick(context.rootStore);
          const dismiss = useDismiss(context.rootStore);

          const { getReferenceProps, getFloatingProps } = useTestInteractions([click, dismiss]);

          return (
            <>
              <button data-testid="reference" ref={refs.setReference} {...getReferenceProps()} />
              <FloatingFocusManager store={context.rootStore} disabled={!isOpen} modal={false}>
                <div ref={refs.setFloating} data-testid="floating" {...getFloatingProps()}>
                  <button data-testid="child" />
                </div>
              </FloatingFocusManager>
              <button data-testid="after" />
            </>
          );
        }

        render(<App />);

        await flushMicrotasks();

        expect(screen.getByTestId('floating')).not.toHaveFocus();

        fireEvent.click(screen.getByTestId('reference'));

        await flushMicrotasks();

        await waitFor(() => {
          expect(screen.getByTestId('child')).toHaveFocus();
        });

        await userEvent.tab();

        expect(screen.getByTestId('after')).toHaveFocus();

        await userEvent.tab({ shift: true });

        fireEvent.click(screen.getByTestId('reference'));

        expect(screen.getByTestId('child')).toHaveFocus();

        await userEvent.keyboard('{Escape}');

        expect(screen.getByTestId('reference')).toHaveFocus();
      });

      test('treats a returnFocus resolver returning true as explicit', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);
          const { refs, context } = useFloating({ open: isOpen, onOpenChange: setIsOpen });

          return (
            <React.Fragment>
              <button
                data-testid="reference"
                ref={refs.setReference}
                onClick={() => setIsOpen(true)}
              />
              <button data-testid="close" onClick={() => setIsOpen(false)} />
              {isOpen && (
                <FloatingFocusManager store={context.rootStore} returnFocus={() => true}>
                  <div ref={refs.setFloating}>
                    <button data-testid="child" />
                  </div>
                </FloatingFocusManager>
              )}
            </React.Fragment>
          );
        }

        render(<App />);

        await userEvent.click(screen.getByTestId('reference'));
        await waitFor(() => {
          expect(screen.getByTestId('child')).toHaveFocus();
        });

        await userEvent.click(screen.getByTestId('close'));

        await waitFor(() => {
          expect(screen.getByTestId('reference')).toHaveFocus();
        });
      });

      test('uses the latest explicitReturnFocus value without moving focus while open', async () => {
        function App(props: { explicitReturnFocus: boolean }) {
          const [isOpen, setIsOpen] = React.useState(false);
          const { refs, context } = useFloating({ open: isOpen, onOpenChange: setIsOpen });

          return (
            <React.Fragment>
              <button
                data-testid="reference"
                ref={refs.setReference}
                onClick={() => setIsOpen(true)}
              />
              <button data-testid="close" onClick={() => setIsOpen(false)} />
              {isOpen && (
                <FloatingFocusManager
                  store={context.rootStore}
                  explicitReturnFocus={props.explicitReturnFocus}
                  modal={false}
                >
                  <div ref={refs.setFloating}>
                    <button data-testid="child" />
                  </div>
                </FloatingFocusManager>
              )}
            </React.Fragment>
          );
        }

        const { rerender } = render(<App explicitReturnFocus />);

        await userEvent.click(screen.getByTestId('reference'));
        await waitFor(() => {
          expect(screen.getByTestId('child')).toHaveFocus();
        });

        rerender(<App explicitReturnFocus={false} />);
        expect(screen.getByTestId('child')).toHaveFocus();

        const close = screen.getByTestId('close');
        await userEvent.click(close);
        expect(close).toHaveFocus();
      });

      test('resets close modality between keep-mounted open sessions', async () => {
        const finalFocus = vi.fn((_closeType: InteractionType) => true);

        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const click = useClick(context.rootStore);
          const dismiss = useDismiss(context.rootStore);
          const { getReferenceProps, getFloatingProps } = useTestInteractions([click, dismiss]);

          return (
            <>
              <button data-testid="reference" ref={refs.setReference} {...getReferenceProps()} />
              <button data-testid="controlled-open" onClick={() => setIsOpen(true)} />
              <button data-testid="controlled-close" onClick={() => setIsOpen(false)} />
              <FloatingPortal>
                <FloatingFocusManager
                  store={context.rootStore}
                  disabled={!isOpen}
                  returnFocus={finalFocus}
                >
                  <div ref={refs.setFloating} {...getFloatingProps()}>
                    <button data-testid="child" />
                  </div>
                </FloatingFocusManager>
              </FloatingPortal>
            </>
          );
        }

        render(<App />);

        const reference = screen.getByTestId('reference');
        const focusSpy = vi.spyOn(reference, 'focus');

        try {
          await userEvent.click(reference);
          await waitFor(() => {
            expect(screen.getByTestId('child')).toHaveFocus();
          });

          await userEvent.keyboard('{Escape}');
          await waitFor(() => {
            expect(focusSpy).toHaveBeenCalledWith({
              preventScroll: true,
              focusVisible: true,
            });
          });
          expect(finalFocus).toHaveBeenLastCalledWith('keyboard');

          focusSpy.mockClear();

          await userEvent.click(reference);
          await waitFor(() => {
            expect(screen.getByTestId('child')).toHaveFocus();
          });

          fireEvent.click(screen.getByTestId('controlled-close'));

          await waitFor(() => {
            expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
          });
          expect(focusSpy).not.toHaveBeenCalledWith(
            expect.objectContaining({ focusVisible: true }),
          );
          expect(finalFocus).toHaveBeenLastCalledWith('');

          focusSpy.mockClear();
          finalFocus.mockClear();

          fireEvent.click(screen.getByTestId('controlled-open'));
          await waitFor(() => {
            expect(screen.getByTestId('child')).toHaveFocus();
          });

          fireEvent.pointerDown(reference, { pointerType: 'mouse' });
          fireEvent.click(screen.getByTestId('controlled-close'));

          await waitFor(() => {
            expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
          });
          expect(focusSpy).not.toHaveBeenCalledWith(
            expect.objectContaining({ focusVisible: true }),
          );
          expect(finalFocus).toHaveBeenCalledWith('');

          focusSpy.mockClear();
          finalFocus.mockClear();

          fireEvent.click(screen.getByTestId('controlled-open'));
          await waitFor(() => {
            expect(screen.getByTestId('child')).toHaveFocus();
          });

          fireEvent.click(reference, { detail: 0 });

          await waitFor(() => {
            expect(focusSpy).toHaveBeenCalledWith({
              preventScroll: true,
              focusVisible: true,
            });
          });
          expect(finalFocus).toHaveBeenCalledWith('keyboard');
        } finally {
          focusSpy.mockRestore();
        }
      });

      test.each<{
        name: string;
        pointerType: string | null;
        detail: number;
        expected: InteractionType;
      }>([
        {
          name: 'zero detail after a mouse pointerdown',
          pointerType: 'mouse',
          detail: 0,
          expected: 'keyboard',
        },
        {
          name: 'nonzero detail after a touch pointerdown',
          pointerType: 'touch',
          detail: 1,
          expected: 'touch',
        },
        {
          name: 'nonzero detail after a pen pointerdown',
          pointerType: 'pen',
          detail: 1,
          expected: 'pen',
        },
        {
          name: 'nonzero detail without a pointerdown',
          pointerType: null,
          detail: 1,
          expected: 'mouse',
        },
      ])(
        'classifies a click with an empty pointerType: $name',
        async ({ pointerType, detail, expected }) => {
          const finalFocus = vi.fn((_closeType: InteractionType) => true);

          function App() {
            const [isOpen, setIsOpen] = React.useState(true);

            const { refs, context } = useFloating({
              open: isOpen,
              onOpenChange: setIsOpen,
            });

            const click = useClick(context.rootStore);
            const { getReferenceProps, getFloatingProps } = useTestInteractions([click]);

            return (
              <>
                <button data-testid="reference" ref={refs.setReference} {...getReferenceProps()} />
                <FloatingPortal>
                  {isOpen && (
                    <FloatingFocusManager store={context.rootStore} returnFocus={finalFocus}>
                      <div ref={refs.setFloating} {...getFloatingProps()}>
                        <button data-testid="child" />
                      </div>
                    </FloatingFocusManager>
                  )}
                </FloatingPortal>
              </>
            );
          }

          render(<App />);

          const reference = screen.getByTestId('reference');

          if (pointerType) {
            fireEvent.pointerDown(reference, { pointerType });
          }
          // Synthesized click shape: `PointerEvent` with an empty `pointerType`.
          fireEvent(
            reference,
            new PointerEvent('click', { bubbles: true, cancelable: true, detail, pointerType: '' }),
          );

          await waitFor(() => {
            expect(finalFocus).toHaveBeenCalledWith(expected);
          });
        },
      );

      test('preserves keyboard close modality when reopening before focus restoration', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);
          const [reopenOnClose, setReopenOnClose] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const click = useClick(context.rootStore);
          const dismiss = useDismiss(context.rootStore);
          const { getReferenceProps, getFloatingProps } = useTestInteractions([click, dismiss]);

          useIsoLayoutEffect(() => {
            if (!isOpen && reopenOnClose) {
              setReopenOnClose(false);
              setIsOpen(true);
            }
          }, [isOpen, reopenOnClose]);

          return (
            <>
              <span data-testid="open-state">{String(isOpen)}</span>
              <button data-testid="reference" ref={refs.setReference} {...getReferenceProps()} />
              <button data-testid="reopen-on-close" onClick={() => setReopenOnClose(true)} />
              <FloatingPortal>
                <FloatingFocusManager store={context.rootStore} disabled={!isOpen}>
                  <div ref={refs.setFloating} {...getFloatingProps()}>
                    <button data-testid="child" />
                  </div>
                </FloatingFocusManager>
              </FloatingPortal>
            </>
          );
        }

        render(<App />);

        const reference = screen.getByTestId('reference');
        const focusSpy = vi.spyOn(reference, 'focus');

        try {
          await userEvent.click(reference);
          await waitFor(() => {
            expect(screen.getByTestId('child')).toHaveFocus();
          });

          fireEvent.click(screen.getByTestId('reopen-on-close'));
          await userEvent.keyboard('{Escape}');

          await waitFor(() => {
            expect(focusSpy).toHaveBeenCalledWith({
              preventScroll: true,
              focusVisible: true,
            });
          });
          expect(screen.getByTestId('open-state')).toHaveTextContent('true');
        } finally {
          focusSpy.mockRestore();
        }
      });

      test('clears outside pointer state between keep-mounted open sessions', async () => {
        let readInsideReactTree: () => boolean | undefined = () => false;

        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          readInsideReactTree = () => context.rootStore.context.insideReactTree;

          const click = useClick(context.rootStore);
          const dismiss = useDismiss(context.rootStore);

          const { getReferenceProps, getFloatingProps } = useTestInteractions([click, dismiss]);

          return (
            <>
              <span data-testid="open-state">{String(isOpen)}</span>
              <button data-testid="before" />
              <button data-testid="reference" ref={refs.setReference} {...getReferenceProps()} />
              <FloatingPortal>
                <FloatingFocusManager store={context.rootStore} disabled={!isOpen} modal={false}>
                  <div ref={refs.setFloating} data-testid="floating" {...getFloatingProps()}>
                    <button data-testid="child" />
                  </div>
                </FloatingFocusManager>
              </FloatingPortal>
              <button data-testid="after" />
            </>
          );
        }

        render(<App />);

        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        await waitFor(() => {
          expect(screen.getByTestId('child')).toHaveFocus();
        });

        fireEvent.pointerDown(screen.getByTestId('after'));
        await flushMicrotasks();

        expect(screen.getByTestId('open-state')).toHaveTextContent('false');

        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        await waitFor(() => {
          expect(screen.getByTestId('child')).toHaveFocus();
        });

        fireEvent.focusOut(screen.getByTestId('child'), {
          relatedTarget: screen.getByTestId('after'),
        });

        expect(readInsideReactTree()).toBe(true);
      });
    });

    describe('non-modal + FloatingPortal', () => {
      test('focuses inside element, tabbing out focuses last document element', async () => {
        function App() {
          const [open, setOpen] = React.useState(false);
          const { refs, context } = useFloating({
            open,
            onOpenChange: setOpen,
          });

          return (
            <>
              <span tabIndex={0} data-testid="first" />
              <button
                data-testid="reference"
                ref={refs.setReference}
                onClick={() => setOpen(true)}
              />
              <FloatingPortal>
                {open && (
                  <FloatingFocusManager store={context.rootStore} modal={false}>
                    <div data-testid="floating" ref={refs.setFloating}>
                      <span tabIndex={0} data-testid="inside" />
                    </div>
                  </FloatingFocusManager>
                )}
              </FloatingPortal>
              <span tabIndex={0} data-testid="last" />
            </>
          );
        }

        render(<App />);

        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('inside')).toHaveFocus();

        await userEvent.tab();

        expect(screen.queryByTestId('floating')).not.toBeInTheDocument();
        expect(screen.getByTestId('last')).toHaveFocus();
      });

      test.each([
        { name: 'nextFocusableElement', shift: false, expected: 'last' },
        { name: 'previousFocusableElement', shift: true, expected: 'reference' },
      ])(
        'falls back to the outside focus guard when $name is an empty ref',
        async ({ name, shift, expected }) => {
          const emptyRef = { current: null };

          function App() {
            const [open, setOpen] = React.useState(false);
            const { refs, context } = useFloating({
              open,
              onOpenChange: setOpen,
            });

            return (
              <>
                <span tabIndex={0} data-testid="first" />
                <button
                  data-testid="reference"
                  ref={refs.setReference}
                  onClick={() => setOpen(true)}
                />
                <FloatingPortal>
                  {open && (
                    <FloatingFocusManager
                      store={context.rootStore}
                      modal={false}
                      {...{ [name]: emptyRef }}
                    >
                      <div data-testid="floating" ref={refs.setFloating}>
                        <span tabIndex={0} data-testid="inside" />
                      </div>
                    </FloatingFocusManager>
                  )}
                </FloatingPortal>
                <span tabIndex={0} data-testid="last" />
              </>
            );
          }

          render(<App />);

          await userEvent.click(screen.getByTestId('reference'));
          await flushMicrotasks();

          expect(screen.getByTestId('inside')).toHaveFocus();

          await userEvent.tab({ shift });

          expect(screen.getByTestId(expected)).toHaveFocus();
        },
      );

      test('does not mark reference siblings due to outside focus guards', async () => {
        function App() {
          const [open, setOpen] = React.useState(false);
          const { refs, context } = useFloating({
            open,
            onOpenChange: setOpen,
          });

          return (
            <>
              <div data-testid="reference-wrapper">
                <button
                  data-testid="reference"
                  ref={refs.setReference}
                  onClick={() => setOpen(true)}
                />
                <span data-testid="reference-sibling-1" />
                <span data-testid="reference-sibling-2" />
              </div>
              <FloatingPortal>
                {open && (
                  <FloatingFocusManager store={context.rootStore} modal={false}>
                    <div data-testid="floating" ref={refs.setFloating}>
                      <span tabIndex={0} data-testid="inside" />
                    </div>
                  </FloatingFocusManager>
                )}
              </FloatingPortal>
            </>
          );
        }

        render(<App />);

        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('floating')).toBeInTheDocument();
        expect(screen.getByTestId('reference')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('reference-sibling-1')).not.toHaveAttribute('data-base-ui-inert');
        expect(screen.getByTestId('reference-sibling-2')).not.toHaveAttribute('data-base-ui-inert');
      });

      test('renders the aria-owns owner without changing regular reference semantics', async () => {
        function App() {
          const [open, setOpen] = React.useState(false);
          const { refs, context } = useFloating({
            open,
            onOpenChange: setOpen,
          });

          return (
            <>
              <button
                data-testid="reference"
                ref={refs.setReference}
                onClick={() => setOpen(true)}
              />
              <FloatingPortal>
                {open && (
                  <FloatingFocusManager store={context.rootStore} modal={false}>
                    <div data-testid="floating" ref={refs.setFloating}>
                      <span tabIndex={0} data-testid="inside" />
                    </div>
                  </FloatingFocusManager>
                )}
              </FloatingPortal>
            </>
          );
        }

        render(<App />);

        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        const reference = screen.getByTestId('reference');
        const portalNode = screen.getByTestId('floating').closest('[data-base-ui-portal]');
        const portalNodeId = portalNode?.id ?? '';
        const owner = portalNode?.ownerDocument.querySelector('span[aria-owns]');

        expect(portalNodeId).not.toBe('');
        expect(owner).not.toHaveAttribute('role');
        expect(owner).toHaveAttribute('aria-owns', portalNodeId);
        expect(reference).not.toHaveAttribute('aria-owns');
      });

      test('supports setting the aria-owns owner role explicitly', async () => {
        function App() {
          const [open, setOpen] = React.useState(false);
          const { refs, context } = useFloating({
            open,
            onOpenChange: setOpen,
          });

          return (
            <>
              <button
                data-testid="reference"
                ref={refs.setReference}
                onClick={() => setOpen(true)}
              />
              <FloatingPortal portalOwnerRole="group">
                {open && (
                  <FloatingFocusManager store={context.rootStore} modal={false}>
                    <div data-testid="floating" ref={refs.setFloating}>
                      <span tabIndex={0} data-testid="inside" />
                    </div>
                  </FloatingFocusManager>
                )}
              </FloatingPortal>
            </>
          );
        }

        render(<App />);

        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        const portalNode = screen.getByTestId('floating').closest('[data-base-ui-portal]');
        const owner = portalNode?.ownerDocument.querySelector('span[aria-owns]');

        expect(portalNode).not.toBe(null);
        expect(owner).toHaveAttribute('role', 'group');
      });

      test('shift+tab', async () => {
        function App() {
          const [open, setOpen] = React.useState(false);
          const { refs, context } = useFloating({
            open,
            onOpenChange: setOpen,
          });

          return (
            <>
              <span tabIndex={0} data-testid="first" />
              <button
                data-testid="reference"
                ref={refs.setReference}
                onClick={() => setOpen(true)}
              />
              <FloatingPortal>
                {open && (
                  <FloatingFocusManager store={context.rootStore} modal={false}>
                    <div data-testid="floating" ref={refs.setFloating}>
                      <span tabIndex={0} data-testid="inside" />
                    </div>
                  </FloatingFocusManager>
                )}
              </FloatingPortal>
              <span tabIndex={0} data-testid="last" />
            </>
          );
        }

        render(<App />);

        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        await userEvent.tab({ shift: true });

        expect(screen.getByTestId('floating')).toBeInTheDocument();

        await userEvent.tab({ shift: true });

        expect(screen.queryByTestId('floating')).not.toBeInTheDocument();
      });
    });

    describe('Navigation', () => {
      test('does not focus reference when hovering it', async () => {
        render(<Navigation />);
        await userEvent.hover(screen.getByText('Product'));
        await userEvent.unhover(screen.getByText('Product'));
        expect(screen.getByText('Product')).not.toHaveFocus();
      });

      test('returns focus to reference when floating element was opened by hover but is closed by esc key', async () => {
        render(<Navigation />);
        await userEvent.hover(screen.getByText('Product'));
        await flushMicrotasks();
        await userEvent.keyboard('{Escape}');
        expect(screen.getByText('Product')).toHaveFocus();
      });

      test('returns focus to reference when floating element was opened by hover but is closed by an explicit close button', async () => {
        render(<Navigation />);
        await userEvent.hover(screen.getByText('Product'));
        await flushMicrotasks();
        await userEvent.click(screen.getByText('Close').parentElement!);
        await userEvent.keyboard('{Tab}');
        expect(screen.getByText('Close')).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        expect(screen.getByText('Product')).toHaveFocus();
      });

      test('does not re-open after closing via escape key', async () => {
        render(<Navigation />);
        await userEvent.hover(screen.getByText('Product'));
        await userEvent.keyboard('{Escape}');
        expect(screen.queryByText('Link 1')).not.toBeInTheDocument();
      });

      test('closes when unhovering floating element even when focus is inside it', async () => {
        render(<Navigation />);
        await userEvent.hover(screen.getByText('Product'));
        await userEvent.click(screen.getByTestId('subnavigation'));
        await userEvent.unhover(screen.getByTestId('subnavigation'));
        await userEvent.hover(screen.getByText('Product'));
        await userEvent.unhover(screen.getByText('Product'));
        expect(screen.queryByTestId('subnavigation')).not.toBeInTheDocument();
      });
    });
  });

  describe('prop: closeOnFocusOut', () => {
    // The floating element stays mounted after it closes, as a popup does during its exit
    // animation or after `preventUnmountOnClose()`.
    function KeptMountedApp(props: { onOpenChange: (open: boolean, reason: string) => void }) {
      const [open, setOpen] = React.useState(true);
      const { refs, context } = useFloating({
        open,
        onOpenChange(nextOpen, eventDetails) {
          props.onOpenChange(nextOpen, eventDetails.reason);
          setOpen(nextOpen);
        },
      });

      return (
        <>
          <FloatingFocusManager
            store={context.rootStore}
            modal={false}
            initialFocus={false}
            closeOnFocusOut
          >
            <div
              role="dialog"
              ref={refs.setFloating}
              data-testid="floating"
              data-open={String(open)}
            />
          </FloatingFocusManager>
          <button data-testid="close" onClick={() => setOpen(false)}>
            close
          </button>
          <button data-testid="reference" ref={refs.setReference} />
          <button data-testid="last" />
        </>
      );
    }

    test.each([
      {
        name: 'closes the floating element while it is open',
        closeFirst: false,
        expectedCalls: [[false, 'focus-out']],
      },
      {
        name: 'does not close again a floating element that already closed',
        closeFirst: true,
        expectedCalls: [],
      },
    ])('focus leaving the reference $name', async ({ closeFirst, expectedCalls }) => {
      const handleOpenChange = vi.fn();
      render(<KeptMountedApp onOpenChange={handleOpenChange} />);

      if (closeFirst) {
        fireEvent.click(screen.getByTestId('close'));
      }
      expect(screen.getByTestId('floating')).toHaveAttribute('data-open', String(!closeFirst));

      act(() => screen.getByTestId('reference').focus());
      await userEvent.tab();
      await flushMicrotasks();

      expect(screen.getByTestId('last')).toHaveFocus();
      expect(handleOpenChange.mock.calls).toEqual(expectedCalls);
    });
  });

  describe('held keys', () => {
    function HeldKeyApp(props: { onAction: () => void; onOther?: () => void }) {
      const { onAction, onOther } = props;
      const [open, setOpen] = React.useState(false);
      const otherRef = React.useRef<HTMLButtonElement>(null);
      const { refs, context } = useFloating({ open, onOpenChange: setOpen });

      return (
        <React.Fragment>
          <button data-testid="reference" ref={refs.setReference} onClick={() => setOpen(!open)} />
          {open && (
            <FloatingFocusManager store={context.rootStore}>
              <div ref={refs.setFloating}>
                <button
                  data-testid="action"
                  onClick={() => {
                    onAction();
                    otherRef.current?.focus();
                  }}
                />
                <button data-testid="other" ref={otherRef} onClick={onOther} />
              </div>
            </FloatingFocusManager>
          )}
        </React.Fragment>
      );
    }

    test('ignores auto-repeats of a key pressed before the floating element opened', async () => {
      const onAction = vi.fn();
      render(<HeldKeyApp onAction={onAction} />);

      await act(async () => screen.getByTestId('reference').focus());
      await userEvent.keyboard('{Enter>4}');

      expect(screen.getByTestId('action')).toHaveFocus();
      expect(onAction).not.toHaveBeenCalled();
    });

    test('ignores auto-repeats after a key moves focus within the floating element', async () => {
      const onAction = vi.fn();
      const onOther = vi.fn();
      render(<HeldKeyApp onAction={onAction} onOther={onOther} />);

      fireEvent.click(screen.getByTestId('reference'));
      await flushMicrotasks();
      expect(screen.getByTestId('action')).toHaveFocus();

      await userEvent.keyboard('{Enter>4}');

      expect(screen.getByTestId('other')).toHaveFocus();
      expect(onAction).toHaveBeenCalledTimes(1);
      expect(onOther).not.toHaveBeenCalled();
    });

    test.each([
      { name: 'Enter', key: 'Enter' },
      { name: 'Space', key: ' ' },
    ])(
      'cancels $name auto-repeats that land on an element focused after the press',
      async ({ key }) => {
        render(<HeldKeyApp onAction={() => {}} />);

        fireEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();
        const action = screen.getByTestId('action');
        const other = screen.getByTestId('other');
        await act(async () => other.focus());

        fireEvent.keyDown(other, { key });
        expect(fireEvent.keyDown(other, { key, repeat: true })).toBe(true);

        await act(async () => action.focus());

        expect(fireEvent.keyDown(action, { key, repeat: true })).toBe(false);
      },
    );

    test('ignores Enter repeats after focus moves within a shadow root', async () => {
      render(<App />);
      fireEvent.click(screen.getByTestId('reference'));
      await flushMicrotasks();

      const host = document.createElement('div');
      screen.getByTestId('floating').appendChild(host);
      const root = host.attachShadow({ mode: 'open' });
      const first = root.appendChild(document.createElement('button'));
      const second = root.appendChild(document.createElement('button'));

      function press(button: HTMLElement, repeat = false) {
        return button.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Enter',
            repeat,
            bubbles: true,
            composed: true,
            cancelable: true,
          }),
        );
      }

      await act(async () => first.focus());
      expect(press(first)).toBe(true);
      expect(press(first, true)).toBe(true);
      await act(async () => second.focus());
      expect(root.activeElement).toBe(second);
      expect(press(second, true)).toBe(false);
    });

    test('keeps a held key repeating after another key is pressed', async () => {
      render(<HeldKeyApp onAction={() => {}} />);

      fireEvent.click(screen.getByTestId('reference'));
      await flushMicrotasks();
      const other = screen.getByTestId('other');
      await act(async () => other.focus());

      fireEvent.keyDown(other, { key: ' ' });
      fireEvent.keyDown(other, { key: 'Shift' });
      fireEvent.keyUp(other, { key: 'Shift' });

      expect(fireEvent.keyDown(other, { key: ' ', repeat: true })).toBe(true);
    });

    test('lets a key auto-repeat on the element it was pressed on', async () => {
      const onOther = vi.fn();
      render(<HeldKeyApp onAction={() => {}} onOther={onOther} />);

      fireEvent.click(screen.getByTestId('reference'));
      await flushMicrotasks();
      await act(async () => screen.getByTestId('other').focus());

      await userEvent.keyboard('{Enter>3}');

      expect(onOther).toHaveBeenCalledTimes(3);
    });
  });

  describe('prop: restoreFocus', () => {
    function App({ restoreFocus = true }: { restoreFocus?: boolean | 'popup' }) {
      const [isOpen, setIsOpen] = React.useState(false);
      const [removed, setRemoved] = React.useState(false);
      const twoRef = React.useRef<HTMLButtonElement | null>(null);

      const { refs, context } = useFloating({
        open: isOpen,
        onOpenChange: setIsOpen,
      });

      const click = useClick(context.rootStore);
      const { getReferenceProps, getFloatingProps } = useTestInteractions([click]);

      return (
        <>
          <button onClick={() => setRemoved(true)}>remove</button>
          <button ref={refs.setReference} {...getReferenceProps()} data-testid="reference" />
          {isOpen && (
            <FloatingFocusManager
              store={context.rootStore}
              restoreFocus={restoreFocus}
              initialFocus={twoRef}
            >
              <div ref={refs.setFloating} {...getFloatingProps()} data-testid="floating">
                <button>one</button>
                {!removed && <button ref={twoRef}>two</button>}
                <button>three</button>
              </div>
            </FloatingFocusManager>
          )}
        </>
      );
    }

    test.skipIf(isJSDOM)(
      'true: restores focus to nearest tabbable element if currently focused element is removed',
      async () => {
        render(<App />);

        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        const two = screen.getByRole('button', { name: 'two' });
        const three = screen.getByRole('button', { name: 'three' });
        const remove = screen.getByText('remove');

        expect(two).toHaveFocus();

        fireEvent.click(remove);

        await waitFor(() => {
          expect(three).toHaveFocus();
        });
      },
    );

    test.skipIf(isJSDOM)(
      'false: does not restore focus to nearest tabbable element if currently focused element is removed',
      async () => {
        render(<App restoreFocus={false} />);

        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        const two = screen.getByRole('button', { name: 'two' });
        const remove = screen.getByText('remove');

        expect(two).toHaveFocus();

        fireEvent.click(remove);
        await flushMicrotasks();

        await waitFor(() => {
          expect(document.body).toHaveFocus();
        });
      },
    );

    // Holds animation frames until the test runs them, so that focus can move in between.
    function holdAnimationFrames() {
      const frames: FrameRequestCallback[] = [];
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
        frames.push(callback);
        return frames.length;
      });
      return () => {
        frames.splice(0).forEach((callback) => callback(performance.now()));
      };
    }

    test.skipIf(isJSDOM)(
      'popup: keeps focus that moved elsewhere before the deferred re-focus',
      async () => {
        render(<App restoreFocus="popup" />);

        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        const two = screen.getByRole('button', { name: 'two' });
        const three = screen.getByRole('button', { name: 'three' });

        expect(two).toHaveFocus();

        const runAnimationFrames = holdAnimationFrames();
        fireEvent.click(screen.getByText('remove'));
        await flushMicrotasks();
        expect(screen.getByTestId('floating')).toHaveFocus();

        // the app moves focus before the next frame
        three.focus();
        runAnimationFrames();

        expect(three).toHaveFocus();
      },
    );

    test.skipIf(isJSDOM)(
      'popup: re-focuses the popup when focus is still lost on the next frame',
      async () => {
        render(<App restoreFocus="popup" />);

        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByRole('button', { name: 'two' })).toHaveFocus();

        const runAnimationFrames = holdAnimationFrames();
        fireEvent.click(screen.getByText('remove'));
        await flushMicrotasks();
        const floating = screen.getByTestId('floating');
        expect(floating).toHaveFocus();

        // focus is lost again before the next frame
        floating.blur();
        expect(document.body).toHaveFocus();
        runAnimationFrames();

        expect(floating).toHaveFocus();
      },
    );

    test('restores focus to the nearest tabbable element when the focused element becomes hidden', async () => {
      render(<App />);

      await userEvent.click(screen.getByTestId('reference'));
      await flushMicrotasks();

      const two = screen.getByRole('button', { name: 'two' });
      const three = screen.getByRole('button', { name: 'three' });

      expect(two).toHaveFocus();

      document.body.tabIndex = -1;
      two.style.visibility = 'hidden';
      document.body.focus();

      await waitFor(() => {
        expect(three).toHaveFocus();
      });
    });
  });

  describe.skipIf(!isJSDOM)(
    'JSDOM-only coverage: combobox, focus return, hover and tabIndex scenarios',
    () => {
      test('trapped combobox prevents focus moving outside floating element', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, floatingStyles, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const role = React.useMemo(
            () => ({
              reference: {
                'aria-expanded': isOpen,
                'aria-controls': isOpen ? 'floating' : undefined,
              },
              floating: {
                id: 'floating',
                role: 'listbox' as const,
              },
            }),
            [isOpen],
          );
          const dismiss = useDismiss(context.rootStore);
          const click = useClick(context.rootStore);

          const { getReferenceProps, getFloatingProps } = useTestInteractions([
            role,
            dismiss,
            click,
          ]);

          return (
            <div className="App">
              <input
                ref={refs.setReference}
                {...getReferenceProps()}
                data-testid="input"
                role="combobox"
              />
              {isOpen && (
                <FloatingFocusManager store={context.rootStore}>
                  <div ref={refs.setFloating} style={floatingStyles} {...getFloatingProps()}>
                    <button>one</button>
                    <button>two</button>
                  </div>
                </FloatingFocusManager>
              )}
            </div>
          );
        }

        render(<App />);
        await userEvent.click(screen.getByTestId('input'));
        await flushMicrotasks();
        expect(screen.getByTestId('input')).not.toHaveFocus();
        expect(screen.getByRole('button', { name: 'one' })).toHaveFocus();
        await userEvent.tab();
        expect(screen.getByRole('button', { name: 'two' })).toHaveFocus();
        await userEvent.tab();
        expect(screen.getByRole('button', { name: 'one' })).toHaveFocus();
        await flushMicrotasks();
      });

      test('untrapped combobox creates non-modal focus management', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, floatingStyles, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const role = React.useMemo(
            () => ({
              reference: {
                'aria-expanded': isOpen,
                'aria-controls': isOpen ? 'floating' : undefined,
              },
              floating: {
                id: 'floating',
                role: 'listbox' as const,
              },
            }),
            [isOpen],
          );
          const dismiss = useDismiss(context.rootStore);
          const click = useClick(context.rootStore);

          const { getReferenceProps, getFloatingProps } = useTestInteractions([
            role,
            dismiss,
            click,
          ]);

          return (
            <>
              <input
                ref={refs.setReference}
                {...getReferenceProps()}
                data-testid="input"
                role="combobox"
              />
              {isOpen && (
                <FloatingPortal>
                  <FloatingFocusManager
                    store={context.rootStore}
                    initialFocus={false}
                    modal={false}
                  >
                    <div ref={refs.setFloating} style={floatingStyles} {...getFloatingProps()}>
                      <button>one</button>
                      <button>two</button>
                    </div>
                  </FloatingFocusManager>
                </FloatingPortal>
              )}
              <button>outside</button>
            </>
          );
        }

        render(<App />);
        await userEvent.click(screen.getByTestId('input'));
        await flushMicrotasks();
        expect(screen.getByTestId('input')).toHaveFocus();
        await userEvent.tab();
        expect(screen.getByRole('button', { name: 'one' })).toHaveFocus();
        await userEvent.tab({ shift: true });
        expect(screen.getByTestId('input')).toHaveFocus();
      });

      test('returns focus to last connected element', async () => {
        function Drawer({
          open,
          onOpenChange,
        }: {
          open: boolean;
          onOpenChange: (open: boolean) => void;
        }) {
          const { refs, context } = useFloating({ open, onOpenChange });
          const dismiss = useDismiss(context.rootStore);
          const { getFloatingProps } = useTestInteractions([dismiss]);

          return (
            <FloatingFocusManager store={context.rootStore}>
              <div ref={refs.setFloating} {...getFloatingProps()}>
                <button data-testid="child-reference" />
              </div>
            </FloatingFocusManager>
          );
        }

        function Parent() {
          const [isOpen, setIsOpen] = React.useState(false);
          const [isDrawerOpen, setIsDrawerOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const dismiss = useDismiss(context.rootStore);
          const click = useClick(context.rootStore);

          const { getReferenceProps, getFloatingProps } = useTestInteractions([click, dismiss]);

          return (
            <>
              <button
                ref={refs.setReference}
                data-testid="parent-reference"
                {...getReferenceProps()}
              />
              {isOpen && (
                <FloatingFocusManager store={context.rootStore}>
                  <div ref={refs.setFloating} {...getFloatingProps()}>
                    Parent Floating
                    <button
                      data-testid="parent-floating-reference"
                      onClick={() => {
                        setIsDrawerOpen(true);
                        setIsOpen(false);
                      }}
                    />
                  </div>
                </FloatingFocusManager>
              )}
              {isDrawerOpen && <Drawer open={isDrawerOpen} onOpenChange={setIsDrawerOpen} />}
            </>
          );
        }

        render(<Parent />);
        await userEvent.click(screen.getByTestId('parent-reference'));
        await flushMicrotasks();
        expect(screen.getByTestId('parent-floating-reference')).toHaveFocus();
        await userEvent.click(screen.getByTestId('parent-floating-reference'));
        await flushMicrotasks();
        expect(screen.getByTestId('child-reference')).toHaveFocus();
        await userEvent.keyboard('{Escape}');
        expect(screen.getByTestId('parent-reference')).toHaveFocus();
      });

      test('focus is placed on element with floating props when floating element is a wrapper', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const role = React.useMemo(
            () => ({
              reference: {
                'aria-haspopup': 'dialog' as const,
                'aria-expanded': isOpen,
                'aria-controls': isOpen ? 'floating' : undefined,
              },
              floating: {
                id: 'floating',
                role: 'dialog' as const,
              },
            }),
            [isOpen],
          );

          const { getReferenceProps, getFloatingProps } = useTestInteractions([role]);

          return (
            <>
              <button
                ref={refs.setReference}
                {...getReferenceProps({
                  onClick: () => setIsOpen((v) => !v),
                })}
              />
              {isOpen && (
                <FloatingFocusManager store={context.rootStore}>
                  <div ref={refs.setFloating} data-testid="outer">
                    <div {...getFloatingProps()} data-testid="inner" />
                  </div>
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);

        await userEvent.click(screen.getByRole('button'));
        await flushMicrotasks();

        expect(screen.getByTestId('inner')).toHaveFocus();
      });

      test('floating element closes upon tabbing out of modal combobox', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const click = useClick(context.rootStore);

          const { getReferenceProps, getFloatingProps } = useTestInteractions([click]);

          return (
            <>
              <input
                ref={refs.setReference}
                {...getReferenceProps()}
                data-testid="input"
                role="combobox"
              />
              {isOpen && (
                <FloatingFocusManager store={context.rootStore} initialFocus={false}>
                  <div ref={refs.setFloating} {...getFloatingProps()} data-testid="floating">
                    <button tabIndex={-1}>one</button>
                  </div>
                </FloatingFocusManager>
              )}
              <button data-testid="after" />
            </>
          );
        }

        render(<App />);
        await userEvent.click(screen.getByTestId('input'));
        await flushMicrotasks();
        expect(screen.getByTestId('input')).toHaveFocus();
        await userEvent.tab();
        await flushMicrotasks();
        expect(screen.getByTestId('after')).toHaveFocus();
      });

      test('untrapped typeable combobox closes on second tab sequence (click -> tab -> click -> tab)', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const click = useClick(context.rootStore);
          const { getReferenceProps, getFloatingProps } = useTestInteractions([click]);

          return (
            <>
              <input
                ref={refs.setReference}
                {...getReferenceProps()}
                data-testid="input"
                role="combobox"
              />
              {isOpen && (
                <FloatingFocusManager store={context.rootStore} initialFocus={false} modal>
                  <div ref={refs.setFloating} {...getFloatingProps()} data-testid="floating">
                    <button tabIndex={-1}>one</button>
                  </div>
                </FloatingFocusManager>
              )}
              <button data-testid="after" />
            </>
          );
        }

        render(<App />);

        await userEvent.click(screen.getByTestId('input'));
        await flushMicrotasks();

        expect(screen.getByTestId('input')).toHaveFocus();

        await userEvent.tab();
        await flushMicrotasks();

        expect(screen.getByTestId('after')).toHaveFocus();
        expect(screen.queryByTestId('floating')).not.toBeInTheDocument();

        await userEvent.click(screen.getByTestId('input'));
        await flushMicrotasks();

        expect(screen.getByTestId('input')).toHaveFocus();

        await userEvent.tab();
        await flushMicrotasks();

        expect(screen.getByTestId('after')).toHaveFocus();
        expect(screen.queryByTestId('floating')).not.toBeInTheDocument();
      });

      test('focus does not return to reference when floating element is triggered by hover', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const hoverReferenceProps = useHoverTriggerInteraction(context.rootStore, {
            triggerElementRef: refs.domReference,
          });
          useHoverPopupInteraction(context.rootStore);

          const { getReferenceProps, getFloatingProps } = useTestInteractions([
            { reference: hoverReferenceProps },
          ]);

          return (
            <>
              <button ref={refs.setReference} {...getReferenceProps()} data-testid="reference" />
              {isOpen && (
                <FloatingFocusManager store={context.rootStore}>
                  <div ref={refs.setFloating} {...getFloatingProps()} data-testid="floating" />
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);

        const reference = screen.getByTestId('reference');

        act(() => reference.focus());

        await userEvent.hover(reference);
        await flushMicrotasks();

        expect(screen.getByTestId('floating')).toHaveFocus();

        await userEvent.unhover(screen.getByTestId('floating'));

        expect(screen.queryByTestId('floating')).toBe(null);
        expect(screen.getByTestId('reference')).not.toHaveFocus();
      });

      test('uses aria-hidden instead of inert on outside nodes if opened with hover and modal=true', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const hoverReferenceProps = useHoverTriggerInteraction(context.rootStore, {
            triggerElementRef: refs.domReference,
          });
          useHoverPopupInteraction(context.rootStore);

          const { getReferenceProps, getFloatingProps } = useTestInteractions([
            { reference: hoverReferenceProps },
          ]);

          return (
            <>
              <button ref={refs.setReference} {...getReferenceProps()} data-testid="reference" />
              {isOpen && (
                <FloatingFocusManager store={context.rootStore}>
                  <div ref={refs.setFloating} {...getFloatingProps()} data-testid="floating" />
                </FloatingFocusManager>
              )}
              <button>outside</button>
            </>
          );
        }

        render(<App />);

        await userEvent.hover(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByText('outside')).not.toHaveAttribute('inert');
        expect(screen.getByText('outside')).toHaveAttribute('aria-hidden', 'true');
      });

      test('floating element with no focusable elements and no listbox role gets tabIndex=0 when initialFocus is -1', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          return (
            <>
              <button
                data-testid="reference"
                ref={refs.setReference}
                onClick={() => setIsOpen(true)}
              />
              {isOpen && (
                <FloatingFocusManager store={context.rootStore} initialFocus={false} modal={false}>
                  <div ref={refs.setFloating} data-testid="floating" role="dialog" />
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);

        const reference = screen.getByTestId('reference');
        await userEvent.click(reference);
        await flushMicrotasks();
        fireEvent.focusOut(reference);
        await flushMicrotasks();

        expect(screen.getByTestId('floating')).toHaveAttribute('tabindex', '0');
      });

      test('floating element with managed tabIndex is downgraded once content becomes tabbable', async () => {
        function App({ hasTabbableContent = false }: { hasTabbableContent?: boolean }) {
          const { refs, context } = useFloating({
            open: true,
            onOpenChange() {},
          });

          return (
            <>
              <button data-testid="reference" ref={refs.setReference} />
              <FloatingFocusManager store={context.rootStore} initialFocus={false} modal={false}>
                <div ref={refs.setFloating} data-testid="floating" role="dialog">
                  {hasTabbableContent && <button data-testid="inside" />}
                </div>
              </FloatingFocusManager>
            </>
          );
        }

        const { rerender } = render(<App />);
        await flushMicrotasks();

        const reference = screen.getByTestId('reference');
        reference.focus();

        expect(screen.getByTestId('floating')).toHaveAttribute('tabindex', '0');
        expect(screen.getByTestId('floating')).toHaveAttribute('data-tabindex', '0');

        rerender(<App hasTabbableContent />);
        await flushMicrotasks();

        fireEvent.focusOut(reference, { relatedTarget: screen.getByTestId('inside') });
        await flushMicrotasks();

        expect(screen.getByTestId('floating')).toHaveAttribute('tabindex', '-1');
        expect(screen.getByTestId('floating')).toHaveAttribute('data-tabindex', '-1');
      });

      test('floating element with listbox role ignores tabIndex setting', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const click = useClick(context.rootStore);
          const { getReferenceProps, getFloatingProps } = useTestInteractions([click]);

          return (
            <>
              <button
                data-testid="reference"
                ref={refs.setReference}
                onClick={() => setIsOpen(true)}
                {...getReferenceProps()}
              >
                ref
              </button>
              {isOpen && (
                <FloatingFocusManager store={context.rootStore} initialFocus={false} modal={false}>
                  <div
                    ref={refs.setFloating}
                    role="listbox"
                    data-testid="floating"
                    {...getFloatingProps()}
                  >
                    floating
                  </div>
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);
        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('floating')).toHaveAttribute('tabindex', '-1');
      });

      test('handles manual tabindex on dialog floating element', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          return (
            <>
              <button
                data-testid="reference"
                ref={refs.setReference}
                onClick={() => setIsOpen(true)}
              />
              {isOpen && (
                <FloatingFocusManager store={context.rootStore} modal={false}>
                  <div ref={refs.setFloating} data-testid="floating" role="dialog" />
                </FloatingFocusManager>
              )}
            </>
          );
        }

        render(<App />);

        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('floating')).toHaveAttribute('tabindex', '0');
        await userEvent.tab({ shift: true });
        expect(screen.getByTestId('reference')).toHaveFocus();
        await userEvent.tab();
        expect(screen.getByTestId('floating')).toHaveFocus();
      });

      test('standard tabbing back and forth of a non-modal floating element', async () => {
        function App() {
          const [isOpen, setIsOpen] = React.useState(false);

          const { refs, context } = useFloating({
            open: isOpen,
            onOpenChange: setIsOpen,
          });

          const click = useClick(context.rootStore);
          const { getReferenceProps, getFloatingProps } = useTestInteractions([click]);

          return (
            <>
              <button data-testid="reference" ref={refs.setReference} {...getReferenceProps()} />
              {isOpen && (
                <FloatingPortal>
                  <FloatingFocusManager store={context.rootStore} modal={false}>
                    <div
                      ref={refs.setFloating}
                      data-testid="floating"
                      role="dialog"
                      {...getFloatingProps()}
                    >
                      <button data-testid="inner">inner</button>
                    </div>
                  </FloatingFocusManager>
                </FloatingPortal>
              )}
            </>
          );
        }
        render(<App />);

        await userEvent.click(screen.getByTestId('reference'));
        await flushMicrotasks();

        expect(screen.getByTestId('floating')).toHaveAttribute('tabindex', '-1');
        expect(screen.getByTestId('inner')).toHaveFocus();
        await userEvent.tab({ shift: true });
        expect(screen.getByTestId('reference')).toHaveFocus();
        await userEvent.tab();
        expect(screen.getByTestId('inner')).toHaveFocus();
      });
    },
  );
});
