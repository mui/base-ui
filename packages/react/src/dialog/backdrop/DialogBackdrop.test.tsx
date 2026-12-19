import { expect, describe, it } from 'vitest';
import * as React from 'react';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import { Dialog } from '@base-ui/react/dialog';
import { createRenderer, describeConformance, isJSDOM } from '#test-utils';
import { screen, waitFor } from '@mui/internal-test-utils';

describe('<Dialog.Backdrop />', () => {
  const { render } = createRenderer();

  describeConformance(<Dialog.Backdrop />, () => ({
    refInstanceof: window.HTMLDivElement,
    render: (node) => {
      return render(
        <Dialog.Root open modal={false}>
          {node}
        </Dialog.Root>,
      );
    },
  }));

  it('has role="presentation"', async () => {
    await render(
      <Dialog.Root open>
        <Dialog.Backdrop data-testid="backdrop" />
      </Dialog.Root>,
    );

    expect(screen.getByTestId('backdrop')).toHaveAttribute('role', 'presentation');
  });

  describe('prop: forceRender', () => {
    it('renders only the root backdrop by default', async () => {
      function App() {
        const [nestedOpen, setNestedOpen] = React.useState(true);

        return (
          <Dialog.Root open>
            <Dialog.Backdrop data-testid="root-backdrop" />
            <Dialog.Portal>
              <Dialog.Popup>
                Root dialog
                <Dialog.Root open={nestedOpen} onOpenChange={setNestedOpen}>
                  <Dialog.Backdrop data-testid="nested-backdrop" />
                  <Dialog.Portal>
                    <Dialog.Popup>Nested dialog</Dialog.Popup>
                  </Dialog.Portal>
                </Dialog.Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      await render(<App />);

      expect(screen.getByTestId('root-backdrop')).not.toBe(null);
      expect(screen.queryByTestId('nested-backdrop')).toBe(null);
    });

    it('always renders by default when not nested', async () => {
      await render(
        <Dialog.Root open>
          <Dialog.Backdrop data-testid="backdrop" />
          <Dialog.Portal>
            <Dialog.Popup>Content</Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>,
      );

      expect(screen.getByTestId('backdrop')).not.toBe(null);
    });

    it('renders only the root backdrop with multiple nesting levels', async () => {
      function App() {
        const [level2Open, setLevel2Open] = React.useState(true);
        const [level3Open, setLevel3Open] = React.useState(true);

        return (
          <Dialog.Root open>
            <Dialog.Backdrop data-testid="level-1-backdrop" />
            <Dialog.Portal>
              <Dialog.Popup>
                Level 1 dialog
                <Dialog.Root open={level2Open} onOpenChange={setLevel2Open}>
                  <Dialog.Backdrop data-testid="level-2-backdrop" />
                  <Dialog.Portal>
                    <Dialog.Popup>
                      Level 2 dialog
                      <Dialog.Root open={level3Open} onOpenChange={setLevel3Open}>
                        <Dialog.Backdrop data-testid="level-3-backdrop" />
                        <Dialog.Portal>
                          <Dialog.Popup>Level 3 dialog</Dialog.Popup>
                        </Dialog.Portal>
                      </Dialog.Root>
                    </Dialog.Popup>
                  </Dialog.Portal>
                </Dialog.Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      await render(<App />);

      expect(screen.getByTestId('level-1-backdrop')).not.toBe(null);
      expect(screen.queryByTestId('level-2-backdrop')).toBe(null);
      expect(screen.queryByTestId('level-3-backdrop')).toBe(null);
    });

    it('always renders when true', async () => {
      function App() {
        const [level2Open, setLevel2Open] = React.useState(true);
        const [level3Open, setLevel3Open] = React.useState(true);

        return (
          <Dialog.Root open>
            <Dialog.Backdrop data-testid="level-1-backdrop" forceRender />
            <Dialog.Portal>
              <Dialog.Popup>
                Level 1 dialog
                <Dialog.Root open={level2Open} onOpenChange={setLevel2Open}>
                  <Dialog.Backdrop data-testid="level-2-backdrop" forceRender />
                  <Dialog.Portal>
                    <Dialog.Popup>
                      Level 2 dialog
                      <Dialog.Root open={level3Open} onOpenChange={setLevel3Open}>
                        <Dialog.Backdrop data-testid="level-3-backdrop" forceRender />
                        <Dialog.Portal>
                          <Dialog.Popup>Level 3 dialog</Dialog.Popup>
                        </Dialog.Portal>
                      </Dialog.Root>
                    </Dialog.Popup>
                  </Dialog.Portal>
                </Dialog.Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      await render(<App />);

      expect(screen.getByTestId('level-1-backdrop')).not.toBe(null);
      expect(screen.getByTestId('level-2-backdrop')).not.toBe(null);
      expect(screen.getByTestId('level-3-backdrop')).not.toBe(null);
    });
  });

  it.each([
    { name: 'Dialog', parts: Dialog },
    { name: 'AlertDialog', parts: AlertDialog },
  ])(
    'renders a $name backdrop when wrapped in a closed parent Dialog.Root',
    async ({ parts: Inner }) => {
      const { user } = await render(
        <Dialog.Root>
          <Dialog.Trigger>Open outer</Dialog.Trigger>
          <Inner.Root>
            <Inner.Trigger>Open inner</Inner.Trigger>
            <Inner.Portal>
              <Inner.Backdrop data-testid="inner-backdrop" />
              <Inner.Viewport data-testid="inner-viewport">
                <Inner.Popup data-testid="inner-popup">Inner</Inner.Popup>
              </Inner.Viewport>
            </Inner.Portal>
          </Inner.Root>
          <Dialog.Portal>
            <Dialog.Backdrop data-testid="outer-backdrop" />
            <Dialog.Popup data-testid="outer-popup">Outer</Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>,
      );

      expect(screen.queryByTestId('inner-backdrop')).toBe(null);

      await user.click(screen.getByRole('button', { name: 'Open inner' }));

      expect(screen.getByTestId('inner-backdrop')).not.toBe(null);
      expect(screen.getByTestId('inner-popup')).not.toHaveAttribute('data-nested');
      expect(screen.getByTestId('inner-viewport')).not.toHaveAttribute('data-nested');
    },
  );

  it('renders when inside a closed keepMounted parent portal', async () => {
    await render(
      <Dialog.Root open={false}>
        <Dialog.Portal keepMounted>
          <Dialog.Backdrop data-testid="outer-backdrop" />
          <Dialog.Popup data-testid="outer-popup">
            <Dialog.Root open>
              <Dialog.Portal>
                <Dialog.Backdrop data-testid="inner-backdrop" />
                <Dialog.Popup data-testid="inner-popup">Inner</Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>,
    );

    expect(screen.getByTestId('inner-backdrop')).not.toBe(null);
    expect(screen.getByTestId('inner-popup')).not.toHaveAttribute('data-nested');
  });

  it.skipIf(isJSDOM)(
    'does not flash a nested backdrop when parent and child close together during an exit animation',
    async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      const style = `
        @keyframes test-nested-dialog-exit {
          to {
            opacity: 0;
          }
        }

        .animation-test-child-popup[data-ending-style] {
          animation: test-nested-dialog-exit 100ms;
        }
      `;

      function App() {
        const [open, setOpen] = React.useState(true);

        return (
          <div>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: style }} />
            <Dialog.Root open={open} onOpenChange={setOpen}>
              <Dialog.Portal keepMounted>
                <Dialog.Backdrop data-testid="parent-backdrop" />
                <Dialog.Popup data-testid="parent-popup">
                  <Dialog.Root open={open} onOpenChange={setOpen}>
                    <Dialog.Portal>
                      <Dialog.Backdrop data-testid="child-backdrop" />
                      <Dialog.Popup
                        className="animation-test-child-popup"
                        data-testid="child-popup"
                      >
                        <button type="button" onClick={() => setOpen(false)}>
                          Close all
                        </button>
                      </Dialog.Popup>
                    </Dialog.Portal>
                  </Dialog.Root>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </div>
        );
      }

      const { user } = await render(<App />);

      expect(screen.getByTestId('parent-backdrop')).not.toBe(null);
      expect(screen.queryByTestId('child-backdrop')).toBe(null);

      let childBackdropRendered = false;
      const observer = new MutationObserver(() => {
        if (document.querySelector('[data-testid="child-backdrop"]')) {
          childBackdropRendered = true;
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });

      try {
        await user.click(screen.getByRole('button', { name: 'Close all' }));

        await waitFor(() => {
          expect(screen.getByTestId('child-popup')).toHaveAttribute('data-ending-style');
        });
        expect(screen.queryByTestId('child-backdrop')).toBe(null);

        await waitFor(() => {
          expect(screen.queryByTestId('child-popup')).toBe(null);
        });
      } finally {
        observer.disconnect();
        globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
      }

      expect(childBackdropRendered).toBe(false);
    },
  );

  it.skipIf(isJSDOM)(
    'does not flash a nested backdrop while a closing parent animates out around an open child',
    async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

      const style = `
        @keyframes test-parent-dialog-exit {
          to {
            opacity: 0;
          }
        }

        .animation-test-parent-popup[data-ending-style] {
          animation: test-parent-dialog-exit 100ms;
        }
      `;

      function App() {
        const [parentOpen, setParentOpen] = React.useState(true);

        return (
          <div>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: style }} />
            <Dialog.Root open={parentOpen} onOpenChange={setParentOpen}>
              <Dialog.Portal>
                <Dialog.Backdrop data-testid="parent-backdrop" />
                <Dialog.Popup className="animation-test-parent-popup" data-testid="parent-popup">
                  <Dialog.Root defaultOpen>
                    <Dialog.Portal>
                      <Dialog.Backdrop data-testid="child-backdrop" />
                      <Dialog.Popup data-testid="child-popup">
                        <button type="button" onClick={() => setParentOpen(false)}>
                          Close parent
                        </button>
                      </Dialog.Popup>
                    </Dialog.Portal>
                  </Dialog.Root>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </div>
        );
      }

      const { user } = await render(<App />);

      expect(screen.getByTestId('parent-backdrop')).not.toBe(null);
      expect(screen.queryByTestId('child-backdrop')).toBe(null);

      let childBackdropRendered = false;
      const observer = new MutationObserver(() => {
        if (document.querySelector('[data-testid="child-backdrop"]')) {
          childBackdropRendered = true;
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });

      try {
        await user.click(screen.getByRole('button', { name: 'Close parent' }));

        await waitFor(() => {
          expect(screen.getByTestId('parent-popup')).toHaveAttribute('data-ending-style');
        });
        expect(screen.queryByTestId('child-backdrop')).toBe(null);

        await waitFor(() => {
          expect(screen.queryByTestId('parent-popup')).toBe(null);
        });
      } finally {
        observer.disconnect();
        globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
      }

      expect(childBackdropRendered).toBe(false);
    },
  );
});
