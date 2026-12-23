import { describe, beforeEach, vi } from 'vitest';
import { createRenderer, popupConformanceTests, popupDismissConformanceTests } from '#test-utils';
import type { PopupTestConfig } from '#test-utils';
import { Autocomplete } from '@base-ui/react/autocomplete';
import { REASONS } from '../../internals/reasons';
import { popupListConformanceTests } from '../../../test/popupListConformanceTests';

vi.mock('@base-ui/utils/platform', async (importOriginal) =>
  (await import('../../../test/platformMock')).mockPlatform(importOriginal),
);

describe('<Autocomplete.Root />', () => {
  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render } = createRenderer();

  const popupConfig: PopupTestConfig = {
    createComponent: (props) => (
      <Autocomplete.Root openOnInputClick {...props.root}>
        <Autocomplete.Input {...props.trigger} />
        <Autocomplete.Portal {...props.portal}>
          <Autocomplete.Positioner>
            <Autocomplete.Popup>
              <Autocomplete.List {...props.popup}>
                <Autocomplete.Item value="item">Item</Autocomplete.Item>
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>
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
      <Autocomplete.Root items={items} openOnInputClick {...root}>
        <Autocomplete.Input data-testid="trigger" />
        <Autocomplete.Portal>
          <Autocomplete.Positioner>
            <Autocomplete.Popup data-testid="popup">
              <Autocomplete.List data-testid="scroller" style={scrollerStyle}>
                {(item: string) => (
                  <Autocomplete.Item
                    key={item}
                    value={item}
                    disabled={disabledItems.includes(item)}
                    style={itemStyle}
                    onClick={onItemClick}
                  >
                    <span>{item}</span>
                  </Autocomplete.Item>
                )}
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>
    ),
    render,
    itemRole: 'option',
    focusModel: 'virtual',
    homeEnd: false,
    enterSpaceOpen: false,
    // An item is highlighted on opening only with `autoHighlight`.
    keyboardOpenHighlights: false,
    typeahead: false,
    modal: false,
    triggerClickCloses: false,
    listEnd: 'escape',
    platformMocked: true,
  });
});
