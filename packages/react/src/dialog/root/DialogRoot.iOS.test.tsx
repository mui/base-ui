import { afterEach, describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import { Drawer } from '@base-ui/react/drawer';
import { act, cleanup, screen } from '@mui/internal-test-utils';
import { createRenderer, fireTouch } from '#test-utils';

vi.mock('@base-ui/utils/platform', async () => {
  const actual =
    await vi.importActual<typeof import('@base-ui/utils/platform')>('@base-ui/utils/platform');

  return {
    ...actual,
    platform: {
      ...actual.platform,
      engine: { ...actual.platform.engine, webkit: true },
      os: { ...actual.platform.os, ios: true, apple: true },
    },
  };
});

async function flushScrollLock() {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}

function dragElement(element: Element, startY: number, endY: number, startX = 50, endX = 50) {
  fireTouch(element, 'touchstart', { identifier: 1, clientX: startX, clientY: startY });
  const allowed = fireTouch(element, 'touchmove', { identifier: 1, clientX: endX, clientY: endY });
  fireTouch(element, 'touchend', { identifier: 1, clientX: endX, clientY: endY });
  return allowed;
}

describe('<Dialog.Root /> iOS touch scroll lock', () => {
  const { render } = createRenderer();

  afterEach(async () => {
    cleanup();
    await flushScrollLock();
    document.documentElement.removeAttribute('style');
    document.body.removeAttribute('style');
  });

  it('prevents dragging non-scrollable content inside a modal Dialog with a focused input', async () => {
    await render(
      <Dialog.Root defaultOpen>
        <Dialog.Portal>
          <Dialog.Backdrop data-testid="backdrop" />
          <Dialog.Viewport>
            <Dialog.Popup>
              <input data-testid="search" />
              <ul data-testid="short-list" style={{ overflowY: 'auto' }}>
                <li data-testid="item-1">Result 1</li>
                <li>Result 2</li>
                <li>Result 3</li>
              </ul>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>,
    );
    await flushScrollLock();

    const search = screen.getByTestId('search') as HTMLInputElement;
    search.focus();

    const shortList = screen.getByTestId('short-list');
    Object.defineProperty(shortList, 'clientHeight', { value: 120, configurable: true });
    Object.defineProperty(shortList, 'scrollHeight', { value: 120, configurable: true });

    // Dragging on a short list too small to scroll prevents default so the page behind stays still.
    expect(dragElement(screen.getByTestId('item-1'), 200, 140)).toBe(false);

    // Dragging on the backdrop is also prevented.
    expect(dragElement(screen.getByTestId('backdrop'), 200, 140)).toBe(false);
  });

  it('prevents dragging non-scrollable content even when Dialog.Viewport is omitted', async () => {
    await render(
      <Dialog.Root defaultOpen>
        <Dialog.Portal>
          <Dialog.Backdrop />
          <Dialog.Popup>
            <div data-testid="content">Modal without viewport</div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>,
    );
    await flushScrollLock();

    expect(dragElement(screen.getByTestId('content'), 200, 140)).toBe(false);
  });

  it('allows dragging a genuinely scrollable list inside a modal Dialog', async () => {
    await render(
      <Dialog.Root defaultOpen>
        <Dialog.Portal>
          <Dialog.Viewport>
            <Dialog.Popup>
              <input data-testid="search" />
              <ul data-testid="long-list" style={{ overflowY: 'auto' }}>
                <li data-testid="item-1">Result 1</li>
              </ul>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>,
    );
    await flushScrollLock();

    const search = screen.getByTestId('search') as HTMLInputElement;
    search.focus();

    const longList = screen.getByTestId('long-list');
    Object.defineProperty(longList, 'clientHeight', { value: 200, configurable: true });
    Object.defineProperty(longList, 'scrollHeight', { value: 1200, configurable: true });
    longList.scrollTop = 0;

    // Dragging up to scroll down through results is allowed.
    expect(dragElement(screen.getByTestId('item-1'), 200, 140)).toBe(true);
  });

  it('does not block range inputs or multi-touch gestures inside a modal Dialog', async () => {
    await render(
      <Dialog.Root defaultOpen>
        <Dialog.Portal>
          <Dialog.Popup>
            <input type="range" data-testid="range" />
            <div data-testid="content">Content</div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>,
    );
    await flushScrollLock();

    expect(dragElement(screen.getByTestId('range'), 100, 100, 20, 80)).toBe(true);

    const content = screen.getByTestId('content');
    fireTouch(content, 'touchstart', {
      touches: [
        { identifier: 1, clientX: 40, clientY: 100 },
        { identifier: 2, clientX: 140, clientY: 100 },
      ],
    });
    const pinchAllowed = fireTouch(content, 'touchmove', {
      touches: [
        { identifier: 1, clientX: 20, clientY: 100 },
        { identifier: 2, clientX: 160, clientY: 100 },
      ],
    });
    fireTouch(content, 'touchend', {
      touches: [],
      changedTouches: [
        { identifier: 1, clientX: 20, clientY: 100 },
        { identifier: 2, clientX: 160, clientY: 100 },
      ],
    });
    expect(pinchAllowed).toBe(true);
  });

  it.each([false, 'trap-focus'] as const)(
    'does not prevent touchmove for modal=%s Dialog',
    async (modal) => {
      await render(
        <Dialog.Root defaultOpen modal={modal}>
          <Dialog.Portal>
            <Dialog.Popup>
              <div data-testid="content">Non-modal dialog</div>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>,
      );
      await flushScrollLock();

      expect(dragElement(screen.getByTestId('content'), 200, 140)).toBe(true);
    },
  );

  it('stops preventing touchmove after the modal Dialog closes', async () => {
    function TestDialog(props: { open: boolean }) {
      return (
        <div>
          <div data-testid="page">Page</div>
          <Dialog.Root open={props.open}>
            <Dialog.Portal>
              <Dialog.Popup>
                <div data-testid="content">Modal</div>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      );
    }

    const { setProps } = await render(<TestDialog open />);
    await flushScrollLock();

    expect(dragElement(screen.getByTestId('content'), 200, 140)).toBe(false);

    await setProps({ open: false });
    await flushScrollLock();

    expect(dragElement(screen.getByTestId('page'), 200, 140)).toBe(true);
  });

  it('prevents touchmove on non-scrollable content inside a modal AlertDialog', async () => {
    const { setProps } = await render(
      <div>
        <div data-testid="page">Page</div>
        <AlertDialog.Root open>
          <AlertDialog.Portal>
            <AlertDialog.Popup>
              <div data-testid="alert-content">Confirm action?</div>
            </AlertDialog.Popup>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      </div>,
    );
    await flushScrollLock();

    expect(dragElement(screen.getByTestId('alert-content'), 200, 140)).toBe(false);

    await setProps({
      children: (
        <React.Fragment>
          <div data-testid="page">Page</div>
          <AlertDialog.Root open={false}>
            <AlertDialog.Portal>
              <AlertDialog.Popup>
                <div data-testid="alert-content">Confirm action?</div>
              </AlertDialog.Popup>
            </AlertDialog.Portal>
          </AlertDialog.Root>
        </React.Fragment>
      ),
    });
    await flushScrollLock();

    expect(dragElement(screen.getByTestId('page'), 200, 140)).toBe(true);
  });

  it('allows scrolling when Dialog.Viewport itself is an outer scroll container', async () => {
    await render(
      <Dialog.Root defaultOpen>
        <Dialog.Portal>
          <Dialog.Viewport data-testid="viewport" style={{ overflowY: 'auto' }}>
            <Dialog.Popup>
              <div data-testid="content">Tall popup content</div>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>,
    );
    await flushScrollLock();

    const viewport = screen.getByTestId('viewport');
    Object.defineProperty(viewport, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(viewport, 'scrollHeight', { value: 900, configurable: true });
    viewport.scrollTop = 0;

    expect(dragElement(screen.getByTestId('content'), 200, 140)).toBe(true);
  });

  it('keeps touch scroll lock active until all nested modal Dialogs close', async () => {
    function NestedDialogs(props: { outerOpen: boolean; innerOpen: boolean }) {
      return (
        <div>
          <div data-testid="page">Page</div>
          <Dialog.Root open={props.outerOpen}>
            <Dialog.Portal>
              <Dialog.Popup>
                <div data-testid="outer-content">Outer</div>
                <Dialog.Root open={props.innerOpen}>
                  <Dialog.Portal>
                    <Dialog.Popup>
                      <div data-testid="inner-content">Inner</div>
                    </Dialog.Popup>
                  </Dialog.Portal>
                </Dialog.Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      );
    }

    const { setProps } = await render(<NestedDialogs outerOpen innerOpen />);
    await flushScrollLock();

    expect(dragElement(screen.getByTestId('inner-content'), 200, 140)).toBe(false);

    await setProps({ outerOpen: true, innerOpen: false });
    await flushScrollLock();

    expect(dragElement(screen.getByTestId('outer-content'), 200, 140)).toBe(false);

    await setProps({ outerOpen: false, innerOpen: false });
    await flushScrollLock();

    expect(dragElement(screen.getByTestId('page'), 200, 140)).toBe(true);
  });

  it('works cleanly alongside Drawer.Viewport swipe handling and scrollable lists on iOS', async () => {
    await render(
      <Drawer.Root defaultOpen swipeDirection="down">
        <Drawer.Portal>
          <Drawer.Backdrop data-testid="backdrop" />
          <Drawer.Viewport data-testid="viewport">
            <Drawer.Popup data-testid="popup">
              <div data-testid="scroll-list" style={{ overflowY: 'auto' }}>
                <div data-testid="scroll-item">Long list item</div>
              </div>
              <div data-testid="non-scrollable">Header</div>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    await flushScrollLock();

    const scrollList = screen.getByTestId('scroll-list');
    Object.defineProperty(scrollList, 'clientHeight', { value: 200, configurable: true });
    Object.defineProperty(scrollList, 'scrollHeight', { value: 800, configurable: true });
    scrollList.scrollTop = 0;

    // Scrolling down through the drawer's scrollable list is not blocked.
    expect(dragElement(screen.getByTestId('scroll-item'), 200, 140)).toBe(true);

    // Dragging on the drawer backdrop still prevents background page scroll.
    expect(dragElement(screen.getByTestId('backdrop'), 200, 140)).toBe(false);

    // Dragging down on non-scrollable drawer content still lets Drawer.Viewport handle the swipe.
    const popup = screen.getByTestId('popup');
    const backdrop = screen.getByTestId('backdrop');
    const originalElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = () => popup;
    try {
      fireTouch(screen.getByTestId('non-scrollable'), 'touchstart', {
        identifier: 1,
        clientX: 50,
        clientY: 100,
      });
      const swipeMoveAllowed = fireTouch(screen.getByTestId('non-scrollable'), 'touchmove', {
        identifier: 1,
        clientX: 50,
        clientY: 130,
      });
      expect(swipeMoveAllowed).toBe(false);
      expect(backdrop).toHaveAttribute('data-swiping');
      fireTouch(screen.getByTestId('non-scrollable'), 'touchend', {
        identifier: 1,
        clientX: 50,
        clientY: 130,
      });
    } finally {
      document.elementFromPoint = originalElementFromPoint;
    }
  });
});
