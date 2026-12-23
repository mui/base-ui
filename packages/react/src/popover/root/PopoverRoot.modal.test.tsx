import { describe, beforeEach } from 'vitest';
import { Popover } from '@base-ui/react/popover';
import {
  createRenderer,
  popupConformanceTests,
  resetBrowserPointer,
  popupDismissConformanceTests,
} from '#test-utils';
import type { PopupTestConfig } from '#test-utils';

describe('<Popover.Root />', () => {
  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });
  beforeEach(resetBrowserPointer);

  const { render } = createRenderer();

  const popupConfig: PopupTestConfig = {
    createComponent: (props) => (
      <Popover.Root {...props.root}>
        <Popover.Trigger {...props.trigger}>Open menu</Popover.Trigger>
        <Popover.Portal {...props.portal}>
          <Popover.Positioner>
            <Popover.Popup {...props.popup}>Content</Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    ),
    render,
    triggerMouseAction: 'click',
    expectedPopupRole: 'dialog',
  };

  // A modal popover traps focus only once a `<Popover.Close>` is rendered inside it.
  describe.each([
    { name: 'modal', closePart: true },
    { name: 'modal without a close part', closePart: false },
  ])('$name', ({ closePart }) => {
    const modalConfig: PopupTestConfig = {
      ...popupConfig,
      createComponent: (props) => (
        <Popover.Root {...props.root} modal>
          <Popover.Trigger {...props.trigger}>Open menu</Popover.Trigger>
          <Popover.Portal {...props.portal}>
            <Popover.Positioner>
              <Popover.Popup {...props.popup}>
                Content
                {closePart && <Popover.Close>Close</Popover.Close>}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      ),
      modal: true,
    };

    popupConformanceTests(modalConfig);

    popupDismissConformanceTests({
      ...modalConfig,
      outsidePressEvent: { mouse: 'intentional', touch: 'sloppy' },
      // A modal popover only closes on presses that land on its backdrop.
      getOutsideTarget: () => document.querySelector('[role="presentation"]')!,
      stacksWithOtherInstances: false,
    });
  });

  describe('modal="trap-focus"', () => {
    popupDismissConformanceTests({
      ...popupConfig,
      createComponent: (props) => (
        <Popover.Root {...props.root} modal="trap-focus">
          <Popover.Trigger {...props.trigger}>Open menu</Popover.Trigger>
          <Popover.Portal {...props.portal}>
            <Popover.Positioner>
              <Popover.Popup {...props.popup}>
                Content
                <Popover.Close>Close</Popover.Close>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      ),
      // Pressing outside removes `aria-hidden` from the page right away, so it doesn't wait for a
      // click.
      outsidePressEvent: { mouse: 'sloppy', touch: 'sloppy' },
      ignoresElementsAddedWhileOpen: true,
    });
  });
});
