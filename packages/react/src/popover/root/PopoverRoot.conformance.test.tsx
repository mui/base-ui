import {
  closingPopupConformanceTests,
  createRenderer,
  popupConformanceTests,
  resetBrowserPointer,
  popupDismissConformanceTests,
} from '#test-utils';
import { describe, beforeEach } from 'vitest';
import { Popover } from '@base-ui/react/popover';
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
          <Popover.Positioner {...props.positioner}>
            <Popover.Popup {...props.popup}>Content</Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    ),
    render,
    triggerMouseAction: 'click',
    expectedPopupRole: 'dialog',
  };

  popupConformanceTests(popupConfig);
  closingPopupConformanceTests({
    ...popupConfig,
    closing: { inert: 'positioner', returnFocus: true, focusGuards: true },
  });

  popupDismissConformanceTests({
    ...popupConfig,
    outsidePressEvent: { mouse: 'intentional', touch: 'sloppy' },
    ignoresElementsAddedWhileOpen: true,
  });

  describe('prop: openOnHover', () => {
    const hoverConfig: PopupTestConfig = {
      ...popupConfig,
      createComponent: (props) => (
        <Popover.Root {...props.root}>
          <Popover.Trigger openOnHover {...props.trigger}>
            Open menu
          </Popover.Trigger>
          <Popover.Portal {...props.portal}>
            <Popover.Positioner>
              <Popover.Popup {...props.popup}>Content</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      ),
      triggerMouseAction: 'hover',
    };

    popupConformanceTests(hoverConfig);

    popupDismissConformanceTests({
      ...hoverConfig,
      outsidePressEvent: { mouse: 'intentional', touch: 'sloppy' },
      ignoresElementsAddedWhileOpen: true,
    });
  });
});
