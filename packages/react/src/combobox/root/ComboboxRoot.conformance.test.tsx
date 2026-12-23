import { describe, beforeEach, vi } from 'vitest';
import { createRenderer, popupConformanceTests, popupDismissConformanceTests } from '#test-utils';
import type { PopupTestConfig } from '#test-utils';
import { Combobox } from '@base-ui/react/combobox';
import { REASONS } from '../../internals/reasons';
import { popupListConformanceTests } from '../../../test/popupListConformanceTests';

vi.mock('@base-ui/utils/platform', async (importOriginal) =>
  (await import('../../../test/platformMock')).mockPlatform(importOriginal),
);

describe('<Combobox.Root />', () => {
  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render } = createRenderer();

  const popupConfig: PopupTestConfig = {
    createComponent: (props) => (
      <Combobox.Root {...props.root}>
        <Combobox.Input {...props.trigger} />
        <Combobox.Portal {...props.portal}>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List {...props.popup}>
                <Combobox.Item value="item">Item</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    ),
    render,
    triggerMouseAction: 'click',
    expectedPopupRole: 'listbox',
    combobox: true,
    openReason: REASONS.inputPress,
    // The `popup` props go to the List (it carries the listbox role), which has no exit state.
    exitAnimation: false,
  };

  popupConformanceTests(popupConfig);

  popupDismissConformanceTests({
    ...popupConfig,
    outsidePressEvent: { mouse: 'sloppy', touch: 'intentional' },
    ignoresElementsAddedWhileOpen: true,
  });

  popupListConformanceTests({
    createComponent: ({ root, items, disabledItems, scrollerStyle, itemStyle, onItemClick }) => (
      <Combobox.Root items={items} {...root}>
        <Combobox.Input data-testid="trigger" />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup data-testid="popup">
              <Combobox.List data-testid="scroller" style={scrollerStyle}>
                {(item: string) => (
                  <Combobox.Item
                    key={item}
                    value={item}
                    disabled={disabledItems.includes(item)}
                    style={itemStyle}
                    onClick={onItemClick}
                  >
                    <span>{item}</span>
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    ),
    render,
    itemRole: 'option',
    focusModel: 'virtual',
    homeEnd: false,
    selectable: true,
    enterSpaceOpen: false,
    typeahead: false,
    modal: false,
    triggerClickCloses: false,
    listEnd: 'escape',
    platformMocked: true,
  });

  describe('prop: modal', () => {
    const modalConfig: PopupTestConfig = {
      ...popupConfig,
      createComponent: (props) => (
        <Combobox.Root {...props.root} modal>
          <Combobox.Input {...props.trigger} />
          <Combobox.Portal {...props.portal}>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List {...props.popup}>
                  <Combobox.Item value="item">Item</Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      ),
      modal: true,
    };

    popupConformanceTests(modalConfig);

    popupDismissConformanceTests({
      ...modalConfig,
      outsidePressEvent: { mouse: 'sloppy', touch: 'intentional' },
      ignoresElementsAddedWhileOpen: true,
    });

    popupListConformanceTests({
      createComponent: ({ root, items, disabledItems, scrollerStyle, itemStyle, onItemClick }) => (
        <Combobox.Root items={items} modal {...root}>
          <Combobox.Input data-testid="trigger" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup data-testid="popup">
                <Combobox.List data-testid="scroller" style={scrollerStyle}>
                  {(item: string) => (
                    <Combobox.Item
                      key={item}
                      value={item}
                      disabled={disabledItems.includes(item)}
                      style={itemStyle}
                      onClick={onItemClick}
                    >
                      <span>{item}</span>
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      ),
      render,
      itemRole: 'option',
      focusModel: 'virtual',
      homeEnd: false,
      selectable: true,
      enterSpaceOpen: false,
      typeahead: false,
      modal: true,
      triggerClickCloses: false,
      listEnd: 'escape',
    });
  });
});
