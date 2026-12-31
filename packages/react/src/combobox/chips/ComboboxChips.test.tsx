import { expect, vi, describe, it } from 'vitest';
import * as ReactDOM from 'react-dom';
import { Combobox } from '@base-ui/react/combobox';
import { fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, describeConformance } from '#test-utils';
import { Field } from '@base-ui/react/field';

describe('<Combobox.Chips />', () => {
  const { render } = createRenderer();

  describeConformance(<Combobox.Chips />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(<Combobox.Root>{node}</Combobox.Root>);
    },
  }));

  it('does not set role="toolbar" when there are no chips', async () => {
    await render(
      <Combobox.Root multiple>
        <Combobox.Chips data-testid="chips" />
      </Combobox.Root>,
    );

    const chips = screen.getByTestId('chips');
    expect(chips).not.toHaveAttribute('role');
  });

  it('sets role="toolbar" when there is at least one chip', async () => {
    await render(
      <Combobox.Root multiple defaultValue={['apple']}>
        <Combobox.Chips data-testid="chips">
          <Combobox.Chip>apple</Combobox.Chip>
        </Combobox.Chips>
      </Combobox.Root>,
    );

    const chips = screen.getByTestId('chips');
    expect(chips).toHaveAttribute('role', 'toolbar');
  });

  it('focuses the input when clicking anywhere in the Chips area', async () => {
    await render(
      <Combobox.Root multiple defaultValue={['apple']}>
        <Combobox.Chips data-testid="chips">
          <Combobox.Chip data-testid="chip">apple</Combobox.Chip>
          <Combobox.Input data-testid="input" />
        </Combobox.Chips>
      </Combobox.Root>,
    );

    const chips = screen.getByTestId('chips');
    const chip = screen.getByTestId('chip');
    const input = screen.getByTestId('input');

    expect(document.activeElement).not.toBe(input);

    fireEvent.mouseDown(chips);
    expect(input).toHaveFocus();

    // Blur and click on a chip: input should still receive focus.
    input.blur();
    expect(document.activeElement).not.toBe(input);
    fireEvent.mouseDown(chip);
    expect(input).toHaveFocus();
  });

  it('does not focus the input when right-clicking the Chips area', async () => {
    const { user } = await render(
      <Combobox.Root multiple defaultValue={['apple']}>
        <Combobox.Chips data-testid="chips">
          <Combobox.Chip>apple</Combobox.Chip>
          <Combobox.Input data-testid="input" />
        </Combobox.Chips>
      </Combobox.Root>,
    );

    const chips = screen.getByTestId('chips');
    const input = screen.getByTestId('input');

    await user.pointer({ keys: '[MouseRight]', target: chips });
    expect(input).not.toHaveFocus();

    await user.pointer({ keys: '[MouseLeft]', target: chips });
    expect(input).toHaveFocus();
  });

  it('does not focus the input when pressing content in a nested React portal', async () => {
    const { user } = await render(
      <Combobox.Root items={['apple']} multiple>
        <Combobox.Chips>
          <Combobox.Input data-testid="input" />
          {ReactDOM.createPortal(<div data-testid="portal" />, document.body)}
        </Combobox.Chips>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="apple">apple</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const input = screen.getByTestId('input');
    expect(input).not.toHaveFocus();

    await user.pointer({ keys: '[MouseLeft]', target: screen.getByTestId('portal') });

    expect(input).not.toHaveFocus();
    expect(screen.queryByRole('listbox')).toBe(null);
  });

  it('lets onMouseDown prevent the built-in focus and open behavior', async () => {
    const handleMouseDown = vi.fn();

    await render(
      <Combobox.Root items={['apple', 'banana']} multiple defaultValue={['apple']}>
        <Combobox.Chips
          data-testid="chips"
          onMouseDown={(event) => {
            handleMouseDown(event);
            event.preventBaseUIHandler();
          }}
        >
          <Combobox.Chip>apple</Combobox.Chip>
          <Combobox.Input data-testid="input" />
        </Combobox.Chips>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="apple">apple</Combobox.Item>
                <Combobox.Item value="banana">banana</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const chips = screen.getByTestId('chips');
    const input = screen.getByTestId('input');

    fireEvent.mouseDown(chips);

    expect(handleMouseDown).toHaveBeenCalledTimes(1);
    expect(input).not.toHaveFocus();
    expect(screen.queryByRole('listbox')).toBe(null);
  });

  it('lets nested chip onMouseDown prevent the built-in focus and open behavior', async () => {
    const handleMouseDown = vi.fn();

    await render(
      <Combobox.Root items={['apple', 'banana']} multiple defaultValue={['apple']}>
        <Combobox.Chips data-testid="chips">
          <Combobox.Chip
            data-testid="chip"
            onMouseDown={(event) => {
              handleMouseDown(event);
              event.preventBaseUIHandler();
            }}
          >
            apple
          </Combobox.Chip>
          <Combobox.Input data-testid="input" />
        </Combobox.Chips>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="apple">apple</Combobox.Item>
                <Combobox.Item value="banana">banana</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    fireEvent.mouseDown(screen.getByTestId('chip'));

    expect(handleMouseDown).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('input')).not.toHaveFocus();
    expect(screen.queryByRole('listbox')).toBe(null);
  });

  it('lets nested chip onContextMenu call preventBaseUIHandler', async () => {
    const handleContextMenu = vi.fn();

    await render(
      <Combobox.Root items={['apple', 'banana']} multiple defaultValue={['apple']}>
        <Combobox.Chips>
          <Combobox.Chip
            data-testid="chip"
            onContextMenu={(event) => {
              handleContextMenu(event);
              event.preventBaseUIHandler();
            }}
          >
            apple
          </Combobox.Chip>
          <Combobox.Input />
        </Combobox.Chips>
      </Combobox.Root>,
    );

    expect(() => fireEvent.contextMenu(screen.getByTestId('chip'))).not.toThrow();
    expect(handleContextMenu).toHaveBeenCalledTimes(1);
  });

  it('does not treat chip remove presses as chips-area presses', async () => {
    await render(
      <Combobox.Root items={['apple', 'banana']} multiple defaultValue={['apple']}>
        <Combobox.Chips>
          <Combobox.Chip>
            apple
            <Combobox.ChipRemove data-testid="remove" />
          </Combobox.Chip>
          <Combobox.Input />
        </Combobox.Chips>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="apple">apple</Combobox.Item>
                <Combobox.Item value="banana">banana</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    fireEvent.mouseDown(screen.getByTestId('remove'));
    expect(screen.queryByRole('listbox')).toBe(null);
  });

  it('does not focus or open when disabled by Field.Root', async () => {
    await render(
      <Field.Root disabled>
        <Combobox.Root items={['apple', 'banana']} multiple defaultValue={['apple']}>
          <Combobox.Chips data-testid="chips">
            <Combobox.Chip>apple</Combobox.Chip>
            <Combobox.Input data-testid="input" />
          </Combobox.Chips>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <Combobox.Item value="apple">apple</Combobox.Item>
                  <Combobox.Item value="banana">banana</Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      </Field.Root>,
    );

    fireEvent.mouseDown(screen.getByTestId('chips'));

    expect(screen.getByTestId('input')).not.toHaveFocus();
    expect(screen.queryByRole('listbox')).toBe(null);
  });

  it('focuses the input and opens when readOnly', async () => {
    await render(
      <Combobox.Root items={['apple', 'banana']} multiple readOnly defaultValue={['apple']}>
        <Combobox.Chips data-testid="chips">
          <Combobox.Chip>apple</Combobox.Chip>
          <Combobox.Input data-testid="input" />
        </Combobox.Chips>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="apple">apple</Combobox.Item>
                <Combobox.Item value="banana">banana</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    fireEvent.mouseDown(screen.getByTestId('chips'));

    expect(screen.getByTestId('input')).toHaveFocus();
    expect(screen.queryByRole('listbox')).not.toBe(null);
  });

  it('opens and focuses an input rendered inside the popup when the chips area is pressed', async () => {
    const { user } = await render(
      <Combobox.Root items={['apple', 'banana']} multiple defaultValue={['apple']}>
        <Combobox.Chips data-testid="chips">
          <Combobox.Chip>apple</Combobox.Chip>
        </Combobox.Chips>
        <Combobox.Trigger>Open</Combobox.Trigger>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.Input data-testid="input" />
              <Combobox.List>
                {(item: string) => (
                  <Combobox.Item key={item} value={item}>
                    {item}
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    await user.click(screen.getByTestId('chips'));

    expect(await screen.findByRole('dialog')).not.toBe(null);
    await waitFor(() => expect(screen.getByTestId('input')).toHaveFocus());
  });

  it('clears the highlighted chip when the popup opens', async () => {
    const { user } = await render(
      <Combobox.Root multiple defaultValue={['apple']}>
        <Combobox.Chips>
          <Combobox.Chip data-testid="chip">apple</Combobox.Chip>
          <Combobox.Input data-testid="input" />
        </Combobox.Chips>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                <Combobox.Item value="banana">banana</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );

    const input = screen.getByTestId<HTMLInputElement>('input');
    input.focus();
    input.setSelectionRange(0, 0);
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByTestId('chip')).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('listbox')).not.toBe(null);

    input.focus();
    input.setSelectionRange(0, 0);
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByTestId('chip')).toHaveFocus();
  });
});
