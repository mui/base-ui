import {
  closingPopupConformanceTests,
  createRenderer,
  popupConformanceTests,
  popupDismissConformanceTests,
} from '#test-utils';
import { describe, beforeEach } from 'vitest';
import { Select } from '@base-ui/react/select';
import { ignoreActWarnings } from '@mui/internal-test-utils';
import type { PopupTestConfig } from '#test-utils';
import { popupListConformanceTests } from '../../../test/popupListConformanceTests';

describe('<Select.Root />', () => {
  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render } = createRenderer();

  describe('conformance', () => {
    beforeEach(() => {
      ignoreActWarnings();
    });

    const popupConfig: PopupTestConfig = {
      createComponent: (props) => (
        <Select.Root {...props.root}>
          <Select.Trigger {...props.trigger}>
            <Select.Value />
          </Select.Trigger>
          <Select.Portal {...props.portal}>
            <Select.Positioner {...props.positioner}>
              <Select.Popup {...props.popup}>
                <Select.Item>Item</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      ),
      render,
      triggerMouseAction: 'click',
      expectedPopupRole: 'listbox',
      modal: true,
      alwaysMounted: 'only-after-open',
    };

    popupConformanceTests(popupConfig);
    closingPopupConformanceTests({
      ...popupConfig,
      closing: { inert: 'positioner', returnFocus: true, focusGuards: true },
    });

    popupDismissConformanceTests({
      ...popupConfig,
      outsidePressEvent: { mouse: 'sloppy', touch: 'sloppy' },
      ignoresElementsAddedWhileOpen: true,
    });

    // The suite owns the scroller geometry, which item-aligned positioning would override.
    popupListConformanceTests({
      createComponent: ({ root, items, disabledItems, scrollerStyle, itemStyle, onItemClick }) => (
        <Select.Root {...root}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner alignItemWithTrigger={false}>
              <Select.Popup data-testid="popup">
                <Select.List data-testid="scroller" style={scrollerStyle}>
                  {items.map((item) => (
                    <Select.Item
                      key={item}
                      value={item}
                      disabled={disabledItems.includes(item)}
                      style={itemStyle}
                      onClick={onItemClick}
                    >
                      <Select.ItemText>{item}</Select.ItemText>
                    </Select.Item>
                  ))}
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      ),
      render,
      itemRole: 'option',
      selectable: true,
      listEnd: 'stop',
    });
  });
});
