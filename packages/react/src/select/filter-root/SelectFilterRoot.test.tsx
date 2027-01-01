import * as React from 'react';
import { expect, vi, describe, beforeEach, it, onTestFinished } from 'vitest';
import { platform } from '@base-ui/utils/platform';
import {
  act,
  fireEvent,
  flushMicrotasks,
  ignoreActWarnings,
  screen,
  waitFor,
} from '@mui/internal-test-utils';
import { Select } from '@base-ui/react/select';
import { Field } from '@base-ui/react/field';
import { Dialog } from '@base-ui/react/dialog';
import {
  createRenderer,
  filterablePopupConformanceTests,
  hoverItem,
  isJSDOM,
  resetBrowserPointer,
  setApplePlatform,
} from '#test-utils';
import { REASONS } from '../../internals/reasons';

vi.mock('@base-ui/utils/platform', async (importOriginal) =>
  (await import('../../../test/platformMock')).mockPlatform(importOriginal),
);

const countries = [
  { value: 'au', label: 'Australia' },
  { value: 'fr', label: 'France' },
  { value: 'de', label: 'Germany' },
  { value: 'jp', label: 'Japan' },
];

function Test(
  props: {
    root?: Partial<Select.Root.Props<string, boolean>>;
    provider?: Partial<Select.FilterProvider.Props>;
    positioner?: Partial<Select.Positioner.Props>;
    items?: typeof countries;
  } = {},
) {
  const items = props.items ?? countries;
  return (
    <Select.FilterProvider {...props.provider}>
      <Select.Root items={items} {...props.root}>
        <Select.Label>Country</Select.Label>
        <Select.Trigger data-testid="trigger">
          <Select.Value data-testid="value" />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner {...props.positioner}>
            <Select.Popup data-testid="popup">
              <Select.Input aria-label="Filter countries" />
              <Select.Clear aria-label="Clear filter" />
              <Select.Empty>No matches</Select.Empty>
              <Select.List data-testid="list">
                {items.map((country) => (
                  <Select.Item key={country.value} value={country.value}>
                    <Select.ItemText>{country.label}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </Select.FilterProvider>
  );
}

describe('<Select.FilterProvider><Select.Root/></Select.FilterProvider>', () => {
  beforeEach(resetBrowserPointer);
  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render } = createRenderer();

  filterablePopupConformanceTests({
    render,
    itemRole: 'option',
    platformMocked: true,
    createComponent: (props) => (
      <Select.FilterProvider {...props.providerProps}>
        <Select.Root {...props.rootProps}>
          <Select.Label>Letter</Select.Label>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal container={props.portalContainer}>
            <Select.Positioner>
              <Select.Popup {...props.popupProps}>
                <Select.Input aria-label="Filter" onFocus={props.onInputFocus} />
                <Select.List {...props.listProps}>
                  <Select.Item
                    value="alpha"
                    key={props.hideAlpha ? 'hidden' : 'alpha'}
                    hidden={props.hideAlpha}
                    onClick={props.onAlphaClick}
                  >
                    Alpha
                  </Select.Item>
                  <Select.Item value="beta">Beta</Select.Item>
                  <Select.Item value="gamma">Gamma</Select.Item>
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </Select.FilterProvider>
    ),
  });

  it('resolves a function className on the list alongside scroll arrows', async () => {
    await render(
      <Select.FilterProvider>
        <Select.Root defaultOpen>
          <Select.Trigger />
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.ScrollUpArrow />
                <Select.Input aria-label="Filter" />
                <Select.List className={() => 'list-class'}>
                  <Select.Item value="a">a</Select.Item>
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </Select.FilterProvider>,
    );

    const list = screen.getByRole('listbox');
    await waitFor(() => {
      expect(list.classList.length).toBe(2);
    });
    expect(list).toHaveClass('list-class');
  });

  it('does not restore a toggled highlight once a controlled query that ignored the clear empties', async () => {
    const { user, setProps } = await render(
      <Test
        root={{ defaultOpen: true, multiple: true }}
        provider={{ value: 'a', onValueChange: () => {} }}
      />,
    );
    const input = screen.getByRole('searchbox', { name: 'Filter countries' });
    await waitFor(() => {
      expect(input).toHaveFocus();
    });
    await user.keyboard('[ArrowDown][Enter]');
    expect(screen.getByRole('option', { name: 'Australia' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.keyboard('[ArrowDown]');
    expect(input).toHaveAttribute(
      'aria-activedescendant',
      screen.getByRole('option', { name: 'France' }).id,
    );

    await setProps({
      root: { defaultOpen: true, multiple: true },
      provider: { value: '', onValueChange: () => {} },
    });
    await act(() => Promise.resolve());

    expect(input).not.toHaveAttribute(
      'aria-activedescendant',
      screen.getByRole('option', { name: 'Australia' }).id,
    );
  });

  describe('semantics', () => {
    it('renders a combobox trigger that opens a dialog with a searchbox and a listbox', async () => {
      await render(<Test root={{ defaultOpen: true }} />);

      const trigger = screen.getByTestId('trigger');
      const popup = screen.getByTestId('popup');
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      const list = screen.getByRole('listbox', { name: 'Country' });

      expect(trigger.tagName).toBe('BUTTON');
      expect(trigger).toHaveAttribute('role', 'combobox');
      expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(trigger).toHaveAttribute('aria-controls', popup.id);
      expect(popup).toHaveAttribute('role', 'dialog');
      expect(popup).toHaveAttribute('aria-labelledby', screen.getByText('Country').id);
      expect(popup).not.toHaveAttribute('aria-activedescendant');
      expect(input).toHaveAttribute('aria-controls', list.id);
      expect(screen.getAllByRole('combobox')).toEqual([trigger]);
      expect(screen.getAllByRole('option')).toHaveLength(4);
      screen.getAllByRole('option').forEach((option) => {
        expect(option).toHaveAttribute('tabindex', '-1');
        expect(option.id).not.toBe('');
      });
    });

    it('names the trigger with its label only', async () => {
      await render(<Test root={{ defaultValue: 'jp' }} />);
      expect(screen.getByRole('combobox', { name: 'Country' })).toBe(screen.getByTestId('trigger'));
    });

    it('keeps an explicit trigger label', async () => {
      await render(
        <Select.FilterProvider>
          <Select.Root defaultValue="jp" items={countries}>
            <Select.Trigger data-testid="trigger" aria-label="Destination">
              <Select.Value />
            </Select.Trigger>
          </Select.Root>
        </Select.FilterProvider>,
      );

      expect(screen.getByTestId('trigger')).toHaveAccessibleName('Destination');
    });

    it('marks the trigger, not the listbox, as required', async () => {
      await render(<Test root={{ defaultOpen: true, required: true }} />);
      expect(screen.getByTestId('trigger')).toHaveAttribute('aria-required', 'true');
      expect(screen.getByRole('listbox')).not.toHaveAttribute('aria-required');
    });

    it('marks the list multiselectable in multiple mode', async () => {
      await render(<Test root={{ defaultOpen: true, multiple: true }} />);
      expect(screen.getByRole('listbox')).toHaveAttribute('aria-multiselectable', 'true');
      expect(screen.getByTestId('popup')).not.toHaveAttribute('aria-multiselectable');
    });

    // Alignment needs layout, and room around the trigger.
    it.skipIf(isJSDOM)('ignores alignItemWithTrigger', async () => {
      await render(
        <div style={{ paddingTop: 100 }}>
          <Test
            root={{ defaultOpen: true, defaultValue: 'fr' }}
            positioner={{ alignItemWithTrigger: true }}
          />
        </div>,
      );
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveAttribute('data-side', 'bottom');
      });
    });

    it('leaves a plain select untouched', async () => {
      await render(
        <Select.Root defaultOpen>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.List>
                  <Select.Item value="a">a</Select.Item>
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      expect(screen.getByTestId('trigger')).toHaveAttribute('role', 'combobox');
      expect(screen.getByRole('listbox')).not.toBe(null);
      expect(screen.queryByRole('dialog')).toBe(null);
    });

    it('leaves a plain select nested inside the popup unfiltered', async () => {
      await render(
        <Select.FilterProvider>
          <Select.Root defaultOpen>
            <Select.Trigger>Country</Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Input aria-label="Filter countries" />
                  <Select.Root defaultOpen>
                    <Select.Trigger data-testid="nested-trigger">Sort</Select.Trigger>
                    <Select.Portal>
                      <Select.Positioner>
                        <Select.Popup data-testid="nested-popup">
                          <Select.List>
                            <Select.Item value="name">Name</Select.Item>
                          </Select.List>
                        </Select.Popup>
                      </Select.Positioner>
                    </Select.Portal>
                  </Select.Root>
                  <Select.List>
                    <Select.Item value="fr">France</Select.Item>
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>,
      );
      expect(screen.getByRole('option', { name: 'France' })).not.toBe(null);

      fireEvent.change(screen.getByRole('searchbox', { name: 'Filter countries' }), {
        target: { value: 'zz' },
      });
      expect(screen.queryByRole('option', { name: 'France' })).toBe(null);
      expect(screen.getByRole('option', { name: 'Name' })).not.toBe(null);
      expect(screen.getByTestId('nested-popup')).not.toHaveAttribute('role', 'dialog');
      expect(screen.getByTestId('nested-trigger')).toHaveAttribute('role', 'combobox');
    });
  });

  describe('filtering', () => {
    it('filters the options and shows the empty state', async () => {
      const { user } = await render(<Test root={{ defaultOpen: true }} />);
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.keyboard('an');
      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
        'France',
        'Germany',
        'Japan',
      ]);
      expect(screen.queryByText('No matches')).toBe(null);

      await user.keyboard('x');
      expect(screen.queryAllByRole('option')).toHaveLength(0);
      expect(await screen.findByText('No matches')).not.toBe(null);

      await user.click(screen.getByLabelText('Clear filter'));
      expect(input).toHaveValue('');
      expect(screen.getAllByRole('option')).toHaveLength(4);
      expect(input).toHaveFocus();
    });

    it('matches items on their label', async () => {
      const { user } = await render(
        <Select.FilterProvider>
          <Select.Root defaultOpen>
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Input aria-label="Filter" />
                  <Select.List>
                    <Select.Item value="de" label="Deutschland">
                      Germany
                    </Select.Item>
                    <Select.Item value="fr">France</Select.Item>
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>,
      );

      const input = screen.getByRole('searchbox', { name: 'Filter' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await user.keyboard('deut');
      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
        'Germany',
      ]);
    });

    it('hides a group whose options are all filtered out', async () => {
      const { user } = await render(
        <Select.FilterProvider>
          <Select.Root defaultOpen>
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Input aria-label="Filter" />
                  <Select.List>
                    <Select.Group data-testid="europe">
                      <Select.GroupLabel>Europe</Select.GroupLabel>
                      <Select.Item value="fr">France</Select.Item>
                    </Select.Group>
                    <Select.Group data-testid="asia">
                      <Select.GroupLabel>Asia</Select.GroupLabel>
                      <Select.Item value="jp">Japan</Select.Item>
                    </Select.Group>
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>,
      );

      const input = screen.getByRole('searchbox', { name: 'Filter' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await user.keyboard('jap');
      expect(screen.getByTestId('europe')).toHaveAttribute('hidden');
      expect(screen.getByTestId('asia')).not.toHaveAttribute('hidden');
    });

    it('uses a custom filter function', async () => {
      const { user } = await render(
        <Test
          root={{ defaultOpen: true }}
          provider={{ filter: (text, query) => text.toLowerCase().startsWith(query) }}
        />,
      );
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await user.keyboard('an');
      expect(screen.queryAllByRole('option')).toHaveLength(0);
      await user.keyboard('[Backspace][Backspace]ja');
      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Japan']);
    });
  });

  describe('value retention', () => {
    it('keeps the selected label while the selected option is filtered out', async () => {
      const onValueChange = vi.fn();
      const { user } = await render(
        <Test root={{ defaultOpen: true, defaultValue: 'fr', onValueChange }} />,
      );
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.keyboard('jap');
      expect(screen.queryByRole('option', { name: 'France' })).toBe(null);
      expect(screen.getByTestId('value')).toHaveTextContent('France');
      expect(onValueChange).not.toHaveBeenCalled();

      await user.keyboard('[Backspace][Backspace][Backspace]');
      expect(screen.getByRole('option', { name: 'France' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      expect(screen.getByTestId('value')).toHaveTextContent('France');
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('keeps every selected value while selected options are filtered out in multiple mode', async () => {
      const onValueChange = vi.fn();
      const { user } = await render(
        <Test
          root={{
            defaultOpen: true,
            multiple: true,
            defaultValue: ['au', 'fr'],
            onValueChange,
          }}
        />,
      );
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.keyboard('jap');
      expect(screen.getAllByRole('option')).toHaveLength(1);
      expect(onValueChange).not.toHaveBeenCalled();

      await user.click(screen.getByRole('option', { name: 'Japan' }));
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.calls[0][0]).toEqual(['au', 'fr', 'jp']);
      expect(screen.getByRole('dialog')).not.toBe(null);
      expect(input).toHaveFocus();
    });
  });

  describe('closing', () => {
    it('closes only the select when Escape is pressed in the input inside a dialog', async () => {
      const { user } = await render(
        <Dialog.Root defaultOpen>
          <Dialog.Portal>
            <Dialog.Popup data-testid="dialog">
              <Test />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>,
      );
      await user.click(screen.getByTestId('trigger'));
      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await user.keyboard('ja');

      await user.keyboard('[Escape]');

      await waitFor(() => {
        expect(screen.queryByRole('searchbox', { name: 'Filter countries' })).toBe(null);
      });
      expect(screen.getByTestId('dialog')).toBeInTheDocument();
      expect(screen.getByTestId('trigger')).toHaveFocus();
    });

    it.skipIf(isJSDOM)(
      'opens at the selected option when reopened during the exit animation',
      async () => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
        const style = document.createElement('style');
        style.textContent =
          '@keyframes select-filter-exit{to{opacity:0}}[role="dialog"][data-ending-style]{animation:select-filter-exit 10s linear}';
        document.head.appendChild(style);
        onTestFinished(() => style.remove());

        const { user } = await render(<Test root={{ defaultValue: 'de' }} />);
        const trigger = screen.getByTestId('trigger');
        await user.click(trigger);
        const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
        await waitFor(() => {
          expect(input).toHaveFocus();
        });
        await user.keyboard('ja');

        await user.keyboard('[Escape]');
        await waitFor(() => {
          expect(screen.getByRole('dialog')).toHaveAttribute('data-ending-style');
        });
        await user.click(trigger);

        await waitFor(() => {
          expect(screen.getByRole('dialog')).toHaveAttribute('data-open');
        });
        expect(input).toHaveValue('');
        await waitFor(() => {
          expect(screen.getByRole('option', { name: 'Germany' })).toHaveAttribute(
            'data-highlighted',
          );
        });
      },
    );

    it.skipIf(isJSDOM)(
      'does not highlight the selected option during the exit after the query was cleared',
      async () => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
        const style = document.createElement('style');
        style.textContent =
          '[role="dialog"]{transition:opacity 200ms}[role="dialog"][data-ending-style]{opacity:0}';
        document.head.appendChild(style);
        onTestFinished(() => style.remove());

        const { user } = await render(<Test root={{ defaultValue: 'de' }} />);
        await user.click(screen.getByTestId('trigger'));
        const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
        await waitFor(() => {
          expect(input).toHaveFocus();
        });
        await user.keyboard('a[Backspace]');
        expect(input).toHaveValue('');
        expect(screen.getByRole('option', { name: 'Germany' })).not.toHaveAttribute(
          'data-highlighted',
        );

        const highlightedWhileClosing: string[] = [];
        const observer = new MutationObserver(() => {
          const option = document.querySelector('[role="option"][data-highlighted]');
          if (option) {
            highlightedWhileClosing.push(option.textContent ?? '');
          }
        });
        observer.observe(document.body, { subtree: true, attributes: true, childList: true });
        onTestFinished(() => observer.disconnect());

        await user.keyboard('[Escape]');
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
        expect(highlightedWhileClosing).toEqual([]);
      },
    );
  });

  describe('multiple selection', () => {
    async function selectJapanWhileFiltering(provider?: Partial<Select.FilterProvider.Props>) {
      const { user } = await render(
        <Test root={{ defaultOpen: true, multiple: true }} provider={provider} />,
      );
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await user.keyboard('jap');
      expect(screen.getAllByRole('option')).toHaveLength(1);
      await user.click(screen.getByRole('option', { name: 'Japan' }));
      return input;
    }

    it('clears the query after an item press and reports it as an item press', async () => {
      const onValueChange = vi.fn();
      const input = await selectJapanWhileFiltering({ onValueChange });

      expect(input).toHaveValue('');
      expect(screen.getAllByRole('option')).toHaveLength(4);
      const lastCall = onValueChange.mock.calls[onValueChange.mock.calls.length - 1];
      expect(lastCall[0]).toBe('');
      expect(lastCall[1].reason).toBe('input-clear');
      expect(lastCall[1].isItemPress).toBe(true);
    });

    it('keeps the query when the item press clear is canceled', async () => {
      const input = await selectJapanWhileFiltering({
        onValueChange(value, eventDetails) {
          if (eventDetails.isItemPress) {
            eventDetails.cancel();
          }
        },
      });

      expect(input).toHaveValue('jap');
      expect(screen.getAllByRole('option')).toHaveLength(1);
      expect(screen.getByRole('option', { name: 'Japan' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
    });

    it('highlights an option deselected from the middle of the value once the query clears', async () => {
      const { user } = await render(
        <Test root={{ defaultOpen: true, multiple: true, defaultValue: ['au', 'fr', 'jp'] }} />,
      );
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.keyboard('fra[ArrowDown][Enter]');

      expect(input).toHaveValue('');
      const france = screen.getByRole('option', { name: 'France' });
      expect(france).toHaveAttribute('aria-selected', 'false');
      await waitFor(() => {
        expect(input).toHaveAttribute('aria-activedescendant', france.id);
      });
    });

    it('keeps a whitespace-only query when an option is pressed', async () => {
      const { user } = await render(
        <Test root={{ defaultOpen: true, multiple: true }} provider={{ defaultValue: ' ' }} />,
      );
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      expect(input).toHaveValue(' ');

      await user.click(screen.getByRole('option', { name: 'France' }));

      expect(screen.getByRole('option', { name: 'France' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      expect(input).toHaveValue(' ');
    });

    it.each([
      { name: 'uncontrolled', root: { defaultOpen: true } },
      { name: 'controlled', root: { open: true } },
    ])(
      'keeps the toggled item highlighted after the query clears when `open` is $name',
      async ({ root }) => {
        const { user } = await render(<Test root={{ ...root, multiple: true }} />);
        const input = screen.getByRole('searchbox', { name: 'Filter countries' });
        await waitFor(() => {
          expect(input).toHaveFocus();
        });

        await user.keyboard('ger');
        await user.keyboard('[ArrowDown]');
        expect(input).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole('option', { name: 'Germany' }).id,
        );

        await user.keyboard('[Enter]');
        expect(input).toHaveValue('');
        expect(screen.getAllByRole('option')).toHaveLength(4);
        await waitFor(() => {
          expect(input).toHaveAttribute(
            'aria-activedescendant',
            screen.getByRole('option', { name: 'Germany' }).id,
          );
        });
      },
    );

    it('keeps a toggled null item highlighted after the query clears', async () => {
      const { user } = await render(
        <Select.FilterProvider>
          <Select.Root defaultOpen multiple>
            <Select.Trigger />
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Input aria-label="Filter items" />
                  <Select.List>
                    <Select.Item value="a">Alpha</Select.Item>
                    <Select.Item value={null}>Nothing</Select.Item>
                    <Select.Item value="b">Beta</Select.Item>
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>,
      );
      const input = screen.getByRole('searchbox', { name: 'Filter items' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.keyboard('Nothing');
      await user.keyboard('[ArrowDown][Enter]');
      expect(input).toHaveValue('');
      await waitFor(() => {
        expect(input).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole('option', { name: 'Nothing' }).id,
        );
      });
    });

    it('does not restore the toggled item when the query clears again', async () => {
      const { user } = await render(<Test root={{ defaultOpen: true, multiple: true }} />);
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.keyboard('ger');
      await user.keyboard('[ArrowDown][Enter]');
      await waitFor(() => {
        expect(input).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole('option', { name: 'Germany' }).id,
        );
      });

      await user.keyboard('x');
      expect(input).not.toHaveAttribute('aria-activedescendant');
      await user.keyboard('[Backspace]');
      await act(async () => {
        await Promise.resolve();
      });
      expect(input).toHaveValue('');
      expect(input).not.toHaveAttribute('aria-activedescendant');
    });

    it('keeps a deselected item highlighted after the query clears', async () => {
      const { user } = await render(
        <Test root={{ defaultOpen: true, multiple: true, defaultValue: ['de'] }} />,
      );
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.keyboard('ger');
      await user.keyboard('[ArrowDown][Enter]');
      expect(input).toHaveValue('');
      expect(screen.getByRole('option', { name: 'Germany' })).toHaveAttribute(
        'aria-selected',
        'false',
      );
      await waitFor(() => {
        expect(input).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole('option', { name: 'Germany' }).id,
        );
      });
    });
  });

  describe('keyboard', () => {
    it.each([
      { key: 'ArrowDown', position: 'first', name: 'Australia' },
      { key: 'ArrowUp', position: 'last', name: 'Japan' },
    ])('highlights the $position option when $key opens the popup', async ({ key, name }) => {
      const { user } = await render(<Test />);
      await act(async () => screen.getByTestId('trigger').focus());
      await user.keyboard(`[${key}]`);

      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name }).id,
      );
    });

    it('highlights the first visible option when opened with the keyboard', async () => {
      const { user } = await render(<Test />);
      const trigger = screen.getByTestId('trigger');
      await act(async () => trigger.focus());
      await user.keyboard('[Enter]');

      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Australia' }).id,
      );
      expect(screen.getByRole('option', { name: 'Australia' })).toHaveAttribute('data-highlighted');
    });

    it.each([
      { name: 'initially open', initialOpen: true },
      { name: 'opened by the parent', initialOpen: false },
    ])(
      'selects the highlighted option with Enter when `open` is controlled and $name',
      async ({ initialOpen }) => {
        function ControlledTest() {
          const [open, setOpen] = React.useState(initialOpen);
          return (
            <React.Fragment>
              <button type="button" onClick={() => setOpen(true)}>
                Open externally
              </button>
              <Test root={{ open, onOpenChange: setOpen }} provider={{ autoHighlight: 'always' }} />
            </React.Fragment>
          );
        }

        const { user } = await render(<ControlledTest />);
        if (!initialOpen) {
          await user.click(screen.getByRole('button', { name: 'Open externally' }));
        }

        const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
        const australia = screen.getByRole('option', { name: 'Australia' });
        await waitFor(() => {
          expect(input).toHaveFocus();
        });
        await waitFor(() => {
          expect(input).toHaveAttribute('aria-activedescendant', australia.id);
        });
        expect(australia).toHaveAttribute('aria-selected', 'false');
        expect(screen.getByTestId('value').textContent).toBe('');

        await user.keyboard('[Enter]');

        expect(screen.getByTestId('value').textContent).toBe('Australia');
      },
    );

    it.each([
      { name: 'uncontrolled', root: { defaultOpen: true } },
      { name: 'controlled', root: { open: true } },
    ])(
      'relays ArrowDown on the open trigger to the input when `open` is $name',
      async ({ root }) => {
        const { user } = await render(<Test root={{ ...root, modal: false }} />);
        const input = screen.getByRole('searchbox', { name: 'Filter countries' });
        // The popup focuses the input one frame after it opens. Wait for this focus, so that it
        // does not move focus off the trigger later.
        await waitFor(() => {
          expect(input).toHaveFocus();
        });
        const trigger = screen.getByTestId('trigger');
        await act(async () => trigger.focus());
        expect(trigger).toHaveFocus();
        expect(input).not.toHaveAttribute('aria-activedescendant');

        await user.keyboard('[ArrowDown]');

        expect(input).toHaveFocus();
        expect(input).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole('option', { name: 'Australia' }).id,
        );
      },
    );

    it('highlights the selected option when opened with the keyboard', async () => {
      const { user } = await render(<Test root={{ defaultValue: 'de' }} />);
      await act(async () => screen.getByTestId('trigger').focus());
      await user.keyboard('[ArrowDown]');

      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await waitFor(() => {
        expect(input).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole('option', { name: 'Germany' }).id,
        );
      });

      await user.keyboard('[ArrowDown]');
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Japan' }).id,
      );
    });

    it('highlights the selected option when opened with a pointer', async () => {
      const { user } = await render(<Test root={{ defaultValue: 'de' }} />);
      await user.click(screen.getByTestId('trigger'));

      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Germany' })).toHaveAttribute('data-highlighted');
      });
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Germany' }).id,
      );
    });

    it('keeps the input highlighted on a pointer open after keyboard interaction', async () => {
      const { user } = await render(<Test root={{ defaultValue: 'de' }} />);
      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);
      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await waitFor(() => {
        expect(input).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole('option', { name: 'Germany' }).id,
        );
      });
      expect(input).toHaveAttribute('data-highlighted');

      await user.keyboard('[ArrowDown]');
      expect(input).not.toHaveAttribute('data-highlighted');

      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });

      await user.click(trigger);
      const reopenedInput = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(reopenedInput).toHaveFocus();
      });
      await waitFor(() => {
        expect(reopenedInput).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole('option', { name: 'Germany' }).id,
        );
      });
      expect(reopenedInput).toHaveAttribute('data-highlighted');
    });

    it.skipIf(isJSDOM)('scrolls the selected option into view on open', async () => {
      const manyCountries = Array.from({ length: 60 }, (_, index) => ({
        value: `c${index}`,
        label: `Country ${index}`,
      }));
      const { user } = await render(
        <Select.FilterProvider>
          <Select.Root items={manyCountries} defaultValue="c50">
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Input aria-label="Filter countries" />
                  <Select.List data-testid="list" style={{ maxHeight: 100, overflow: 'auto' }}>
                    {manyCountries.map((country) => (
                      <Select.Item key={country.value} value={country.value} style={{ height: 20 }}>
                        <Select.ItemText>{country.label}</Select.ItemText>
                      </Select.Item>
                    ))}
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>,
      );
      await user.click(screen.getByTestId('trigger'));

      const selected = await screen.findByRole('option', { name: 'Country 50' });
      const list = screen.getByTestId('list');
      await waitFor(() => {
        expect(list.scrollTop).toBeGreaterThan(0);
      });
      const listRect = list.getBoundingClientRect();
      const selectedRect = selected.getBoundingClientRect();
      expect(selectedRect.top).toBeGreaterThanOrEqual(listRect.top);
      expect(selectedRect.bottom).toBeLessThanOrEqual(listRect.bottom);
    });

    it('navigates from the first visible option after typing when a value is selected', async () => {
      const { user } = await render(<Test root={{ defaultValue: 'de' }} />);
      await user.click(screen.getByTestId('trigger'));
      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      // The selected option sat at index 2; the cursor must not start from there.
      await user.keyboard('j');
      expect(screen.getAllByRole('option')).toHaveLength(1);
      await user.keyboard('[ArrowDown]');
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Japan' }).id,
      );

      await user.keyboard('[Backspace]a');
      expect(screen.getAllByRole('option')).toHaveLength(4);
      await user.keyboard('[ArrowDown]');
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Australia' }).id,
      );
      await user.keyboard('[ArrowUp][ArrowUp]');
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Japan' }).id,
      );
    });

    it('returns to the input from the first option on ArrowUp', async () => {
      const { user } = await render(<Test />);
      await act(async () => screen.getByTestId('trigger').focus());
      await user.keyboard('[Enter]');

      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await user.keyboard('[ArrowDown]');
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'France' }).id,
      );
      expect(input).not.toHaveAttribute('data-highlighted');
      await user.keyboard('[ArrowUp][ArrowUp]');
      expect(input).not.toHaveAttribute('aria-activedescendant');
      expect(input).toHaveFocus();
      expect(input).toHaveAttribute('data-highlighted');
    });

    it('selects the highlighted option with Enter, closes, and returns focus to the trigger', async () => {
      const onValueChange = vi.fn();
      const { user } = await render(<Test root={{ onValueChange }} />);
      const trigger = screen.getByTestId('trigger');
      await act(async () => trigger.focus());
      await user.keyboard('[Enter]');

      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await user.keyboard('ger');
      await user.keyboard('[ArrowDown][Enter]');

      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.calls[0][0]).toBe('de');
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
      expect(screen.getByTestId('value')).toHaveTextContent('Germany');
    });

    it('closes on Escape and returns focus to the trigger', async () => {
      const { user } = await render(<Test />);
      const trigger = screen.getByTestId('trigger');
      await user.click(trigger);
      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
    });
  });

  describe('prop: autoHighlight', () => {
    it('highlights the first visible match when the query replaces a hidden one', async () => {
      const onValueChange = vi.fn();
      const { user } = await render(
        <Select.FilterProvider autoHighlight>
          <Select.Root defaultOpen onValueChange={(value) => onValueChange(value)}>
            <Select.Trigger />
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Input aria-label="Filter actions" />
                  <Select.List>
                    <Select.Item value="archive" style={{ display: 'none' }}>
                      Archive
                    </Select.Item>
                    <Select.Item value="browse">Browse</Select.Item>
                    <Select.Item value="backup">Backup</Select.Item>
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>,
      );

      const input = screen.getByLabelText('Filter actions');
      await user.type(input, 'a');
      expect(screen.getByRole('option', { name: 'Backup' })).toHaveAttribute('data-highlighted');

      fireEvent.change(input, { target: { value: 'b' } });
      await flushMicrotasks();
      expect(screen.getByRole('option', { name: 'Browse' })).toHaveAttribute('data-highlighted');

      await user.keyboard('[Enter]');
      expect(onValueChange.mock.calls).toEqual([['browse']]);
    });

    it('highlights the first match after typing and keeps the input out of the loop', async () => {
      const { user } = await render(
        <Test root={{ defaultOpen: true }} provider={{ autoHighlight: true }} />,
      );
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      expect(input).not.toHaveAttribute('aria-activedescendant');

      await user.keyboard('an');
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'France' }).id,
      );

      // With `allowEscape` off, ArrowUp from the first match stays on an option.
      await user.keyboard('[ArrowUp]');
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Japan' }).id,
      );
    });

    it('reports the highlighted value and index with the reason for each change', async () => {
      const onItemHighlighted = vi.fn();
      const { user } = await render(<Test root={{ onItemHighlighted }} />);
      const reports = () =>
        onItemHighlighted.mock.calls.map(([value, details]) => [
          value,
          details.reason,
          details.index,
        ]);
      await act(async () => screen.getByTestId('trigger').focus());
      await user.keyboard('[ArrowDown]');
      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveAttribute('aria-activedescendant');
      });
      await user.keyboard('[ArrowDown]');
      const japan = screen.getByRole('option', { name: 'Japan' });
      await hoverItem(user, japan);
      await waitFor(() => {
        expect(japan).toHaveAttribute('data-highlighted');
      });
      await user.unhover(japan);
      await waitFor(() => {
        expect(japan).not.toHaveAttribute('data-highlighted');
      });
      // Typing leaves only Japan, at index 0.
      await user.keyboard('jap[ArrowDown]');
      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });

      expect(reports()).toEqual([
        ['au', REASONS.none, 0],
        ['fr', REASONS.keyboard, 1],
        ['jp', REASONS.pointer, 3],
        [undefined, REASONS.pointer, -1],
        ['jp', REASONS.keyboard, 0],
        [undefined, REASONS.none, -1],
      ]);
    });

    it('reports only the selected option on a keyboard reopen after typing', async () => {
      const onItemHighlighted = vi.fn();
      const { user } = await render(<Test root={{ defaultValue: 'jp', onItemHighlighted }} />);
      const trigger = screen.getByTestId('trigger');
      await user.click(trigger);
      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await user.keyboard('a');
      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });
      await act(async () => trigger.focus());
      onItemHighlighted.mockClear();

      await user.keyboard('[ArrowDown]');

      const reopenedInput = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(reopenedInput).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole('option', { name: 'Japan' }).id,
        );
      });
      expect(onItemHighlighted.mock.calls.map(([value]) => value)).toEqual(['jp']);
    });

    it('reports the first match once the filtered options settle', async () => {
      const onItemHighlighted = vi.fn();
      const { user } = await render(
        <Test root={{ defaultOpen: true, onItemHighlighted }} provider={{ autoHighlight: true }} />,
      );
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      // Germany moves into index 0 as the options before it unmount.
      await user.keyboard('g');
      expect(onItemHighlighted.mock.calls.map(([value]) => value)).toEqual(['de']);
    });

    it('reports the option that filtering moves into the highlighted index', async () => {
      const onItemHighlighted = vi.fn();
      const { user } = await render(
        <Test root={{ defaultOpen: true, onItemHighlighted }} provider={{ autoHighlight: true }} />,
      );
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.keyboard('a');
      expect(onItemHighlighted.mock.calls.map(([value]) => value)).toEqual(['au']);

      // "an" filters out Australia, so France takes index 0.
      await user.keyboard('n');
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'France' }).id,
      );
      expect(onItemHighlighted.mock.calls.map(([value]) => value)).toEqual(['au', 'fr']);
      expect(onItemHighlighted.mock.calls[1][1].index).toBe(0);
    });

    it("always highlights the first visible option with 'always'", async () => {
      const { user } = await render(
        <Test root={{ defaultOpen: true }} provider={{ autoHighlight: 'always' }} />,
      );
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole('option', { name: 'Australia' }).id,
        );
      });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.keyboard('ger');
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Germany' }).id,
      );

      await user.keyboard('[Backspace][Backspace][Backspace]');
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Australia' }).id,
      );
    });
  });

  describe('prop: readOnly and disabled', () => {
    it('does not commit a highlighted option with Enter while read-only', async () => {
      const onValueChange = vi.fn();
      const { user } = await render(<Test root={{ readOnly: true, onValueChange }} />);
      await act(async () => screen.getByTestId('trigger').focus());
      await user.keyboard('[Enter]');
      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Australia' }).id,
      );

      await user.keyboard('[Enter]');
      expect(onValueChange).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog')).not.toBe(null);
      expect(screen.getByRole('listbox')).toHaveAttribute('aria-readonly', 'true');
    });

    it('disables the filter controls when the root is disabled', async () => {
      await render(
        <Test root={{ defaultOpen: true, disabled: true }} provider={{ defaultValue: 'a' }} />,
      );
      expect(screen.getByRole('searchbox', { name: 'Filter countries' })).toBeDisabled();
      expect(screen.getByLabelText('Clear filter')).toBeDisabled();
    });
  });

  describe('focus', () => {
    it.each([
      { name: 'modal', modal: true },
      { name: 'non-modal', modal: false },
    ])('closes and moves focus past the popup on Tab from a $name select', async ({ modal }) => {
      const { user } = await render(
        <div>
          <Test root={{ modal }} provider={{ defaultValue: 'a' }} />
          <input data-testid="after" />
        </div>,
      );
      await act(async () => screen.getByTestId('trigger').focus());
      await user.keyboard('[Enter]');

      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.tab();
      await waitFor(() => {
        expect(screen.getByTestId('after')).toHaveFocus();
      });
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });
    });

    it('closes and returns focus to the trigger on Shift+Tab from the input', async () => {
      const { user } = await render(<Test root={{ defaultOpen: true }} />);

      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.tab({ shift: true });
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });
      await waitFor(() => {
        expect(screen.getByTestId('trigger')).toHaveFocus();
      });
    });

    it('keeps focus on the input when the Shift+Tab close is canceled', async () => {
      const { user } = await render(
        <Test
          root={{
            defaultOpen: true,
            onOpenChange(open, eventDetails) {
              if (eventDetails.reason === 'focus-out') {
                eventDetails.cancel();
              }
            },
          }}
        />,
      );
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.tab({ shift: true });
      expect(screen.getByRole('dialog')).not.toBe(null);
      expect(input).toHaveFocus();
    });

    it('keeps focus on the input when an option is pressed in multiple mode', async () => {
      const { user } = await render(<Test root={{ defaultOpen: true, multiple: true }} />);
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.click(screen.getByRole('option', { name: 'France' }));
      expect(screen.getByRole('option', { name: 'France' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      expect(input).toHaveFocus();
    });
  });

  describe.skipIf(!isJSDOM)('drag to select', () => {
    const { render: renderFakeTimers, clock } = createRenderer({
      clockOptions: { shouldAdvanceTime: true },
    });

    clock.withFakeTimers();

    it('keeps focus on the input after drag-to-select', async () => {
      // React 18 reports the fake clock's timer updates outside `act`.
      ignoreActWarnings();
      await renderFakeTimers(<Test root={{ multiple: true, highlightItemOnHover: false }} />);
      fireEvent.mouseDown(screen.getByTestId('trigger'));
      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      const option = screen.getByRole('option', { name: 'Germany' });
      fireEvent.pointerEnter(option, { pointerType: 'mouse' });
      fireEvent.pointerMove(option, { pointerType: 'mouse', buttons: 1, movementY: 8 });
      // Releasing over an unselected option only commits once the selection delay has passed.
      await act(async () => {
        await clock.tickAsync(450);
      });
      fireEvent.mouseUp(option);

      expect(option).toHaveAttribute('aria-selected', 'true');
      expect(input).toHaveFocus();
    });
  });

  describe('typing on the closed trigger', () => {
    it('selects the matching item without opening, like a plain select', async () => {
      const onValueChange = vi.fn();
      const { user } = await render(<Test root={{ onValueChange }} />);
      await act(() => screen.getByTestId('trigger').focus());

      await user.keyboard('j');

      expect(onValueChange).toHaveBeenCalledExactlyOnceWith('jp', expect.anything());
      expect(screen.getByTestId('value')).toHaveTextContent('Japan');
      expect(screen.queryByRole('dialog')).toBe(null);
    });

    it('selects an item the query kept after closing does not match', async () => {
      const { user } = await render(<Test provider={{ value: 'jap' }} />);
      await act(() => screen.getByTestId('trigger').focus());

      await user.keyboard('f');

      expect(screen.getByTestId('value')).toHaveTextContent('France');
    });

    it('opens with an empty query afterwards', async () => {
      const { user } = await render(<Test />);
      const trigger = screen.getByTestId('trigger');
      await act(() => trigger.focus());
      await user.keyboard('j');

      await user.click(trigger);

      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      expect(input).toHaveValue('');
      expect(screen.getAllByRole('option')).toHaveLength(4);
    });

    it.skipIf(isJSDOM)(
      'does not select a matching item when typing in the input while it animates out',
      async () => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
        const style = document.createElement('style');
        style.textContent =
          '@keyframes select-filter-exit{to{opacity:0}}[role="dialog"][data-ending-style]{animation:select-filter-exit 10s linear}';
        document.head.appendChild(style);
        onTestFinished(() => style.remove());

        const onValueChange = vi.fn();
        const { user } = await render(<Test root={{ onValueChange }} />);
        await user.click(screen.getByTestId('trigger'));
        const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
        await waitFor(() => {
          expect(input).toHaveFocus();
        });
        await user.keyboard('[Escape]');
        await waitFor(() => {
          expect(screen.getByRole('dialog')).toHaveAttribute('data-ending-style');
        });
        if (platform.engine.webkit) {
          // The closing popup blurs its input in WebKit, but the user can still press it again.
          await act(async () => input.focus());
        }
        expect(input).toHaveFocus();

        await user.keyboard('j');

        expect(onValueChange).not.toHaveBeenCalled();
      },
    );
  });

  describe('disabled options', () => {
    function DisabledTest(props: { onValueChange: () => void }) {
      return (
        <Select.FilterProvider>
          <Select.Root defaultOpen onValueChange={props.onValueChange}>
            <Select.Trigger />
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Input aria-label="Filter" />
                  <Select.List>
                    <Select.Item value="a" disabled>
                      Apple
                    </Select.Item>
                    <Select.Item value="b">Banana</Select.Item>
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>
      );
    }

    it('does not select or close on a click', async () => {
      const onValueChange = vi.fn();
      const { user } = await render(<DisabledTest onValueChange={onValueChange} />);

      await user.click(screen.getByRole('option', { name: 'Apple' }));

      expect(onValueChange).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog')).toBeVisible();
    });

    it('does not select or close on Enter while highlighted', async () => {
      const onValueChange = vi.fn();
      const { user } = await render(<DisabledTest onValueChange={onValueChange} />);
      const input = screen.getByRole('searchbox', { name: 'Filter' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await user.keyboard('[ArrowDown]');
      expect(input).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Apple' }).id,
      );

      await user.keyboard('[Enter]');

      expect(onValueChange).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog')).toBeVisible();
    });

    it('filters a disabled option like any other', async () => {
      const { user } = await render(<DisabledTest onValueChange={() => {}} />);
      const input = screen.getByRole('searchbox', { name: 'Filter' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });

      await user.keyboard('app');

      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Apple']);
    });
  });

  describe('screen reader focus on the list', () => {
    // Safari VoiceOver focuses the list as its cursor moves onto it, without pointer events.
    async function focusList(root?: Partial<Select.Root.Props<string, boolean>>) {
      const view = await render(<Test root={{ defaultOpen: true, ...root }} />);
      const input = screen.getByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      const list = screen.getByRole('listbox');
      await act(async () => list.focus());
      expect(list).toHaveFocus();
      return { ...view, input, list };
    }

    it('moves the highlight in place and points the list at it', async () => {
      const { user, list } = await focusList();
      expect(list).not.toHaveAttribute('aria-activedescendant');

      await user.keyboard('[ArrowDown]');
      expect(list).toHaveFocus();
      expect(list).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Australia' }).id,
      );

      await user.keyboard('[ArrowDown]');
      expect(list).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'France' }).id,
      );
    });

    it('moves the highlight in place with Ctrl+N and Ctrl+P on Apple platforms', async () => {
      setApplePlatform(true);
      onTestFinished(() => {
        setApplePlatform(undefined);
      });
      const { user, list } = await focusList();
      expect(list).not.toHaveAttribute('aria-activedescendant');

      await user.keyboard('{Control>}n{/Control}');
      expect(list).toHaveFocus();
      expect(list).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Australia' }).id,
      );

      await user.keyboard('{Control>}n{/Control}{Control>}p{/Control}');
      expect(list).toHaveFocus();
      expect(list).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Australia' }).id,
      );
    });

    it.each([
      { platform: 'Apple platforms', apple: true },
      { platform: 'other platforms', apple: false },
    ])('hands Ctrl+Space to the input instead of selecting on $platform', async ({ apple }) => {
      setApplePlatform(apple);
      onTestFinished(() => {
        setApplePlatform(undefined);
      });
      const onValueChange = vi.fn();
      const { user, input, list } = await focusList({ onValueChange });
      await user.keyboard('[ArrowDown]');
      expect(list).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Australia' }).id,
      );

      await user.keyboard('{Control>} {/Control}');

      expect(onValueChange).not.toHaveBeenCalled();
      expect(screen.getByRole('listbox')).toBeVisible();
      expect(input).toHaveFocus();
    });

    it('hands focus to the input when Control is pressed on its own on other platforms', async () => {
      setApplePlatform(false);
      onTestFinished(() => {
        setApplePlatform(undefined);
      });
      const { user, input, list } = await focusList();
      expect(list).toHaveFocus();

      await user.keyboard('{Control}');

      expect(input).toHaveFocus();
    });

    it('selects the highlighted option with Enter', async () => {
      const onValueChange = vi.fn();
      const { user } = await focusList({ onValueChange });

      await user.keyboard('[ArrowDown][ArrowDown][Enter]');

      expect(onValueChange).toHaveBeenCalledExactlyOnceWith('fr', expect.anything());
    });

    it('jumps to the first and last options with Home and End', async () => {
      const { user, list } = await focusList();
      await user.keyboard('[ArrowDown][End]');
      expect(list).toHaveFocus();
      expect(list).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Japan' }).id,
      );

      await user.keyboard('[Home]');
      expect(list).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Australia' }).id,
      );
    });

    it('selects the highlighted option with Space', async () => {
      const onValueChange = vi.fn();
      const { user } = await focusList({ onValueChange });

      await user.keyboard('[ArrowDown][ArrowDown][Space]');

      expect(onValueChange).toHaveBeenCalledExactlyOnceWith('fr', expect.anything());
    });

    it('moves a typed character into the input', async () => {
      const { user, input } = await focusList();

      await user.keyboard('g');

      expect(input).toHaveFocus();
      expect(input).toHaveValue('g');
      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
        'Germany',
      ]);
    });

    it('moves a character typed on a focused option into the input', async () => {
      const { user, input } = await focusList();
      const option = screen.getByRole('option', { name: 'France' });
      await act(async () => option.focus());
      expect(option).toHaveFocus();

      await user.keyboard('g');

      expect(input).toHaveFocus();
      expect(input).toHaveValue('g');
    });

    it('returns focus to the input when the highlight steps out past the first option', async () => {
      const { user, input, list } = await focusList();
      await user.keyboard('[ArrowDown]');
      expect(list).toHaveAttribute('aria-activedescendant');

      await user.keyboard('[ArrowUp]');

      expect(input).toHaveFocus();
      expect(input).not.toHaveAttribute('aria-activedescendant');
    });
  });

  describe('query lifecycle', () => {
    it.skipIf(isJSDOM)(
      'keeps externally filtered options while the popup animates out',
      async () => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
        const style = document.createElement('style');
        style.textContent =
          '@keyframes select-filter-exit{to{opacity:0}}[role="dialog"][data-ending-style]{animation:select-filter-exit 10s linear}';
        document.head.appendChild(style);
        onTestFinished(() => style.remove());
        const onQueryChange = vi.fn();

        function ExternalFilter() {
          const [query, setQuery] = React.useState('');
          // Matches the country code, which the built-in filter wouldn't match in the label.
          const results = countries.filter((country) => country.value.includes(query));
          return (
            <Test
              items={results}
              provider={{
                filter: null,
                value: query,
                onValueChange(nextQuery, details) {
                  onQueryChange(nextQuery, details.reason);
                  setQuery(nextQuery);
                },
              }}
            />
          );
        }

        const { user } = await render(<ExternalFilter />);
        await user.click(screen.getByTestId('trigger'));
        const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
        await waitFor(() => {
          expect(input).toHaveFocus();
        });
        await user.keyboard('jp');
        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
          'Japan',
        ]);

        await user.keyboard('[Escape]');
        const popup = screen.getByRole('dialog');
        await waitFor(() => {
          expect(popup).toHaveAttribute('data-ending-style');
        });
        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
          'Japan',
        ]);
        expect(onQueryChange).not.toHaveBeenCalledWith('', 'popup-close');

        popup.getAnimations().forEach((animation) => animation.finish());
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
        expect(onQueryChange).toHaveBeenLastCalledWith('', 'popup-close');
      },
    );

    it('clears the query when the popup closes', async () => {
      const onQueryChange = vi.fn();
      const { user } = await render(<Test provider={{ onValueChange: onQueryChange }} />);
      const trigger = screen.getByTestId('trigger');
      await user.click(trigger);

      const input = await screen.findByRole('searchbox', { name: 'Filter countries' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await user.keyboard('jap');
      onQueryChange.mockClear();

      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });
      expect(onQueryChange).toHaveBeenCalledTimes(1);
      expect(onQueryChange.mock.calls[0][0]).toBe('');
      expect(onQueryChange.mock.calls[0][1].reason).toBe('popup-close');

      await user.click(trigger);
      const reopenedInput = await screen.findByRole('searchbox', { name: 'Filter countries' });
      expect(reopenedInput).toHaveValue('');
      expect(screen.getAllByRole('option')).toHaveLength(4);
    });

    it('keeps a controlled query across a close', async () => {
      function Controlled() {
        const [query, setQuery] = React.useState('jap');
        return (
          <Test
            provider={{
              value: query,
              onValueChange(nextQuery, details) {
                if (details.reason !== 'popup-close') {
                  setQuery(nextQuery);
                }
              },
            }}
          />
        );
      }

      const { user } = await render(<Controlled />);
      const trigger = screen.getByTestId('trigger');
      await user.click(trigger);
      await screen.findByRole('searchbox', { name: 'Filter countries' });
      expect(screen.getAllByRole('option')).toHaveLength(1);

      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBe(null);
      });

      await user.click(trigger);
      const reopenedInput = await screen.findByRole('searchbox', { name: 'Filter countries' });
      expect(reopenedInput).toHaveValue('jap');
      expect(screen.getAllByRole('option')).toHaveLength(1);
    });
  });

  describe('forms', () => {
    it('serializes the value through itemToStringValue while the selected option is filtered out', async () => {
      const items = [
        { country: 'Canada', code: 'CA' },
        { country: 'Australia', code: 'AU' },
      ];
      const { user } = await render(
        <Select.FilterProvider>
          <Select.Root
            name="country"
            defaultOpen
            defaultValue={items[0]}
            itemToStringLabel={(item) => item.country}
            itemToStringValue={(item) => item.code}
          >
            <Select.Trigger>
              <Select.Value data-testid="value" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Input aria-label="Filter" />
                  <Select.List>
                    {items.map((item) => (
                      <Select.Item key={item.code} value={item}>
                        {item.country}
                      </Select.Item>
                    ))}
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>,
      );

      const hiddenInput = screen.getByRole('textbox', { hidden: true });
      expect(hiddenInput).toHaveValue('CA');

      const input = screen.getByRole('searchbox', { name: 'Filter' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await user.keyboard('aus');
      expect(screen.queryByRole('option', { name: 'Canada' })).toBe(null);
      expect(hiddenInput).toHaveValue('CA');
      expect(screen.getByTestId('value')).toHaveTextContent('Canada');

      await user.click(screen.getByRole('option', { name: 'Australia' }));
      await waitFor(() => {
        expect(hiddenInput).toHaveValue('AU');
      });
    });

    it('works inside a Field with the label naming the dialog and the list', async () => {
      await render(
        <Field.Root>
          <Field.Label>Region</Field.Label>
          <Select.FilterProvider>
            <Select.Root defaultOpen>
              <Select.Trigger>
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Input aria-label="Filter" />
                    <Select.List>
                      <Select.Item value="eu">Europe</Select.Item>
                    </Select.List>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Select.FilterProvider>
        </Field.Root>,
      );

      expect(screen.getByRole('dialog', { name: 'Region' })).not.toBe(null);
      expect(screen.getByRole('listbox', { name: 'Region' })).not.toBe(null);
    });
  });

  describe.skipIf(isJSDOM)('scroll arrows', () => {
    it('hides the down arrow once the filtered list no longer scrolls', async () => {
      const { user } = await render(
        <Select.FilterProvider>
          <Select.Root defaultOpen>
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Input aria-label="Filter" />
                  <Select.ScrollUpArrow data-testid="up" />
                  <Select.List style={{ maxHeight: 40, overflowY: 'auto' }}>
                    {countries.map((country) => (
                      <Select.Item key={country.value} value={country.value} style={{ height: 30 }}>
                        {country.label}
                      </Select.Item>
                    ))}
                  </Select.List>
                  <Select.ScrollDownArrow data-testid="down" />
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>,
      );

      const input = screen.getByRole('searchbox', { name: 'Filter' });
      await waitFor(() => {
        expect(input).toHaveFocus();
      });
      await waitFor(() => {
        expect(screen.getByTestId('down')).toHaveAttribute('data-visible');
      });

      await user.keyboard('jap');
      await waitFor(() => {
        expect(screen.queryByTestId('down')).toBe(null);
      });
    });
  });
});
