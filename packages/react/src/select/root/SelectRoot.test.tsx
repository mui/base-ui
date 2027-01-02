import { expect, vi, describe, beforeEach, it } from 'vitest';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import * as ReactDOM from 'react-dom';
import { Select, SelectSeparatorDataAttributes } from '@base-ui/react/select';
import { Popover } from '@base-ui/react/popover';
import {
  act,
  fireEvent,
  flushMicrotasks,
  screen,
  waitFor,
  ignoreActWarnings,
  reactMajor,
} from '@mui/internal-test-utils';
import {
  hoverItem,
  createRenderer,
  hiddenInputSizeTests,
  isJSDOM,
  isScrollLocked,
  pressWithTouch,
  wait,
  waitSingleFrame,
} from '#test-utils';
import { Field } from '@base-ui/react/field';
import { Form } from '@base-ui/react/form';
import { REASONS } from '../../internals/reasons';
import { useSelectRootContext } from './SelectRootContext';
import { hiddenInputTypeTests } from '../../../test/hiddenInputTypeTests';

describe('<Select.Root />', () => {
  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render, renderToString } = createRenderer();

  describe('closing before the popup attaches', () => {
    it('finishes closing when a layout effect closes it on mount', async () => {
      const onOpenChangeComplete = vi.fn();

      function App() {
        const [open, setOpen] = React.useState(true);
        useIsoLayoutEffect(() => {
          setOpen(false);
        }, []);
        return (
          <Select.Root
            open={open}
            onOpenChange={setOpen}
            onOpenChangeComplete={onOpenChangeComplete}
          >
            <Select.Trigger data-testid="trigger">Open</Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="apple">Apple</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      await render(<App />);

      await waitFor(() => {
        expect(onOpenChangeComplete).toHaveBeenLastCalledWith(false);
      });
      // A closed select keeps its list mounted and hidden, as after any other close.
      expect(screen.getByRole('listbox', { hidden: true })).not.toHaveAttribute(
        'data-ending-style',
      );
    });

    it('finishes closing when a layout effect closes it right after a press opens it', async () => {
      const onOpenChangeComplete = vi.fn();

      function App() {
        const [open, setOpen] = React.useState(false);
        useIsoLayoutEffect(() => {
          if (open) {
            setOpen(false);
          }
        }, [open]);
        return (
          <Select.Root
            open={open}
            onOpenChange={setOpen}
            onOpenChangeComplete={onOpenChangeComplete}
          >
            <Select.Trigger data-testid="trigger">Open</Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="apple">Apple</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user } = await render(<App />);
      await user.click(screen.getByTestId('trigger'));

      await waitFor(() => {
        expect(onOpenChangeComplete).toHaveBeenLastCalledWith(false);
      });
      // React 18 commits the end of the transition after the callback runs.
      await flushMicrotasks();
      // The press mounts the list while closed so its items can register; it isn't left closing.
      expect(screen.getByRole('listbox', { hidden: true })).not.toHaveAttribute(
        'data-ending-style',
      );
    });
  });

  it('exposes the orientation attribute rendered by Separator', async () => {
    await render(<Select.Separator orientation="vertical" />);

    const separator = screen.getByRole('presentation');
    expect(separator).toHaveAttribute(SelectSeparatorDataAttributes.orientation, 'vertical');
  });

  describe('manual unmount lifecycle', () => {
    function Popup(
      props: Pick<
        Select.Root.Props<string>,
        'open' | 'defaultOpen' | 'onOpenChange' | 'onOpenChangeComplete' | 'actionsRef'
      >,
    ) {
      const [open, setOpen] = React.useState(props.defaultOpen ?? false);
      return (
        <Select.Root
          {...props}
          open={props.open ?? open}
          onOpenChange={(nextOpen, details) => {
            props.onOpenChange?.(nextOpen, details);
            if (!details.isCanceled) {
              setOpen(nextOpen);
            }
          }}
        >
          <Select.Trigger />
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="apple">Apple</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      );
    }

    it('automatically unmounts with an actions ref and completes closing once', async () => {
      const actionsRef = React.createRef<Select.Root.Actions>();
      const onOpenChangeComplete = vi.fn();
      const { user } = await render(
        <Popup actionsRef={actionsRef} onOpenChangeComplete={onOpenChangeComplete} />,
      );

      expect(onOpenChangeComplete).not.toHaveBeenCalled();
      await user.click(screen.getByRole('combobox'));
      await screen.findByRole('listbox');
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('listbox')).toBe(null));
      expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);

      // Calling the action after the automatic unmount must not repeat the completion.
      act(() => actionsRef.current!.unmount());
      expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);
    });

    it('keeps the popup mounted until the unmount action completes closing', async () => {
      const actionsRef = React.createRef<Select.Root.Actions>();
      const onOpenChangeComplete = vi.fn();
      const { user, setProps } = await render(
        <Popup
          defaultOpen
          actionsRef={actionsRef}
          onOpenChangeComplete={onOpenChangeComplete}
          onOpenChange={(open, details) => {
            if (!open) {
              details.preventUnmountOnClose();
            }
          }}
        />,
      );

      await user.click(screen.getByRole('option'));
      expect(screen.queryByRole('listbox')).not.toBe(null);
      expect(onOpenChangeComplete).not.toHaveBeenCalledWith(false);
      act(() => actionsRef.current!.unmount());
      expect(screen.queryByRole('listbox')).toBe(null);
      expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);

      await setProps({ open: true });
      await screen.findByRole('listbox');
      await setProps({ open: false });
      await waitFor(() => expect(screen.queryByRole('listbox')).toBe(null));
      expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(2);
    });

    it('clears the opt-out when a controlled reopen interrupts a pending unmount', async () => {
      const onOpenChangeComplete = vi.fn();
      const { user, setProps } = await render(
        <Popup
          defaultOpen
          onOpenChangeComplete={onOpenChangeComplete}
          onOpenChange={(open, details) => {
            if (!open) {
              details.preventUnmountOnClose();
            }
          }}
        />,
      );

      await user.click(screen.getByRole('option'));
      expect(screen.queryByRole('listbox')).not.toBe(null);
      expect(onOpenChangeComplete).not.toHaveBeenCalledWith(false);
      await setProps({ open: true });
      await setProps({ open: false });
      await waitFor(() => expect(screen.queryByRole('listbox')).toBe(null));
      expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);
    });

    it('ignores an opt-out on a canceled close', async () => {
      let cancel = true;
      const { user } = await render(
        <Popup
          defaultOpen
          onOpenChange={(open, details) => {
            if (!open && cancel) {
              details.preventUnmountOnClose();
              details.cancel();
            }
          }}
        />,
      );

      await user.click(screen.getByRole('option'));
      expect(screen.getByRole('combobox')).toHaveAttribute('aria-expanded', 'true');
      expect(screen.queryByRole('listbox')).not.toBe(null);
      cancel = false;
      await user.click(screen.getByRole('option'));
      await waitFor(() => expect(screen.queryByRole('listbox')).toBe(null));
    });

    it('keeps the opt-out when a controlled close is applied in a transition', async () => {
      const actionsRef = React.createRef<Select.Root.Actions>();
      const onOpenChangeComplete = vi.fn();
      function App() {
        const [open, setOpen] = React.useState(true);
        return (
          <Popup
            open={open}
            actionsRef={actionsRef}
            onOpenChangeComplete={onOpenChangeComplete}
            onOpenChange={(nextOpen, details) => {
              if (!nextOpen) {
                details.preventUnmountOnClose();
              }
              React.startTransition(() => setOpen(nextOpen));
            }}
          />
        );
      }

      const { user } = await render(<App />);
      await user.click(screen.getByRole('option'));
      await waitFor(() =>
        expect(screen.getByRole('combobox')).toHaveAttribute('aria-expanded', 'false'),
      );
      expect(screen.queryByRole('listbox')).not.toBe(null);
      expect(onOpenChangeComplete).not.toHaveBeenCalledWith(false);

      act(() => actionsRef.current!.unmount());
      expect(screen.queryByRole('listbox')).toBe(null);
      expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);
    });

    it('closes through the `close` action so `onOpenChange` can opt out', async () => {
      const actionsRef = React.createRef<Select.Root.Actions>();
      const reasons: string[] = [];
      await render(
        <Popup
          defaultOpen
          actionsRef={actionsRef}
          onOpenChange={(open, details) => {
            reasons.push(details.reason);
            if (!open) {
              details.preventUnmountOnClose();
            }
          }}
        />,
      );

      act(() => actionsRef.current!.close());
      expect(reasons).toEqual([REASONS.imperativeAction]);
      expect(screen.getByRole('combobox')).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('listbox')).not.toBe(null);

      act(() => actionsRef.current!.unmount());
      expect(screen.queryByRole('listbox')).toBe(null);
    });

    it('ignores `unmount` while the popup is open', async () => {
      const actionsRef = React.createRef<Select.Root.Actions>();
      const onOpenChangeComplete = vi.fn();
      await render(
        <Popup defaultOpen actionsRef={actionsRef} onOpenChangeComplete={onOpenChangeComplete} />,
      );
      const popup = screen.getByRole('listbox');

      act(() => actionsRef.current!.unmount());

      expect(screen.getByRole('listbox')).toBe(popup);
      expect(onOpenChangeComplete).not.toHaveBeenCalledWith(false);
      expect(screen.getByRole('combobox')).toHaveAttribute('aria-expanded', 'true');
    });

    it('unmounts when `close` and `unmount` are called in one batch', async () => {
      const actionsRef = React.createRef<Select.Root.Actions>();
      const onOpenChangeComplete = vi.fn();
      await render(
        <Popup
          defaultOpen
          actionsRef={actionsRef}
          onOpenChangeComplete={onOpenChangeComplete}
          onOpenChange={(open, details) => {
            if (!open) {
              details.preventUnmountOnClose();
            }
          }}
        />,
      );

      act(() => {
        actionsRef.current!.close();
        actionsRef.current!.unmount();
      });

      expect(screen.queryByRole('listbox')).toBe(null);
      expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);
    });

    it('still unmounts on a later close after `unmount` was called while open', async () => {
      const actionsRef = React.createRef<Select.Root.Actions>();
      const onOpenChangeComplete = vi.fn();
      const { user } = await render(
        <Popup defaultOpen actionsRef={actionsRef} onOpenChangeComplete={onOpenChangeComplete} />,
      );

      // A stale exit-animation callback can call `unmount()` after a quick reopen.
      act(() => actionsRef.current!.unmount());
      expect(screen.queryByRole('listbox')).not.toBe(null);

      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('listbox')).toBe(null));
      expect(onOpenChangeComplete).toHaveBeenLastCalledWith(false);
    });

    it('still unmounts on a later close after `unmount` and a reopen in one batch', async () => {
      const actionsRef = React.createRef<Select.Root.Actions>();
      const onOpenChangeComplete = vi.fn();
      let reopenOnComplete = true;
      let optOut = true;
      function App() {
        const [open, setOpen] = React.useState(true);
        return (
          <Popup
            open={open}
            actionsRef={actionsRef}
            onOpenChange={(nextOpen, details) => {
              if (!nextOpen && optOut) {
                details.preventUnmountOnClose();
              }
              setOpen(nextOpen);
            }}
            onOpenChangeComplete={(nextOpen) => {
              onOpenChangeComplete(nextOpen);
              // An exit-animation callback that reopens right after it unmounts.
              if (!nextOpen && reopenOnComplete) {
                reopenOnComplete = false;
                setOpen(true);
              }
            }}
          />
        );
      }

      const { user } = await render(<App />);
      act(() => actionsRef.current!.close());
      expect(screen.queryByRole('listbox')).not.toBe(null);

      act(() => actionsRef.current!.unmount());
      expect(screen.queryByRole('listbox')).not.toBe(null);
      expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);

      optOut = false;
      await user.click(screen.getByRole('option'));
      await waitFor(() => expect(screen.queryByRole('listbox')).toBe(null));
      expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(2);
    });

    it('completes closing once when `unmount` is called twice in one batch', async () => {
      const actionsRef = React.createRef<Select.Root.Actions>();
      const onOpenChangeComplete = vi.fn();
      const { user } = await render(
        <Popup
          defaultOpen
          actionsRef={actionsRef}
          onOpenChangeComplete={onOpenChangeComplete}
          onOpenChange={(open, details) => {
            if (!open) {
              details.preventUnmountOnClose();
            }
          }}
        />,
      );

      await user.click(screen.getByRole('option'));
      expect(screen.queryByRole('listbox')).not.toBe(null);

      act(() => {
        actionsRef.current!.unmount();
        actionsRef.current!.unmount();
      });
      expect(screen.queryByRole('listbox')).toBe(null);
      expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);
    });
  });

  describe('server-side rendering', () => {
    it('does not link Select.Label before hydration', () => {
      renderToString(
        <Select.Root>
          <Select.Label data-testid="label">Font</Select.Label>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
        </Select.Root>,
      );

      const label = screen.getByTestId('label');
      const trigger = screen.getByTestId('trigger');

      expect(label.id).not.toBe('');
      expect(trigger.id).not.toBe('');
      expect(trigger).not.toHaveAttribute('aria-labelledby');
    });
  });

  describe('prop: defaultValue', () => {
    it('should select the item by default', async () => {
      await render(
        <Select.Root defaultValue="b">
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      fireEvent.click(trigger);

      await flushMicrotasks();

      expect(screen.getByRole('option', { name: 'b', hidden: false })).toHaveAttribute(
        'data-selected',
        '',
      );
    });
  });

  describe('prop: value', () => {
    it('should select the item specified by the value prop', async () => {
      await render(
        <Select.Root value="b">
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      fireEvent.click(trigger);

      await flushMicrotasks();

      expect(screen.getByRole('option', { name: 'b', hidden: false })).toHaveAttribute(
        'data-selected',
        '',
      );
    });

    it('selects the controlled value when the popup is mounted on the initial render', async () => {
      await render(
        <Select.Root defaultOpen value="b">
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      expect(screen.getByRole('option', { name: 'b', hidden: false })).toHaveAttribute(
        'data-selected',
        '',
      );
      expect(screen.getByRole('option', { name: 'a', hidden: false })).not.toHaveAttribute(
        'data-selected',
      );
    });

    it('should update the selected item when the value prop changes', async () => {
      const { setProps } = await render(
        <Select.Root value="a">
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      fireEvent.click(trigger);

      await flushMicrotasks();

      expect(screen.getByRole('option', { name: 'a', hidden: false })).toHaveAttribute(
        'data-selected',
        '',
      );

      await setProps({ value: 'b' });

      expect(screen.getByRole('option', { name: 'b', hidden: false })).toHaveAttribute(
        'data-selected',
        '',
      );
      expect(screen.getByRole('option', { name: 'a', hidden: false })).not.toHaveAttribute(
        'data-selected',
      );
    });

    it.each([
      { name: 'single', multiple: false, initialValue: 'dave', nextValue: 'bob' },
      { name: 'multiple', multiple: true, initialValue: ['dave'], nextValue: ['bob'] },
    ])(
      'keeps a new controlled value and focus in $name mode when the previous item is removed in the same update',
      async ({ multiple, initialValue, nextValue }) => {
        const onValueChange = vi.fn();

        function Test() {
          const [options, setOptions] = React.useState(['alice', 'bob', 'carol', 'dave']);
          const [value, setValue] = React.useState<string | string[] | null>(initialValue);

          return (
            <div>
              <Select.Root<string, boolean>
                multiple={multiple}
                value={value}
                onValueChange={(next, details) => {
                  onValueChange(next, details);
                  setValue(next);
                }}
                open
                modal={false}
              >
                <Select.Trigger>
                  <Select.Value />
                </Select.Trigger>
                <Select.Portal>
                  <Select.Positioner>
                    <Select.Popup>
                      <Select.List>
                        {options.map((option) => (
                          <Select.Item key={option} value={option}>
                            {option}
                          </Select.Item>
                        ))}
                      </Select.List>
                    </Select.Popup>
                  </Select.Positioner>
                </Select.Portal>
              </Select.Root>
              <button
                type="button"
                onClick={() => {
                  setOptions(['alice', 'bob']);
                  setValue(nextValue);
                }}
              >
                Update options and value
              </button>
              <output data-testid="value">{JSON.stringify(value)}</output>
            </div>
          );
        }

        const { user } = await render(<Test />);
        expect(await screen.findByRole('option', { name: 'dave' })).toHaveAttribute(
          'data-selected',
        );
        const alice = screen.getByRole('option', { name: 'alice' });
        await act(async () => alice.focus());
        expect(alice).toHaveFocus();
        expect(alice).toHaveAttribute('data-highlighted');

        // Simulate an external update without moving focus away from the surviving item.
        fireEvent.click(screen.getByRole('button', { name: 'Update options and value' }));

        expect(screen.getByTestId('value').textContent).toBe(JSON.stringify(nextValue));
        expect(screen.getByRole('option', { name: 'bob' })).toHaveAttribute('data-selected');
        expect(onValueChange).not.toHaveBeenCalled();
        expect(alice).toHaveFocus();
        expect(alice).toHaveAttribute('data-highlighted');

        await user.keyboard('{ArrowDown}');
        expect(screen.getByRole('option', { name: 'bob' })).toHaveFocus();
      },
    );

    it('uses the current multiple setting when options and value change together', async () => {
      const onValueChange = vi.fn();

      function Test() {
        const [multiple, setMultiple] = React.useState(false);
        const [value, setValue] = React.useState<string | string[]>('alice');
        const [options, setOptions] = React.useState(['alice', 'bob', 'carol']);

        return (
          <div>
            <Select.Root<string, boolean>
              multiple={multiple}
              value={value}
              onValueChange={onValueChange}
              open
              modal={false}
            >
              <Select.Trigger />
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {options.map((option) => (
                      <Select.Item key={option} value={option}>
                        {option}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <button
              type="button"
              onClick={() => {
                setMultiple(true);
                setValue(['alice']);
                setOptions(['alice', 'bob']);
              }}
            >
              Update selection
            </button>
          </div>
        );
      }

      const { user } = await render(<Test />);
      expect(screen.getByRole('listbox')).not.toHaveAttribute('aria-multiselectable');
      expect(screen.getByRole('option', { name: 'carol' })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Update selection' }));

      expect(screen.getByRole('listbox')).toHaveAttribute('aria-multiselectable', 'true');
      expect(screen.queryByRole('option', { name: 'carol' })).not.toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'alice' })).toHaveAttribute('data-selected', '');
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('uses the current comparator when options and value change together', async () => {
      const onValueChange = vi.fn();
      const alice = { id: 'alice' };
      const bob = { id: 'bob' };
      const carol = { id: 'carol' };

      function Test() {
        const [compareById, setCompareById] = React.useState(false);
        const [value, setValue] = React.useState(alice);
        const [options, setOptions] = React.useState([alice, bob, carol]);

        return (
          <div>
            <Select.Root
              value={value}
              isItemEqualToValue={
                compareById ? (item, selected) => item.id === selected.id : Object.is
              }
              onValueChange={onValueChange}
              open
              modal={false}
            >
              <Select.Trigger />
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {options.map((option) => (
                      <Select.Item key={option.id} value={option}>
                        {option.id}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <button
              type="button"
              onClick={() => {
                setCompareById(true);
                setValue({ id: 'bob' });
                setOptions([alice, bob]);
              }}
            >
              Update selection
            </button>
          </div>
        );
      }

      const { user } = await render(<Test />);
      await user.click(screen.getByRole('button', { name: 'Update selection' }));

      expect(screen.getByRole('option', { name: 'bob' })).toHaveAttribute('data-selected', '');
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('should not update the internal value if the controlled value prop does not change', async () => {
      const onValueChange = vi.fn();
      const { user } = await render(
        <Select.Root value="a" onValueChange={onValueChange}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      expect(trigger).toHaveTextContent('a');

      await user.click(trigger);
      await user.click(await screen.findByRole('option', { name: 'b' }));

      expect(onValueChange).toHaveBeenCalledOnce();
      expect(onValueChange.mock.calls[0][0]).toBe('b');
      expect(trigger).toHaveTextContent('a');

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });

      await user.click(trigger);

      expect(await screen.findByRole('option', { name: 'a' })).toHaveAttribute('data-selected');
      expect(screen.getByRole('option', { name: 'b' })).not.toHaveAttribute('data-selected');
    });

    it('updates <Select.Value /> label when the value prop changes before the popup opens', async () => {
      const { setProps } = await render(
        <Select.Root value="b">
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      expect(trigger).toHaveTextContent('b');

      await setProps({ value: 'a' });
      await flushMicrotasks();

      expect(trigger).toHaveTextContent('a');
    });
  });

  describe('selected index', () => {
    function OpenSelect(props: {
      value: string;
      options: string[];
      valueOverrides?: Record<string, string> | undefined;
    }) {
      const { value, options, valueOverrides } = props;
      return (
        <Select.Root value={value} open modal={false}>
          <Select.Trigger>
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                {options.map((option) => (
                  <Select.Item key={option} value={valueOverrides?.[option] ?? option}>
                    {option}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      );
    }

    it('highlights the selected item when it mounts after the value changed while open', async () => {
      const { setProps } = await render(<OpenSelect value="a" options={['a', 'b']} />);
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('data-highlighted');
      });

      await setProps({ value: 'c' });
      expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('data-highlighted');

      await setProps({ value: 'c', options: ['a', 'b', 'c'] });
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('data-highlighted');
      });
    });

    it.each([
      { name: 'before the highlighted item', selected: 'a', options: ['x', 'a', 'b', 'c'] },
      { name: 'before the selected item', selected: 'c', options: ['a', 'b', 'x', 'c'] },
      { name: 'before both', selected: 'c', options: ['x', 'a', 'b', 'c'] },
    ])(
      'keeps the focused item highlighted when an option is inserted $name',
      async ({ selected, options }) => {
        const { user, setProps } = await render(
          <OpenSelect value={selected} options={['a', 'b', 'c']} />,
        );
        await waitFor(() => {
          expect(screen.getByRole('option', { name: selected })).toHaveFocus();
        });
        await user.keyboard(selected === 'a' ? '{ArrowDown}' : '{ArrowUp}');
        const optionB = screen.getByRole('option', { name: 'b' });
        await waitFor(() => {
          expect(optionB).toHaveFocus();
        });

        await setProps({ value: selected, options });

        expect(optionB).toHaveFocus();
        expect(
          screen.getAllByRole('option').filter((item) => item.hasAttribute('data-highlighted')),
        ).toEqual([optionB]);

        await user.keyboard('{ArrowDown}');
        expect(
          screen.getByRole('option', { name: options[options.indexOf('b') + 1] }),
        ).toHaveAttribute('data-highlighted');
      },
    );

    it.each([
      {
        name: 'keeps focus when the first selected option changes on reorder',
        initial: ['a', 'b', 'c'],
        next: ['b', 'c', 'a'],
        expected: 'b',
      },
      {
        name: 'focuses the first selected option when it becomes available',
        initial: ['c', 'b'],
        next: ['a', 'c', 'b'],
        expected: 'a',
      },
    ])('$name in multiple mode', async ({ initial, next, expected }) => {
      function ReorderedSelect(props: { options: string[] }) {
        return (
          <Select.Root multiple defaultValue={['a', 'c']} defaultOpen>
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  {props.options.map((option) => (
                    <Select.Item key={option} value={option}>
                      {option}
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user, setProps } = await render(<ReorderedSelect options={initial} />);
      await waitFor(() => {
        expect(screen.getByRole('option', { name: initial[0] })).toHaveFocus();
      });
      await user.keyboard('{ArrowDown}');
      const optionB = screen.getByRole('option', { name: 'b' });
      await waitFor(() => {
        expect(optionB).toHaveFocus();
      });

      await setProps({ options: next });
      await flushMicrotasks();

      const highlighted = screen.getByRole('option', { name: expected });
      expect(highlighted).toHaveAttribute('data-highlighted');
      expect(highlighted).toHaveFocus();
    });

    it('keeps the highlight on the focused item when a hidden selected item mounts', async () => {
      function PlaceholderSelect({ cleared }: { cleared: boolean }) {
        const first = cleared ? null : 'a';
        return (
          <Select.Root open value={first}>
            <Select.Trigger />
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item key={String(first)} value={first} hidden={cleared}>
                    first
                  </Select.Item>
                  <Select.Item value="b">b</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user, setProps } = await render(<PlaceholderSelect cleared={false} />);
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'first' })).toHaveFocus();
      });
      await user.keyboard('{ArrowDown}');
      const optionB = screen.getByRole('option', { name: 'b' });
      await waitFor(() => {
        expect(optionB).toHaveFocus();
      });

      await setProps({ cleared: true });
      await flushMicrotasks();
      expect(optionB).toHaveFocus();
      expect(optionB).toHaveAttribute('data-highlighted');
    });

    it('moves focus to the selected item when it mounts in place of the highlighted one', async () => {
      const { setProps } = await render(<OpenSelect value="a" options={['a', 'b']} />);
      const optionA = screen.getByRole('option', { name: 'a' });
      await waitFor(() => {
        expect(optionA).toHaveFocus();
      });

      await setProps({ value: 'c' });
      expect(optionA).toHaveFocus();

      await setProps({ value: 'c', options: ['c', 'a', 'b'] });
      const optionC = screen.getByRole('option', { name: 'c' });
      await waitFor(() => {
        expect(optionC).toHaveFocus();
      });
      expect(optionC).toHaveAttribute('data-highlighted');
      expect(optionA).not.toHaveAttribute('data-highlighted');
    });

    it.skipIf(isJSDOM)(
      'returns to the selected item when reopened while closing after options were added',
      async ({ onTestFinished }) => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
        onTestFinished(() => {
          globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
        });

        function ReopenedSelect(props: { open: boolean; options: string[] }) {
          return (
            <Select.Root open={props.open} defaultValue="a" modal={false}>
              <style>
                {
                  '@keyframes select-reopen{to{opacity:0}}[role="listbox"][data-ending-style]{animation:select-reopen 10s linear}'
                }
              </style>
              <Select.Trigger data-testid="trigger" />
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {props.options.map((option) => (
                      <Select.Item key={option} value={option}>
                        {option}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          );
        }

        const { user, setProps } = await render(<ReopenedSelect open options={['a', 'b', 'c']} />);
        const optionA = screen.getByRole('option', { name: 'a' });
        const optionC = screen.getByRole('option', { name: 'c' });
        await waitFor(() => {
          expect(optionA).toHaveFocus();
        });
        await user.keyboard('{ArrowDown}{ArrowDown}');
        await waitFor(() => {
          expect(optionC).toHaveFocus();
        });

        const options = ['a', 'b', 'c', 'd'];
        await setProps({ open: true, options });
        await setProps({ open: false, options });
        await waitFor(() => {
          expect(screen.getByRole('listbox', { hidden: true })).toHaveAttribute(
            'data-ending-style',
          );
        });
        expect(optionC).toHaveAttribute('data-highlighted');

        await setProps({ open: true, options });
        await waitFor(() => {
          expect(optionA).toHaveAttribute('data-highlighted');
        });
        await waitFor(() => {
          expect(optionA).toHaveFocus();
        });
      },
    );

    it('highlights an item whose value changes to the selected value after navigating', async () => {
      function ChangingSelect(props: { firstValue: string }) {
        return (
          <Select.Root value="z">
            <Select.Trigger data-testid="trigger" />
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value={props.firstValue}>a</Select.Item>
                  <Select.Item value="b">b</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user, setProps } = await render(<ChangingSelect firstValue="a" />);
      await act(async () => screen.getByTestId('trigger').focus());
      await user.keyboard('{Enter}');
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'a' })).toHaveFocus();
      });
      await user.keyboard('{ArrowDown}');
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'b' })).toHaveFocus();
      });

      await setProps({ firstValue: 'z' });
      const optionA = screen.getByRole('option', { name: 'a' });
      await waitFor(() => {
        expect(optionA).toHaveFocus();
      });
      expect(optionA).toHaveAttribute('data-highlighted');
    });

    it('moves the highlight when an option is added as an arrow key is pressed', async () => {
      function LoadingSelect() {
        const [options, setOptions] = React.useState(['a', 'b', 'c']);
        return (
          <Select.Root defaultValue="a" defaultOpen>
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup onKeyDown={() => setOptions(['a', 'b', 'c', 'd'])}>
                  {options.map((option) => (
                    <Select.Item key={option} value={option}>
                      {option}
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user } = await render(<LoadingSelect />);
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'a' })).toHaveFocus();
      });

      await user.keyboard('{ArrowDown}');

      expect(screen.getByRole('option', { name: 'd' })).toBeInTheDocument();
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'b' })).toHaveFocus();
      });
      expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('data-highlighted');
    });

    it('highlights an open item whose value changes to the selected value', async () => {
      const { setProps } = await render(<OpenSelect value="z" options={['a', 'b', 'c']} />);
      const optionC = screen.getByRole('option', { name: 'c' });
      expect(optionC).not.toHaveAttribute('data-highlighted');

      await setProps({ valueOverrides: { c: 'z' } });
      await waitFor(() => {
        expect(optionC).toHaveAttribute('data-highlighted');
      });
    });

    it('opens on the selected item after the controlled value changed while closed', async () => {
      function Test(props: { value: string }) {
        return (
          <Select.Root value={props.value}>
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="a">a</Select.Item>
                  <Select.Item value="b">b</Select.Item>
                  <Select.Item value="c">c</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user, setProps } = await render(<Test value="a" />);
      await user.click(screen.getByTestId('trigger'));
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('data-highlighted');
      });
      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });

      await setProps({ value: 'c' });
      await user.click(screen.getByTestId('trigger'));

      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('data-highlighted');
      });
    });

    it('opens on the selected item when item values are new objects on every render', async () => {
      function Test() {
        const [open, setOpen] = React.useState(false);
        return (
          <Select.Root
            defaultValue={{ id: 'b' }}
            // Inline props are recreated on every render, as in typical usage.
            isItemEqualToValue={(item, selected) => item.id === selected.id}
            itemToStringLabel={(item: { id: string }) => item.id}
            open={open}
            onOpenChange={setOpen}
          >
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  {['a', 'b', 'c'].map((id) => (
                    <Select.Item key={id} value={{ id }}>
                      {id}
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user } = await render(<Test />);
      await user.click(screen.getByTestId('trigger'));

      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('data-highlighted');
      });
    });

    it.each([
      { name: 'string', toValue: (id: string): string | { id: string } => id },
      { name: 'object', toValue: (id: string): string | { id: string } => ({ id }) },
    ])(
      'opens on the $name value that onOpenChange sets as the popup opens',
      async ({ toValue }) => {
        const onValueChange = vi.fn();

        function Test() {
          const [value, setValue] = React.useState(() => toValue('alice'));
          return (
            <Select.Root<string | { id: string }>
              value={value}
              onValueChange={onValueChange}
              onOpenChange={(nextOpen) => {
                if (nextOpen) {
                  const nextValue = toValue('carol');
                  setValue(nextValue);
                }
              }}
              isItemEqualToValue={(item, selected) =>
                JSON.stringify(item) === JSON.stringify(selected)
              }
              itemToStringLabel={(item) => (typeof item === 'string' ? item : item.id)}
            >
              <Select.Trigger data-testid="trigger">
                <Select.Value data-testid="value" />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {['alice', 'bob', 'carol'].map((id) => (
                      <Select.Item key={id} value={toValue(id)}>
                        {id}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          );
        }

        const { user } = await render(<Test />);
        const selectValue = screen.getByTestId('value');
        expect(selectValue.textContent).toBe('alice');

        const trigger = screen.getByTestId('trigger');
        trigger.focus();
        await user.keyboard('{ArrowDown}');

        const carol = await screen.findByRole('option', { name: 'carol' });
        await waitFor(() => {
          expect(carol).toHaveFocus();
        });
        expect(carol).toHaveAttribute('data-highlighted');
        expect(selectValue.textContent).toBe('carol');

        await user.keyboard('{Enter}');
        const expectedValue = toValue('carol');
        expect(onValueChange.mock.calls[0][0]).toEqual(expectedValue);
      },
    );

    it.skipIf(isJSDOM)(
      'opens on the value that onOpenChange sets when reopened during the exit animation',
      async () => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
        const onValueChange = vi.fn();

        function Test() {
          const [value, setValue] = React.useState('alice');
          return (
            <React.Fragment>
              <style>
                {
                  '@keyframes select-exit{to{opacity:0}}[role="listbox"][data-ending-style]{animation:select-exit 10s linear}'
                }
              </style>
              <Select.Root
                value={value}
                onValueChange={onValueChange}
                onOpenChange={(nextOpen) => {
                  if (nextOpen) {
                    setValue((previous) => (previous === 'carol' ? 'bob' : 'carol'));
                  }
                }}
              >
                <Select.Trigger data-testid="trigger">
                  <Select.Value data-testid="value" />
                </Select.Trigger>
                <Select.Portal>
                  <Select.Positioner>
                    <Select.Popup>
                      {['alice', 'bob', 'carol'].map((id) => (
                        <Select.Item key={id} value={id}>
                          {id}
                        </Select.Item>
                      ))}
                    </Select.Popup>
                  </Select.Positioner>
                </Select.Portal>
              </Select.Root>
            </React.Fragment>
          );
        }

        const { user } = await render(<Test />);
        const trigger = screen.getByTestId('trigger');
        trigger.focus();
        await user.keyboard('{ArrowDown}');
        const carol = await screen.findByRole('option', { name: 'carol' });
        await waitFor(() => {
          expect(carol).toHaveFocus();
        });

        await user.keyboard('{Escape}');
        const listbox = screen.getByRole('listbox');
        await waitFor(() => {
          expect(listbox).toHaveAttribute('data-ending-style');
        });
        trigger.focus();
        await user.keyboard('{ArrowDown}');

        const bob = screen.getByRole('option', { name: 'bob' });
        await waitFor(() => {
          expect(bob).toHaveFocus();
        });
        expect(bob).toHaveAttribute('data-highlighted');
        const selectValue = screen.getByTestId('value');
        expect(selectValue.textContent).toBe('bob');

        await user.keyboard('{Enter}');
        expect(onValueChange.mock.calls[0][0]).toBe('bob');
      },
    );
  });

  describe('prop: itemToStringValue', () => {
    it('uses itemToStringValue for form submission', async () => {
      const items = [
        { country: 'United States', code: 'US' },
        { country: 'Canada', code: 'CA' },
        { country: 'Australia', code: 'AU' },
      ];

      await render(
        <Select.Root
          name="country"
          defaultValue={items[0]}
          itemToStringLabel={(item) => item.country}
          itemToStringValue={(item) => item.code}
        >
          <Select.Trigger>
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                {items.map((it) => (
                  <Select.Item key={it.code} value={it}>
                    {it.country}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const hiddenInput = screen.getByRole('textbox', {
        hidden: true,
      });
      expect(hiddenInput).toHaveValue('US');
    });

    it('uses itemToStringValue for multiple selection form submission', async () => {
      const items = [
        { country: 'United States', code: 'US' },
        { country: 'Canada', code: 'CA' },
        { country: 'Australia', code: 'AU' },
      ];

      const { container } = await render(
        <Select.Root
          name="countries"
          multiple
          defaultValue={[items[0], items[1]]}
          itemToStringLabel={(item) => item.country}
          itemToStringValue={(item) => item.code}
        >
          <Select.Trigger>
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                {items.map((it) => (
                  <Select.Item key={it.code} value={it}>
                    {it.country}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      // eslint-disable-next-line testing-library/no-container -- No appropriate method on screen since it's a type=hidden input
      const hiddenInputs = container.querySelectorAll('input[name="countries"]');
      expect(hiddenInputs).toHaveLength(2);
      expect(hiddenInputs[0]).toHaveValue('US');
      expect(hiddenInputs[1]).toHaveValue('CA');
    });

    it('does not invoke itemToStringValue with the value array in multiple mode', async () => {
      const items = [
        { country: 'United States', code: 'US' },
        { country: 'Canada', code: 'CA' },
      ];

      // A user `itemToStringValue` written for a single item throws if invoked with the whole
      // array. The shared hidden input is nameless in multiple mode, so it must not serialize
      // the array (per-value inputs carry the data). Rendering succeeding is the regression guard.
      const { container } = await render(
        <Select.Root
          name="countries"
          multiple
          defaultValue={[items[0], items[1]]}
          itemToStringValue={(item) => item.code.toUpperCase()}
        >
          <Select.Trigger>
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                {items.map((it) => (
                  <Select.Item key={it.code} value={it}>
                    {it.country}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      // eslint-disable-next-line testing-library/no-container -- No appropriate method on screen since it's a type=hidden input
      const hiddenInputs = container.querySelectorAll('input[name="countries"]');
      expect(hiddenInputs).toHaveLength(2);
      expect(hiddenInputs[0]).toHaveValue('US');
      expect(hiddenInputs[1]).toHaveValue('CA');
    });
  });

  describe('prop: itemToStringLabel', () => {
    const items = [
      { country: 'United States', code: 'US' },
      { country: 'Canada', code: 'CA' },
      { country: 'Australia', code: 'AU' },
    ];

    it('uses itemToStringLabel for trigger text when value is object', async () => {
      await render(
        <Select.Root
          defaultValue={items[1]}
          itemToStringLabel={(item) => item.country}
          itemToStringValue={(item) => item.code}
        >
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                {items.map((it) => (
                  <Select.Item key={it.code} value={it}>
                    {it.country}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      expect(trigger).toHaveTextContent('Canada');
    });

    it('updates trigger text with itemToStringLabel after selecting object item', async () => {
      const { user } = await render(
        <Select.Root
          defaultOpen
          itemToStringLabel={(item: any) => item.country}
          itemToStringValue={(item: any) => item.code}
        >
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                {items.map((it) => (
                  <Select.Item key={it.code} value={it}>
                    {it.country}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await user.click(screen.getByRole('option', { name: 'Canada' }));
      expect(screen.getByTestId('trigger')).toHaveTextContent('Canada');
    });
  });

  describe('prop: onValueChange', () => {
    const { render: renderFakeTimers, clock } = createRenderer({
      clockOptions: {
        shouldAdvanceTime: true,
      },
    });

    clock.withFakeTimers();

    it('should call onValueChange when an item is selected', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      const handleValueChange = vi.fn();

      function App() {
        const [value, setValue] = React.useState<string | null>('');

        return (
          <Select.Root
            value={value}
            onValueChange={(newValue) => {
              setValue(newValue);
              handleValueChange(newValue);
            }}
          >
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="a">a</Select.Item>
                  <Select.Item value="b">b</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user } = await renderFakeTimers(<App />);

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);
      await flushMicrotasks();

      const option = screen.getByRole('option', { name: 'b' });
      await clock.tickAsync(200);
      await user.click(option);

      expect(handleValueChange.mock.calls[0][0]).toBe('b');
    });

    it('is not called twice on select', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      const handleValueChange = vi.fn();

      const { user } = await renderFakeTimers(
        <Select.Root onValueChange={handleValueChange}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);
      await flushMicrotasks();

      const option = screen.getByRole('option', { name: 'b' });
      await clock.tickAsync(200);
      await user.click(option);

      expect(handleValueChange.mock.calls.length).toBe(1);
    });
  });

  describe('prop: defaultOpen', () => {
    it('should open the select by default', async () => {
      await render(
        <Select.Root defaultOpen>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const listbox = screen.getByRole('listbox', { hidden: false });
      expect(listbox).toBeVisible();
      // `listbox` is implicitly vertical.
      expect(listbox).not.toHaveAttribute('aria-orientation');
    });

    it('should select an item and close when clicked while opened by default', async () => {
      const handleValueChange = vi.fn();

      const { user } = await render(
        <Select.Root defaultOpen onValueChange={handleValueChange}>
          <Select.Trigger data-testid="trigger">
            <Select.Value data-testid="value" />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      expect(screen.queryByRole('listbox')).toBeVisible();

      const optionB = screen.getByRole('option', { name: 'b' });

      fireEvent.mouseMove(optionB);
      await user.click(optionB);
      await flushMicrotasks();

      expect(handleValueChange.mock.calls.length).toBe(1);
      expect(handleValueChange.mock.calls[0][0]).toBe('b');

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });
    });
  });

  it('does not dismiss when pressing portalled content inside the popup but outside the list', async () => {
    const { user } = await render(
      <Select.Root defaultOpen>
        <Select.Trigger>Open</Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              <Select.List>
                <Select.Item value="apple">Apple</Select.Item>
              </Select.List>
              {ReactDOM.createPortal(<div>Portalled content</div>, document.body)}
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    await user.click(screen.getByText('Portalled content'));

    expect(screen.getByRole('listbox')).not.toBe(null);
  });

  it('should handle browser autofill', async () => {
    const { user } = await render(
      <Select.Root name="select">
        <Select.Trigger data-testid="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              <Select.Item value="a">a</Select.Item>
              <Select.Item value="b">b</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    const trigger = screen.getByTestId('trigger');

    const selectInput = screen.getByRole('textbox', {
      hidden: true,
    });
    expect(selectInput).toHaveAttribute('name', 'select');
    fireEvent.change(selectInput, { target: { value: 'b' } });
    await flushMicrotasks();

    await user.click(trigger);

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('data-selected', '');
    });
  });

  it('ignores browser autofill in multiple mode', async () => {
    const handleValueChange = vi.fn();

    await render(
      <Select.Root multiple name="select" onValueChange={handleValueChange}>
        <Select.Trigger data-testid="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              <Select.Item value="a">a</Select.Item>
              <Select.Item value="b">b</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    const selectInput = screen.getByRole('textbox', { hidden: true });

    // Autofill only ever writes a single scalar, which can't be meaningfully applied to a
    // multi-selection, so it must be dropped rather than collapsing the value to one item.
    fireEvent.change(selectInput, { target: { value: 'b' } });
    await flushMicrotasks();

    expect(handleValueChange).not.toHaveBeenCalled();
  });

  it('leaves the value untouched when autofill matches no item', async () => {
    const handleValueChange = vi.fn();

    await render(
      <Select.Root name="select" defaultValue="a" onValueChange={handleValueChange}>
        <Select.Trigger data-testid="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              <Select.Item value="a">a</Select.Item>
              <Select.Item value="b">b</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    const selectInput = screen.getByRole('textbox', { hidden: true });

    fireEvent.change(selectInput, { target: { value: 'not-an-option' } });
    await flushMicrotasks();

    expect(handleValueChange).not.toHaveBeenCalled();
    expect(trigger).toHaveTextContent('a');
  });

  it('closes when Tab leaves a popup that has no portal', async () => {
    const { user } = await render(
      <div>
        <Select.Root defaultValue="a">
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Positioner>
            <Select.Popup data-testid="popup">
              <Select.Item value="a">a</Select.Item>
              <Select.Item value="b">b</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>
        <input data-testid="next" />
      </div>,
    );
    await user.click(screen.getByTestId('trigger'));
    const item = await screen.findByRole('option', { name: 'a' });
    await waitFor(() => {
      expect(item).toHaveFocus();
    });

    await user.tab();

    expect(screen.getByTestId('next')).toHaveFocus();
    await waitFor(() => {
      expect(screen.getByTestId('trigger')).toHaveAttribute('aria-expanded', 'false');
    });
  });

  it('redirects focus to the trigger when the hidden input is focused', async () => {
    await render(
      <Select.Root name="select">
        <Select.Trigger data-testid="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              <Select.Item value="a">a</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    const selectInput = screen.getByRole('textbox', { hidden: true });

    // Browsers can focus the visually hidden input (for example when validation reports an
    // error on it); focus has to land on the visible control instead.
    await act(async () => {
      selectInput.focus();
    });

    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });
  });

  it('should pass autoComplete to the hidden input', async () => {
    await render(
      <Select.Root name="country" autoComplete="country">
        <Select.Trigger data-testid="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              <Select.Item value="US">United States</Select.Item>
              <Select.Item value="CA">Canada</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    const hiddenInput = screen.getByRole('textbox', { hidden: true });
    expect(hiddenInput).toHaveAttribute('name', 'country');
    expect(hiddenInput).toHaveAttribute('autocomplete', 'country');
  });

  it('should handle browser autofill with object values', async () => {
    const items = [
      { country: 'United States', code: 'US' },
      { country: 'Canada', code: 'CA' },
    ];

    const { user } = await render(
      <Select.Root
        name="country"
        itemToStringLabel={(item: any) => item.country}
        itemToStringValue={(item: any) => item.code}
      >
        <Select.Trigger data-testid="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              {items.map((it) => (
                <Select.Item key={it.code} value={it}>
                  {it.country}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    const trigger = screen.getByTestId('trigger');

    const selectInput = screen.getByRole('textbox', {
      hidden: true,
    });
    expect(selectInput).toHaveAttribute('name', 'country');
    fireEvent.change(selectInput, { target: { value: 'CA' } });
    await flushMicrotasks();

    await user.click(trigger);

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Canada', hidden: false })).toHaveAttribute(
        'data-selected',
        '',
      );
    });
  });

  it('should handle browser autofill with object values when autofill uses the label', async () => {
    // Browsers autofill with the displayed text (label), not the underlying value.
    // For example, Chrome will autofill "United States" (the label), not "US" (the value).
    const items = [
      { country: 'United States', code: 'US' },
      { country: 'Canada', code: 'CA' },
    ];

    const { user } = await render(
      <Select.Root
        name="country"
        itemToStringLabel={(item: any) => item.country}
        itemToStringValue={(item: any) => item.code}
      >
        <Select.Trigger data-testid="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              {items.map((it) => (
                <Select.Item key={it.code} value={it}>
                  {it.country}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    const trigger = screen.getByTestId('trigger');

    const selectInput = screen.getByRole('textbox', {
      hidden: true,
    });
    expect(selectInput).toHaveAttribute('name', 'country');

    // Simulate browser autofill with the LABEL (displayed text), not the value
    fireEvent.change(selectInput, { target: { value: 'Canada' } }); // Browser sends "Canada" (label), not "CA" (value)
    await flushMicrotasks();

    await user.click(trigger);

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Canada', hidden: false })).toHaveAttribute(
        'data-selected',
        '',
      );
    });
  });

  it('matches browser autofill against an item rendered label for primitive values regardless of case', async () => {
    const { user } = await render(
      <Select.Root name="country">
        <Select.Trigger data-testid="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              <Select.Item value="US">United States</Select.Item>
              <Select.Item value="CA">Canada</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    const selectInput = screen.getByRole('textbox', { hidden: true });

    fireEvent.change(selectInput, { target: { value: 'canada' } });
    await flushMicrotasks();

    await user.click(trigger);

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Canada', hidden: false })).toHaveAttribute(
        'data-selected',
        '',
      );
    });
  });

  it('matches browser autofill by serialized value before an earlier rendered label', async () => {
    const { user } = await render(
      <Select.Root name="country">
        <Select.Trigger data-testid="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              <Select.Item value="CA">US</Select.Item>
              <Select.Item value="US">United States</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    const selectInput = screen.getByRole('textbox', { hidden: true });

    fireEvent.change(selectInput, { target: { value: 'US' } });
    await flushMicrotasks();

    await user.click(trigger);

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'United States', hidden: false })).toHaveAttribute(
        'data-selected',
        '',
      );
    });
    expect(screen.getByRole('option', { name: 'US', hidden: false })).not.toHaveAttribute(
      'data-selected',
    );
  });

  it('matches browser autofill when an earlier item has no rendered label', async () => {
    const { user } = await render(
      <Select.Root name="country">
        <Select.Trigger data-testid="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              <Select.Item value="US">{null}</Select.Item>
              <Select.Item value="CA">Canada</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    const selectInput = screen.getByRole('textbox', { hidden: true });

    fireEvent.change(selectInput, { target: { value: 'Canada' } });
    await flushMicrotasks();

    await user.click(trigger);

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Canada', hidden: false })).toHaveAttribute(
        'data-selected',
        '',
      );
    });
  });

  it('marks the field dirty and validates after successful autofill', async () => {
    const validateSpy = vi.fn((value: unknown) => {
      return value === 'CA' ? null : 'error';
    });

    await render(
      <Field.Root validationMode="onChange" validate={validateSpy}>
        <Select.Root name="country">
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="US">United States</Select.Item>
                <Select.Item value="CA">Canada</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </Field.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    const selectInput = screen.getByRole('textbox', { hidden: true });

    expect(trigger).not.toHaveAttribute('data-dirty');

    fireEvent.change(selectInput, { target: { value: 'CA' } });
    await flushMicrotasks();

    await waitFor(() => {
      expect(validateSpy).toHaveBeenCalled();
    });

    expect(validateSpy.mock.calls[validateSpy.mock.calls.length - 1][0]).toBe('CA');
    expect(trigger).toHaveAttribute('data-dirty', '');
  });

  it('does not update field state when autofill is canceled', async () => {
    await render(
      <Form errors={{ country: 'server error' }}>
        <Field.Root name="country">
          <Select.Root
            onValueChange={(_value, eventDetails) => {
              eventDetails.cancel();
            }}
          >
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="US">United States</Select.Item>
                  <Select.Item value="CA">Canada</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
          <Field.Error data-testid="error" />
        </Field.Root>
      </Form>,
    );

    const trigger = screen.getByTestId('trigger');
    const selectInput = screen.getByRole('textbox', { hidden: true });

    expect(trigger).not.toHaveAttribute('data-dirty');
    expect(screen.getByTestId('error')).toHaveTextContent('server error');

    fireEvent.change(selectInput, { target: { value: 'CA' } });
    await flushMicrotasks();

    expect(trigger).not.toHaveAttribute('data-dirty');
    expect(screen.getByTestId('error')).toHaveTextContent('server error');
  });

  it('removes [data-dirty] in multiple mode after returning to the initial value', async () => {
    const { user } = await render(
      <Field.Root>
        <Select.Root multiple defaultOpen defaultValue={['a']}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </Field.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    const optionB = await screen.findByRole('option', { name: 'b' });

    expect(trigger).not.toHaveAttribute('data-dirty');

    await user.click(optionB);

    await waitFor(() => {
      expect(trigger).toHaveAttribute('data-dirty', '');
    });

    await user.click(optionB);

    await waitFor(() => {
      expect(trigger).not.toHaveAttribute('data-dirty');
    });
  });

  it('compares object values with isItemEqualToValue when clearing [data-dirty] in multiple mode', async () => {
    const items = [
      { value: 'a', label: 'a' },
      { value: 'b', label: 'b' },
    ];

    const { user } = await render(
      <Field.Root>
        <Select.Root
          multiple
          defaultOpen
          // A distinct object reference from `items[0]`, but equal to it via `isItemEqualToValue`.
          defaultValue={[{ value: 'a', label: 'a' }]}
          isItemEqualToValue={(a, b) => a.value === b.value}
        >
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value={items[0]}>a</Select.Item>
                <Select.Item value={items[1]}>b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </Field.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    const optionA = await screen.findByRole('option', { name: 'a' });

    expect(trigger).not.toHaveAttribute('data-dirty');

    // Deselect the initial item, then reselect it. The reselected value is `items[0]`,
    // a different object reference than the initial `defaultValue` object, so a reference
    // comparison would incorrectly report dirty.
    await user.click(optionA);

    await waitFor(() => {
      expect(trigger).toHaveAttribute('data-dirty', '');
    });

    await user.click(optionA);

    await waitFor(() => {
      expect(trigger).not.toHaveAttribute('data-dirty');
    });
  });

  it('keeps the selection when an equal value object replaces an option', async () => {
    const isItemEqualToValue = vi.fn((a: { id: number }, b: { id: number }) => a.id === b.id);
    const items = Array.from({ length: 50 }, (_, id) => ({ id }));
    const defaultValue = items.slice(0, 20);

    function App({ first }: { first: { id: number } }) {
      return (
        <Select.Root
          multiple
          open
          defaultValue={defaultValue}
          isItemEqualToValue={isItemEqualToValue}
        >
          <Select.Trigger>
            <Select.Value>value</Select.Value>
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                {[first, ...items.slice(1)].map((item) => (
                  <Select.Item key={item.id} value={item}>
                    {item.id}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      );
    }

    const { setProps } = await render(<App first={items[0]} />);
    expect(screen.getAllByRole('option', { selected: true })).toHaveLength(20);
    isItemEqualToValue.mockClear();

    await setProps({ first: { id: 0 } });

    expect(screen.getAllByRole('option', { selected: true })).toHaveLength(20);
    // Comparing every selected value with the options again takes over 200 calls per pass.
    expect(isItemEqualToValue.mock.calls.length).toBeGreaterThan(0);
    expect(isItemEqualToValue.mock.calls.length).toBeLessThan(200);
  });

  it('does not invoke isItemEqualToValue with the value array in multiple mode when empty', async () => {
    const items = [
      { value: 'a', label: 'a' },
      { value: 'b', label: 'b' },
    ];

    // A custom `isItemEqualToValue` is written for single items. Before the fix, an empty
    // selection in multiple mode handed the raw `[]` to the comparer (`[]` is non-null, so
    // `compareItemEquality` forwarded it), causing the comparer to run against the array.
    // It must instead be compared against `undefined` (nothing selected), so the comparer
    // is never invoked here. `defaultOpen` ensures the items mount and run the registration
    // effect that used to call the comparer with the raw array.
    const isItemEqualToValue = vi.fn((a: { value: string }, b: { value: string }) => {
      if (Array.isArray(b)) {
        throw new Error('isItemEqualToValue received the value array');
      }
      return a.value === b.value;
    });

    await render(
      <Select.Root multiple defaultOpen defaultValue={[]} isItemEqualToValue={isItemEqualToValue}>
        <Select.Trigger data-testid="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              <Select.Item value={items[0]}>a</Select.Item>
              <Select.Item value={items[1]}>b</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    expect(screen.getByTestId('trigger')).not.toBeNull();
    expect(await screen.findAllByRole('option')).toHaveLength(2);
    expect(isItemEqualToValue).not.toHaveBeenCalledWith(expect.anything(), expect.any(Array));
  });

  it('keeps [data-dirty] in multiple mode when the same values return in a different order', async () => {
    const { user } = await render(
      <Field.Root>
        <Select.Root multiple defaultOpen defaultValue={['a', 'b']}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </Field.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    const optionA = await screen.findByRole('option', { name: 'a' });

    expect(trigger).not.toHaveAttribute('data-dirty');

    // Deselect `a` (value becomes `['b']`), then reselect it (value becomes `['b', 'a']`).
    // The set of values matches the initial `['a', 'b']`, but the order differs, so the
    // field stays dirty: the comparison is order-sensitive.
    await user.click(optionA);
    await user.click(optionA);

    await waitFor(() => {
      expect(trigger).toHaveAttribute('data-dirty', '');
    });
  });

  it.each([
    { lockState: 'readOnly', label: 'inside Field', withField: true },
    { lockState: 'disabled', label: 'inside Field', withField: true },
    { lockState: 'readOnly', label: 'outside Field', withField: false },
    { lockState: 'disabled', label: 'outside Field', withField: false },
  ] as const)(
    'ignores hidden-input autofill when $lockState $label',
    async ({ lockState, withField }) => {
      const onValueChange = vi.fn();
      const select = (
        <Select.Root
          name={withField ? undefined : 'select'}
          readOnly={lockState === 'readOnly'}
          disabled={lockState === 'disabled'}
          onValueChange={onValueChange}
        >
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      );

      await render(
        withField ? (
          <Form errors={{ select: 'test' }}>
            <Field.Root name="select">
              {select}
              <Field.Error data-testid="error" />
            </Field.Root>
          </Form>
        ) : (
          select
        ),
      );

      const selectInput = screen.getByRole<HTMLInputElement>('textbox', { hidden: true });
      expect(selectInput).toHaveAttribute('name', 'select');

      // Only the Field wrapper renders an error.
      const expectedError = withField ? 'test' : undefined;

      expect(screen.queryByTestId('error')?.textContent).toBe(expectedError);

      fireEvent.change(selectInput, { target: { value: 'b' } });
      await flushMicrotasks();

      expect(onValueChange).not.toHaveBeenCalled();
      expect(selectInput.value).toBe('');

      expect(screen.queryByTestId('error')?.textContent).toBe(expectedError);
    },
  );

  it.each(['disabled', 'readOnly'] as const)(
    'does not commit item selection when root is %s and forced open',
    async (lockState) => {
      const onValueChange = vi.fn();
      const { user } = await render(
        <Select.Root
          open
          onValueChange={onValueChange}
          disabled={lockState === 'disabled'}
          readOnly={lockState === 'readOnly'}
        >
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await user.click(screen.getByRole('option', { name: 'b', hidden: false }));

      expect(onValueChange).not.toHaveBeenCalled();
      expect(screen.getByRole('option', { name: 'b', hidden: false })).not.toHaveAttribute(
        'data-selected',
      );
    },
  );

  describe('prop: modal', () => {
    it('should render an internal backdrop when `true`', async () => {
      const { user } = await render(
        <div>
          <Select.Root modal>
            <Select.Trigger data-testid="trigger">Open</Select.Trigger>
            <Select.Portal>
              <Select.Positioner data-testid="positioner">
                <Select.Popup>
                  <Select.Item>1</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
          <button>Outside</button>
        </div>,
      );

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).not.toBe(null);
      });

      const positioner = screen.getByTestId('positioner');

      expect(positioner.previousElementSibling).toHaveAttribute('role', 'presentation');
    });

    it('should not render an internal backdrop when `false`', async () => {
      const { user } = await render(
        <div>
          <Select.Root modal={false}>
            <Select.Trigger data-testid="trigger">Open</Select.Trigger>
            <Select.Portal>
              <Select.Positioner data-testid="positioner">
                <Select.Popup>
                  <Select.Item>1</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
          <button>Outside</button>
        </div>,
      );

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).not.toBe(null);
      });

      const positioner = screen.getByTestId('positioner');

      expect(positioner.previousElementSibling).toBe(null);
    });
  });

  describe.skipIf(isJSDOM)('scroll locking', () => {
    describe('interaction type tracking (openMethod)', () => {
      it('keeps touch interaction type when reopening quickly after close', async ({
        onTestFinished,
      }) => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
        let nextFrameId = 0;
        const frameCallbacks = new Map<number, FrameRequestCallback>();

        const requestAnimationFrameSpy = vi
          .spyOn(window, 'requestAnimationFrame')
          .mockImplementation((callback: FrameRequestCallback) => {
            nextFrameId += 1;
            frameCallbacks.set(nextFrameId, callback);
            return nextFrameId;
          });
        const cancelAnimationFrameSpy = vi
          .spyOn(window, 'cancelAnimationFrame')
          .mockImplementation((id: number) => {
            frameCallbacks.delete(id);
          });

        onTestFinished(() => {
          requestAnimationFrameSpy.mockRestore();
          cancelAnimationFrameSpy.mockRestore();
          globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
        });

        const style = `
          @keyframes select-close-test {
            to {
              opacity: 0;
            }
          }

          .animation-test-indicator[data-ending-style] {
            animation: select-close-test 20ms linear;
          }
        `;

        await render(
          <div>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: style }} />
            <Select.Root modal>
              <Select.Trigger>Open</Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup className="animation-test-indicator">
                    <Select.Item>Item</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </div>,
        );

        const trigger = screen.getByRole('combobox');

        function flushAnimationFrames() {
          let iterations = 0;
          while (frameCallbacks.size > 0) {
            if (iterations > 20) {
              throw new Error('Exceeded maximum animation frame flush iterations.');
            }

            const pending = Array.from(frameCallbacks.values());
            frameCallbacks.clear();
            pending.forEach((callback) => {
              callback(0);
            });
            iterations += 1;
          }
        }

        pressWithTouch(trigger);
        await act(async () => {
          flushAnimationFrames();
        });

        await waitFor(() => {
          expect(screen.queryByRole('listbox')).not.toBe(null);
        });

        pressWithTouch(trigger);

        await act(async () => {
          flushAnimationFrames();
        });

        await waitFor(() => {
          expect(trigger).toHaveAttribute('aria-expanded', 'false');
        });

        // Re-open while the previous close animation is still pending.
        pressWithTouch(trigger);

        await act(async () => {
          flushAnimationFrames();
        });

        await waitFor(() => {
          expect(screen.queryByRole('listbox')).not.toBe(null);
        });

        await wait(30);

        expect(isScrollLocked(trigger.ownerDocument)).toBe(false);
      });

      it('keeps touch positioning during the close transition', async ({ onTestFinished }) => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

        onTestFinished(() => {
          globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
        });

        const style = `
          @keyframes select-close-test {
            to {
              opacity: 0;
            }
          }

          .animation-test-popup[data-ending-style] {
            animation: select-close-test 100ms linear;
          }
        `;

        await render(
          <div style={{ paddingTop: 80 }}>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: style }} />
            <Select.Root>
              <Select.Trigger>Open</Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup className="animation-test-popup">
                    <Select.Item>Item</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </div>,
        );

        const trigger = screen.getByRole('combobox');

        pressWithTouch(trigger);

        const popup = await screen.findByRole('listbox');
        const positioner = popup.parentElement as HTMLElement;

        expect(getComputedStyle(positioner).position).toBe('absolute');

        pressWithTouch(trigger);

        await waitFor(() => {
          expect(popup).toHaveAttribute('data-ending-style');
        });

        expect(getComputedStyle(positioner).position).toBe('absolute');
      });

      it('keeps the selected item highlighted when reopening after a touch-driven mouseleave', async () => {
        await render(
          <Select.Root>
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="a">a</Select.Item>
                  <Select.Item value="b">b</Select.Item>
                  <Select.Item value="c">c</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>,
        );

        const trigger = screen.getByRole('combobox');

        pressWithTouch(trigger);

        await waitFor(() => {
          expect(screen.getByRole('listbox')).toBeInTheDocument();
        });

        const optionB = screen.getByRole('option', { name: 'b' });
        fireEvent.pointerDown(optionB, { pointerType: 'touch' });
        fireEvent.click(optionB);
        fireEvent.mouseLeave(optionB, { clientX: -1, clientY: -1 });

        pressWithTouch(trigger);

        await waitFor(() => {
          expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('data-highlighted');
        });
      });

      it('recomputes positioning before the popup becomes visible again after touch dismiss', async ({
        onTestFinished,
      }) => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
        onTestFinished(() => {
          globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
        });

        const onOpenChangeComplete = vi.fn();
        const items = Array.from({ length: 80 }, (_, index) => `Item ${index + 1}`);
        const style = `
          @keyframes select-reopen-test {
            to {
              opacity: 0;
              transform: scale(0.9);
            }
          }

          .reopen-test-popup {
            width: 120px;
            transition:
              transform 150ms,
              opacity 150ms;
          }

          .reopen-test-popup[data-starting-style],
          .reopen-test-popup[data-ending-style] {
            animation: select-reopen-test 20ms linear;
          }

          .reopen-test-list {
            max-height: var(--available-height);
            overflow-y: auto;
          }
        `;

        function Test() {
          const [open, setOpen] = React.useState(false);
          const [paddingTop, setPaddingTop] = React.useState(0);
          const triggerRef = React.useRef<HTMLButtonElement | null>(null);

          React.useLayoutEffect(() => {
            const trigger = triggerRef.current;
            if (!trigger) {
              return;
            }

            const gap =
              document.documentElement.clientHeight - trigger.getBoundingClientRect().bottom;
            if (Math.abs(gap - 100) <= 1) {
              return;
            }

            setPaddingTop((prev) => prev + gap - 100);
          }, [paddingTop]);

          return (
            <div style={{ paddingTop }}>
              {/* eslint-disable-next-line react/no-danger */}
              <style dangerouslySetInnerHTML={{ __html: style }} />
              <button data-testid="outside">Outside</button>
              <Select.Root
                open={open}
                onOpenChange={setOpen}
                onOpenChangeComplete={onOpenChangeComplete}
              >
                <Select.Trigger ref={triggerRef}>Open</Select.Trigger>
                <Select.Portal>
                  <Select.Positioner data-testid="positioner" sideOffset={8}>
                    <Select.Popup className="reopen-test-popup">
                      <Select.ScrollUpArrow />
                      <Select.Arrow />
                      <Select.List className="reopen-test-list">
                        <div aria-hidden style={{ height: 75 }}>
                          Start
                        </div>
                        {items.map((item) => (
                          <Select.Item key={item} value={item}>
                            {item}
                          </Select.Item>
                        ))}
                        <div aria-hidden style={{ height: 75 }}>
                          End
                        </div>
                      </Select.List>
                      <Select.ScrollDownArrow />
                    </Select.Popup>
                  </Select.Positioner>
                </Select.Portal>
              </Select.Root>
            </div>
          );
        }

        const { user } = await render(<Test />);

        const trigger = screen.getByRole('combobox');
        const outside = screen.getByTestId('outside');

        await waitFor(() => {
          const gap =
            document.documentElement.clientHeight - trigger.getBoundingClientRect().bottom;
          expect(Math.abs(gap - 100)).toBeLessThanOrEqual(1);
        });

        pressWithTouch(trigger);

        await waitFor(() => {
          expect(screen.queryByRole('listbox')).not.toBe(null);
        });

        const initialPositioner = screen.getByTestId('positioner');

        expect(initialPositioner).toHaveAttribute('data-side', 'top');

        pressWithTouch(outside);

        await waitFor(() => {
          expect(trigger).toHaveAttribute('aria-expanded', 'false');
        });
        await waitFor(() => {
          expect(onOpenChangeComplete.mock.calls.some(([value]) => value === false)).toBe(true);
        });
        await waitFor(() => {
          expect(screen.getByTestId('positioner').style.opacity).toBe('0');
        });

        pressWithTouch(trigger);

        await waitFor(() => {
          expect(screen.getByTestId('positioner').style.opacity).not.toBe('0');
        });

        const reopenedPositioner = screen.getByTestId('positioner');
        const reopenedList = screen.getByRole('listbox');
        expect(reopenedPositioner).toHaveAttribute('data-side', 'top');
        expect(reopenedList.getBoundingClientRect().height).toBeGreaterThan(200);

        await user.click(outside);
      });
    });

    describe('touch scroll lock', () => {
      it('applies scroll lock when a touch-opened popup covers the viewport width', async () => {
        await render(
          <Select.Root modal>
            <Select.Trigger data-testid="trigger">Open</Select.Trigger>
            <Select.Portal>
              <Select.Positioner data-testid="positioner" style={{ width: 'calc(100vw - 10px)' }}>
                <Select.Popup>
                  <Select.Item>1</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>,
        );

        const trigger = screen.getByTestId('trigger');

        pressWithTouch(trigger);

        await screen.findByRole('listbox');

        await waitFor(() => {
          expect(isScrollLocked(trigger.ownerDocument)).toBe(true);
        });
      });

      it('does not apply scroll lock when a touch-opened popup is narrower than the viewport', async () => {
        await render(
          <Select.Root modal>
            <Select.Trigger data-testid="trigger">Open</Select.Trigger>
            <Select.Portal>
              <Select.Positioner data-testid="positioner" style={{ width: '240px' }}>
                <Select.Popup>
                  <Select.Item>1</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>,
        );

        const trigger = screen.getByTestId('trigger');

        pressWithTouch(trigger);

        await screen.findByRole('listbox');

        await act(async () => {
          await new Promise<void>((resolve) => {
            requestAnimationFrame(() => resolve());
          });
        });

        expect(isScrollLocked(trigger.ownerDocument)).toBe(false);
      });
    });
  });

  describe('prop: actionsRef', () => {
    it('unmounts the select when the `unmount` method is called', async () => {
      const actionsRef = {
        current: {
          unmount: vi.fn(),
          close: vi.fn(),
        },
      };

      const { user } = await render(
        <Select.Root
          actionsRef={actionsRef}
          onOpenChange={(_, details) => details.preventUnmountOnClose()}
        >
          <Select.Trigger data-testid="trigger">Open</Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item>1</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      await user.click(trigger);

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).not.toBe(null);
      });

      await user.click(trigger);

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).not.toBe(null);
      });

      await act(async () => {
        await new Promise((resolve) => {
          requestAnimationFrame(resolve);
        });
        actionsRef.current.unmount();
      });

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });
    });

    it.each([false, true])(
      'clears scroll arrow visibility when manually unmounted (strict: %s)',
      async (strict) => {
        const actionsRef = {
          current: {
            unmount: vi.fn(),
            close: vi.fn(),
          },
        };

        const { user } = await render(
          <Select.Root
            actionsRef={actionsRef}
            onOpenChange={(_, details) => details.preventUnmountOnClose()}
          >
            <Select.Trigger>Open</Select.Trigger>
            <Select.Portal>
              <Select.Positioner alignItemWithTrigger={false}>
                <Select.Popup>
                  <Select.ScrollUpArrow keepMounted />
                  <Select.List
                    ref={(node) => {
                      if (!node) {
                        return;
                      }
                      Object.defineProperties(node, {
                        scrollTop: { configurable: true, value: 20, writable: true },
                        scrollHeight: { configurable: true, value: 100 },
                        clientHeight: { configurable: true, value: 50 },
                      });
                    }}
                  >
                    <Select.Item value="one">One</Select.Item>
                    <Select.Item value="two">Two</Select.Item>
                  </Select.List>
                  <Select.ScrollDownArrow keepMounted />
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>,
          { strict },
        );

        await user.click(screen.getByRole('combobox'));

        const list = await screen.findByRole('listbox');
        fireEvent.scroll(list);

        const upArrow = screen.getByText('▲');
        const downArrow = screen.getByText('▼');

        await waitFor(() => {
          expect(upArrow).toHaveAttribute('data-visible');
        });
        await waitFor(() => {
          expect(downArrow).toHaveAttribute('data-visible');
        });

        await user.click(screen.getByRole('combobox'));
        await act(async () => {
          await new Promise((resolve) => {
            requestAnimationFrame(resolve);
          });
          actionsRef.current.unmount();
        });

        await waitFor(() => {
          expect(upArrow).not.toHaveAttribute('data-visible');
        });
        await waitFor(() => {
          expect(downArrow).not.toHaveAttribute('data-visible');
        });
      },
    );

    it('does not leave a tabbable option while closed and kept mounted after tabbing out', async () => {
      const actionsRef = {
        current: {
          unmount: vi.fn(),
          close: vi.fn(),
        },
      };

      const { user } = await render(
        <div>
          <input />
          <Select.Root
            defaultValue="1"
            modal={false}
            actionsRef={actionsRef}
            onOpenChange={(_, details) => details.preventUnmountOnClose()}
          >
            <Select.Trigger>Open</Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="1">1</Select.Item>
                  <Select.Item value="2">2</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
          <input data-testid="after" />
        </div>,
      );

      const trigger = screen.getByRole('combobox');
      await user.click(trigger);

      const option = await screen.findByRole('option', { name: '1' });
      await act(async () => {
        option.focus();
      });
      await waitFor(() => {
        expect(option).toHaveFocus();
      });
      expect(option).toHaveAttribute('tabindex', '0');

      await user.tab();

      await waitFor(() => {
        expect(screen.getByTestId('after')).toHaveFocus();
      });
      expect(screen.getByRole('listbox')).not.toHaveAttribute('data-open');
      expect(option).toHaveAttribute('tabindex', '-1');
    });
  });

  describe('scroll arrows', () => {
    it('normalizes overlapping fractional scroll ranges when toggling scroll arrow visibility', async () => {
      let scrollTop = 0.4;

      await render(
        <Select.Root open>
          <Select.Trigger>Open</Select.Trigger>
          <Select.Portal>
            <Select.Positioner alignItemWithTrigger={false}>
              <Select.Popup>
                <Select.ScrollUpArrow keepMounted />
                <Select.List
                  ref={(node) => {
                    if (!node) {
                      return;
                    }

                    Object.defineProperty(node, 'scrollTop', {
                      configurable: true,
                      get: () => scrollTop,
                      set: (value: number) => {
                        scrollTop = value;
                      },
                    });
                    Object.defineProperty(node, 'scrollHeight', {
                      value: 60.6,
                      configurable: true,
                    });
                    Object.defineProperty(node, 'clientHeight', {
                      value: 60,
                      configurable: true,
                    });
                  }}
                >
                  <Select.Item value="one">One</Select.Item>
                  <Select.Item value="two">Two</Select.Item>
                  <Select.Item value="three">Three</Select.Item>
                </Select.List>
                <Select.ScrollDownArrow keepMounted />
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const list = screen.getByRole('listbox');
      const upArrow = screen.getByText('▲');
      const downArrow = screen.getByText('▼');

      await waitFor(() => {
        expect(upArrow).toHaveAttribute('data-visible');
      });
      expect(downArrow).not.toHaveAttribute('data-visible');

      scrollTop = 0.2;
      fireEvent.scroll(list);

      // Both arrows are updated by the same scroll handler.
      await waitFor(() => {
        expect(downArrow).toHaveAttribute('data-visible');
      });
      expect(upArrow).not.toHaveAttribute('data-visible');
    });

    it.skipIf(isJSDOM)(
      'keeps a scroll arrow mounted while its exit animation runs',
      async ({ onTestFinished }) => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

        onTestFinished(() => {
          globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
        });

        let scrollTop = 0;

        const style = `
          @keyframes select-scroll-arrow-close-test {
            to {
              opacity: 0;
            }
          }

          .animation-test-scroll-arrow[data-ending-style] {
            animation: select-scroll-arrow-close-test 100ms linear;
          }
        `;

        await render(
          <div>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: style }} />
            <Select.Root open>
              <Select.Trigger>Open</Select.Trigger>
              <Select.Portal>
                <Select.Positioner alignItemWithTrigger={false}>
                  <Select.Popup>
                    <Select.List
                      ref={(node) => {
                        if (!node) {
                          return;
                        }

                        Object.defineProperty(node, 'scrollTop', {
                          configurable: true,
                          get: () => scrollTop,
                          set: (value: number) => {
                            scrollTop = value;
                          },
                        });
                        Object.defineProperty(node, 'scrollHeight', {
                          value: 100,
                          configurable: true,
                        });
                        Object.defineProperty(node, 'clientHeight', {
                          value: 60,
                          configurable: true,
                        });
                      }}
                    >
                      <Select.Item value="one">One</Select.Item>
                      <Select.Item value="two">Two</Select.Item>
                      <Select.Item value="three">Three</Select.Item>
                    </Select.List>
                    <Select.ScrollDownArrow
                      className="animation-test-scroll-arrow"
                      data-testid="scroll-arrow"
                    />
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </div>,
        );

        const list = screen.getByRole('listbox');

        await waitFor(() => {
          expect(screen.getByTestId('scroll-arrow')).toHaveAttribute('data-visible');
        });

        scrollTop = 40;
        fireEvent.scroll(list);

        await waitFor(() => {
          expect(screen.getByTestId('scroll-arrow')).toHaveAttribute('data-ending-style');
        });

        await waitFor(() => {
          expect(screen.queryByTestId('scroll-arrow')).toBe(null);
        });
      },
    );
  });

  describe.skipIf(isJSDOM)('select inside popover', () => {
    async function fireHeldPress(target: Element) {
      fireEvent.pointerDown(target, {
        button: 0,
        buttons: 1,
        pointerType: 'mouse',
      });
      fireEvent.mouseDown(target, {
        button: 0,
        buttons: 1,
      });

      await act(async () => {
        await wait(50);
      });

      fireEvent.pointerUp(target, {
        button: 0,
        buttons: 0,
        pointerType: 'mouse',
      });
      fireEvent.mouseUp(target, {
        button: 0,
        buttons: 0,
      });
      fireEvent.click(target, {
        button: 0,
      });
    }

    it('dismisses the popover with one outside press after reopening an aligned select', async () => {
      const { user } = await render(
        <div>
          <Popover.Root defaultOpen>
            <Popover.Trigger>Open popover</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup data-testid="popover-popup">
                  <Select.Root defaultValue="gala">
                    <Select.Trigger data-testid="select-trigger">
                      <Select.Value placeholder="Pick one" />
                    </Select.Trigger>
                    <Select.Portal>
                      <Select.Positioner alignItemWithTrigger>
                        <Select.Popup>
                          <Select.Item value="gala">Gala</Select.Item>
                          <Select.Item value="fuji">Fuji</Select.Item>
                        </Select.Popup>
                      </Select.Positioner>
                    </Select.Portal>
                  </Select.Root>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </div>,
      );

      await user.pointer({ keys: '[MouseLeft>]', target: screen.getByTestId('select-trigger') });
      await user.pointer({
        keys: '[/MouseLeft]',
        target: await screen.findByRole('option', { name: 'Gala' }),
      });
      await user.click(await screen.findByRole('option', { name: 'Fuji' }));

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });

      expect(screen.queryByTestId('popover-popup')).not.toBe(null);

      await fireHeldPress(document.body);

      await waitFor(() => {
        expect(screen.queryByTestId('popover-popup')).toBe(null);
      });
    });

    it('dismisses the popover after reopening a selected aligned select', async () => {
      ignoreActWarnings();

      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger>Open popover</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="popover-popup" initialFocus={false}>
                <Select.Root>
                  <Select.Label>Apple</Select.Label>
                  <Select.Trigger data-testid="select-trigger">
                    <Select.Value placeholder="Select apple" />
                  </Select.Trigger>
                  <Select.Portal>
                    <Select.Positioner sideOffset={8}>
                      <Select.Popup>
                        <Select.ScrollUpArrow />
                        <Select.List>
                          <Select.Item value="gala">Gala</Select.Item>
                          <Select.Item value="fuji">Fuji</Select.Item>
                          <Select.Item value="honeycrisp">Honeycrisp</Select.Item>
                        </Select.List>
                        <Select.ScrollDownArrow />
                      </Select.Popup>
                    </Select.Positioner>
                  </Select.Portal>
                </Select.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      await user.click(screen.getByRole('button', { name: 'Open popover' }));
      await screen.findByTestId('popover-popup');

      await user.click(screen.getByTestId('select-trigger'));
      await user.click(await screen.findByRole('option', { name: 'Gala' }));

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });

      await user.pointer({ keys: '[MouseLeft>]', target: screen.getByTestId('select-trigger') });
      const selectedOption = await screen.findByRole('option', { name: 'Gala' });
      await user.pointer({ keys: '[/MouseLeft]', target: selectedOption });

      await user.click(await screen.findByRole('option', { name: 'Fuji' }));

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });

      await fireHeldPress(document.body);

      await waitFor(() => {
        expect(screen.queryByTestId('popover-popup')).toBe(null);
      });
    });

    it('keeps a modal popover open when choosing a non-modal aligned select item', async () => {
      const { user } = await render(
        <Popover.Root defaultOpen modal>
          <Popover.Trigger>Open popover</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="popover-popup">
                <Select.Root modal={false}>
                  <Select.Trigger data-testid="select-trigger">
                    <Select.Value placeholder="Pick one" />
                  </Select.Trigger>
                  <Select.Portal>
                    <Select.Positioner alignItemWithTrigger>
                      <Select.Popup>
                        <Select.Item value="one">One</Select.Item>
                        <Select.Item value="two">Two</Select.Item>
                      </Select.Popup>
                    </Select.Positioner>
                  </Select.Portal>
                </Select.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      await user.click(screen.getByTestId('select-trigger'));
      await screen.findByRole('listbox');

      await user.click(screen.getByRole('option', { name: 'Two' }));

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });
      expect(screen.queryByTestId('popover-popup')).not.toBe(null);
    });

    it('does not bubble Escape from a non-modal select to the popover', async () => {
      const { user } = await render(
        <Popover.Root defaultOpen>
          <Popover.Trigger>Open popover</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="popover-popup">
                <Select.Root modal={false}>
                  <Select.Trigger data-testid="select-trigger">
                    <Select.Value placeholder="Pick one" />
                  </Select.Trigger>
                  <Select.Portal>
                    <Select.Positioner>
                      <Select.Popup>
                        <Select.Item value="one">One</Select.Item>
                        <Select.Item value="two">Two</Select.Item>
                      </Select.Popup>
                    </Select.Positioner>
                  </Select.Portal>
                </Select.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      await user.click(screen.getByTestId('select-trigger'));
      await screen.findByRole('listbox');

      await user.keyboard('{Escape}');

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });
      expect(screen.queryByTestId('popover-popup')).not.toBe(null);
    });

    it('returns focus to the opener when a select is opened programmatically inside a popover', async () => {
      function Test() {
        const [selectOpen, setSelectOpen] = React.useState(false);

        return (
          <Popover.Root defaultOpen>
            <Popover.Trigger>Open popover</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup data-testid="popover-popup">
                  <button type="button" onClick={() => setSelectOpen(true)}>
                    Open select programmatically
                  </button>
                  <Select.Root open={selectOpen} onOpenChange={setSelectOpen}>
                    <Select.Trigger data-testid="select-trigger">
                      <Select.Value placeholder="Pick one" />
                    </Select.Trigger>
                    <Select.Portal>
                      <Select.Positioner>
                        <Select.Popup>
                          <Select.Item value="one">One</Select.Item>
                          <Select.Item value="two">Two</Select.Item>
                        </Select.Popup>
                      </Select.Positioner>
                    </Select.Portal>
                  </Select.Root>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        );
      }

      const { user } = await render(<Test />);

      const selectOpener = screen.getByRole('button', {
        name: 'Open select programmatically',
      });
      await user.click(selectOpener);

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).not.toBe(null);
      });

      await user.click(screen.getByRole('option', { name: 'Two' }));

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });
      expect(selectOpener).toHaveFocus();
      expect(screen.queryByTestId('popover-popup')).not.toBe(null);
    });

    it('does not consume the next outside press after a native drag from a modal select trigger outside all popups', async () => {
      ignoreActWarnings();

      await render(
        <Popover.Root defaultOpen>
          <Popover.Trigger>Open popover</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="popover-popup">
                <Select.Root>
                  <Select.Trigger data-testid="select-trigger">
                    <Select.Value placeholder="Pick one" />
                  </Select.Trigger>
                  <Select.Portal>
                    <Select.Positioner alignItemWithTrigger>
                      <Select.Popup>
                        <Select.Item value="one">One</Select.Item>
                        <Select.Item value="two">Two</Select.Item>
                      </Select.Popup>
                    </Select.Positioner>
                  </Select.Portal>
                </Select.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const selectTrigger = screen.getByTestId('select-trigger');
      const rect = selectTrigger.getBoundingClientRect();
      const startX = rect.left + rect.width / 2;
      const startY = rect.top + rect.height / 2;

      fireEvent.pointerDown(selectTrigger, {
        button: 0,
        buttons: 1,
        clientX: startX,
        clientY: startY,
        pointerType: 'mouse',
      });
      fireEvent.mouseDown(selectTrigger, {
        button: 0,
        buttons: 1,
        clientX: startX,
        clientY: startY,
      });

      await screen.findByRole('listbox');

      const endX = 400;
      const endY = 20;
      const endTarget = document.elementFromPoint(endX, endY) as Element;

      fireEvent.pointerMove(endTarget, {
        button: 0,
        buttons: 1,
        clientX: endX,
        clientY: endY,
        pointerType: 'mouse',
      });
      fireEvent.mouseMove(endTarget, {
        button: 0,
        buttons: 1,
        clientX: endX,
        clientY: endY,
      });
      fireEvent.pointerUp(endTarget, {
        button: 0,
        buttons: 0,
        clientX: endX,
        clientY: endY,
        pointerType: 'mouse',
      });
      fireEvent.mouseUp(endTarget, {
        button: 0,
        buttons: 0,
        clientX: endX,
        clientY: endY,
      });

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });
      expect(screen.queryByTestId('popover-popup')).not.toBe(null);

      fireEvent.pointerDown(document.body, {
        button: 0,
        buttons: 1,
        clientX: endX,
        clientY: endY,
        pointerType: 'mouse',
      });
      fireEvent.mouseDown(document.body, {
        button: 0,
        buttons: 1,
        clientX: endX,
        clientY: endY,
      });
      fireEvent.pointerUp(document.body, {
        button: 0,
        buttons: 0,
        clientX: endX,
        clientY: endY,
        pointerType: 'mouse',
      });
      fireEvent.mouseUp(document.body, {
        button: 0,
        buttons: 0,
        clientX: endX,
        clientY: endY,
      });
      fireEvent.click(document.body, {
        button: 0,
        clientX: endX,
        clientY: endY,
      });

      await waitFor(() => {
        expect(screen.queryByTestId('popover-popup')).toBe(null);
      });
    });
  });

  describe('prop: disabled', () => {
    it('sets the disabled state', async () => {
      const handleOpenChange = vi.fn();
      const { user } = await render(
        <Select.Root defaultValue="b" onOpenChange={handleOpenChange} disabled>
          <Select.Trigger>
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByRole('combobox');
      expect(trigger).toHaveAttribute('disabled');
      expect(trigger).toHaveAttribute('data-disabled');

      await user.keyboard('[Tab]');

      expect(document.activeElement).not.toBe(trigger);

      await user.click(trigger);
      expect(handleOpenChange.mock.calls.length).toBe(0);
    });

    it('updates the disabled state when the disabled prop changes', async () => {
      const handleOpenChange = vi.fn();
      function App() {
        const [disabled, setDisabled] = React.useState(true);
        return (
          <React.Fragment>
            <button onClick={() => setDisabled(!disabled)}>toggle</button>
            <Select.Root defaultValue="b" onOpenChange={handleOpenChange} disabled={disabled}>
              <Select.Trigger>
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="a">a</Select.Item>
                    <Select.Item value="b">b</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </React.Fragment>
        );
      }
      const { user } = await render(<App />);

      const trigger = screen.getByRole('combobox');
      expect(trigger).toHaveAttribute('disabled');
      expect(trigger).toHaveAttribute('data-disabled');

      await user.keyboard('[Tab]');

      expect(document.activeElement).not.toBe(trigger);

      await user.click(trigger);
      expect(handleOpenChange.mock.calls.length).toBe(0);

      await user.click(screen.getByRole('button', { name: 'toggle' }));

      expect(trigger).not.toHaveAttribute('disabled');
      expect(trigger).not.toHaveAttribute('data-disabled');

      await user.keyboard('[Tab]');
      expect(trigger).toHaveFocus();

      await user.click(trigger);
      await waitFor(() => {
        expect(handleOpenChange.mock.calls.length).toBe(1);
      });
    });

    it.each([
      { name: 'useEffect', useEffectHook: React.useEffect },
      { name: 'useIsoLayoutEffect', useEffectHook: useIsoLayoutEffect },
    ])('enables the trigger before a parent $name runs', async ({ useEffectHook }) => {
      const disabledInEffect: Array<{ disabled: boolean; tabIndex: number }> = [];

      function App() {
        const [disabled, setDisabled] = React.useState(true);
        const triggerRef = React.useRef<HTMLButtonElement>(null);

        useEffectHook(() => {
          if (!disabled) {
            disabledInEffect.push({
              disabled: triggerRef.current!.disabled,
              tabIndex: triggerRef.current!.tabIndex,
            });
            triggerRef.current!.focus();
          }
        }, [disabled]);

        return (
          <React.Fragment>
            <button onClick={() => setDisabled(false)}>enable</button>
            <Select.Root disabled={disabled}>
              <Select.Trigger ref={triggerRef}>
                <Select.Value />
              </Select.Trigger>
            </Select.Root>
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);
      const trigger = screen.getByRole('combobox');
      expect(trigger).toBeDisabled();

      await user.click(screen.getByRole('button', { name: 'enable' }));

      expect(disabledInEffect).toEqual([{ disabled: false, tabIndex: 0 }]);
      expect(trigger).toHaveFocus();
    });
  });

  describe('prop: readOnly', () => {
    it('sets the readOnly state', async () => {
      const { user } = await render(
        <Select.Root defaultValue="b" readOnly>
          <Select.Trigger>
            <Select.Value />
          </Select.Trigger>
        </Select.Root>,
      );

      const trigger = screen.getByRole('combobox');
      expect(trigger).toHaveAttribute('aria-readonly', 'true');
      expect(trigger).toHaveAttribute('data-readonly');

      await user.keyboard('[Tab]');
      expect(trigger).toHaveFocus();
    });

    it('opens the popup when clicked', async () => {
      const handleOpenChange = vi.fn();
      const { user } = await render(
        <Select.Root onOpenChange={handleOpenChange} readOnly>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await user.click(screen.getByTestId('trigger'));

      const listbox = await screen.findByRole('listbox');
      expect(listbox).toHaveAttribute('aria-readonly', 'true');
      expect(handleOpenChange.mock.calls.length).toBe(1);
    });

    it('marks the listbox as readonly when rendered with Select.List', async () => {
      const { user } = await render(
        <Select.Root readOnly>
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

      await user.click(screen.getByTestId('trigger'));

      expect(await screen.findByRole('listbox')).toHaveAttribute('aria-readonly', 'true');
    });

    it.each([
      { name: 'ArrowDown', key: '{ArrowDown}' },
      { name: 'Enter', key: '{Enter}' },
      { name: 'Space', key: '[Space]' },
    ])('opens the popup with $name', async ({ key }) => {
      const handleOpenChange = vi.fn();
      const { user } = await render(
        <Select.Root onOpenChange={handleOpenChange} readOnly>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await act(async () => {
        screen.getByTestId('trigger').focus();
      });

      await user.keyboard(key);

      expect(await screen.findByRole('listbox')).not.toBe(null);
      expect(handleOpenChange.mock.calls.length).toBe(1);
    });

    it('does not commit a value when an item is clicked in a popup the user opened', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Select.Root onValueChange={handleValueChange} readOnly>
          <Select.Trigger data-testid="trigger">
            <Select.Value data-testid="value" />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await user.click(screen.getByTestId('trigger'));

      const optionB = await screen.findByRole('option', { name: 'b' });
      await user.click(optionB);

      expect(handleValueChange.mock.calls.length).toBe(0);
      expect(optionB).not.toHaveAttribute('data-selected');
      expect(screen.getByTestId('value').textContent).toBe('');
    });

    it('does not commit a value with Enter on a highlighted item', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Select.Root onValueChange={handleValueChange} readOnly>
          <Select.Trigger data-testid="trigger">
            <Select.Value data-testid="value" />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await act(async () => {
        screen.getByTestId('trigger').focus();
      });

      await user.keyboard('{ArrowDown}');
      await screen.findByRole('listbox');
      await user.keyboard('{Enter}');

      expect(handleValueChange.mock.calls.length).toBe(0);
      expect(screen.getByTestId('value').textContent).toBe('');
    });

    it('does not commit a value with typeahead on a closed trigger', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Select.Root onValueChange={handleValueChange} readOnly>
          <Select.Trigger data-testid="trigger">
            <Select.Value data-testid="value" />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="apple">apple</Select.Item>
                <Select.Item value="banana">banana</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await act(async () => {
        screen.getByTestId('trigger').focus();
      });

      await user.keyboard('b');

      expect(handleValueChange.mock.calls.length).toBe(0);
      expect(screen.getByTestId('value').textContent).toBe('');
    });

    it.skipIf(isJSDOM)('moves the highlight with typeahead while the popup is open', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(
        <Select.Root defaultOpen onValueChange={handleValueChange} readOnly>
          <Select.Trigger data-testid="trigger">
            <Select.Value data-testid="value" />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="apple">apple</Select.Item>
                <Select.Item value="banana">banana</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const apple = await screen.findByRole('option', { name: 'apple' });
      const banana = screen.getByRole('option', { name: 'banana' });

      await act(async () => {
        apple.focus();
      });

      await user.keyboard('b');

      await waitFor(() => {
        expect(banana).toHaveAttribute('data-highlighted');
      });
      expect(handleValueChange.mock.calls.length).toBe(0);
      expect(screen.getByTestId('value').textContent).toBe('');
    });
  });

  describe('prop: id', () => {
    it('sets the id on the trigger', async () => {
      await render(
        <Select.Root id="test-id">
          <Select.Trigger>
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByRole('combobox');
      expect(trigger).toHaveAttribute('id', 'test-id');
    });

    it('sets a hidden input id when name is not provided', async () => {
      const { container } = await render(
        <Select.Root id="test-id">
          <Select.Trigger>
            <Select.Value />
          </Select.Trigger>
        </Select.Root>,
      );

      // eslint-disable-next-line testing-library/no-container -- No appropriate method on screen since it's a type=hidden input
      const hiddenInput = container.querySelector('input');
      expect(hiddenInput).toHaveAttribute('id', 'test-id-hidden-input');
      expect(hiddenInput).not.toHaveAttribute('name');
    });

    it('does not set a hidden input id when name is provided', async () => {
      await render(
        <Select.Root id="test-id" name="country">
          <Select.Trigger>
            <Select.Value />
          </Select.Trigger>
        </Select.Root>,
      );

      const hiddenInput = screen.getByRole('textbox', { hidden: true });
      expect(hiddenInput).toHaveAttribute('name', 'country');
      expect(hiddenInput).not.toHaveAttribute('id');
    });
  });

  hiddenInputTypeTests({
    render,
    createComponent: (props) => (
      <Select.Root {...props}>
        <Select.Trigger data-testid="trigger">
          <Select.Value />
        </Select.Trigger>
      </Select.Root>
    ),
    getFocusTarget: () => screen.getByTestId('trigger'),
  });

  hiddenInputSizeTests({
    render,
    createComponent: (props) => (
      <Select.Root {...props}>
        <Select.Trigger>
          <Select.Value />
        </Select.Trigger>
      </Select.Root>
    ),
  });

  describe('with Field.Root parent', () => {
    it('applies the root id to the trigger', async () => {
      await render(
        <Field.Root>
          <Field.Label data-testid="label">Label</Field.Label>
          <Select.Root id="test-id">
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
          </Select.Root>
        </Field.Root>,
      );

      expect(screen.getByTestId('trigger')).toHaveAttribute('id', 'test-id');
      expect(screen.getByTestId('label')).toHaveAttribute('for', 'test-id');
    });

    it('should receive disabled prop from Field.Root', async () => {
      await render(
        <Field.Root disabled>
          <Select.Root>
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="a">a</Select.Item>
                  <Select.Item value="b">b</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Field.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      expect(trigger).toHaveAttribute('disabled');
    });

    it('should receive name prop from Field.Root', async () => {
      await render(
        <Field.Root name="field-select">
          <Select.Root>
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="a">a</Select.Item>
                  <Select.Item value="b">b</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Field.Root>,
      );

      const hiddenInput = screen.getByRole('textbox', { hidden: true });
      expect(hiddenInput).toHaveAttribute('name', 'field-select');
    });
  });

  it('resets selected index when value is set to null without a null item', async () => {
    function App() {
      const [value, setValue] = React.useState<string | null>(null);
      return (
        <div>
          <button onClick={() => setValue('1')}>1</button>
          <button onClick={() => setValue('2')}>2</button>
          <button onClick={() => setValue(null)}>null</button>
          <Select.Root value={value} onValueChange={setValue}>
            <Select.Trigger data-testid="trigger">
              <Select.Value data-testid="value">{(val) => val ?? 'initial'}</Select.Value>
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="1">1</Select.Item>
                  <Select.Item value="2">2</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </div>
      );
    }

    const { user } = await render(<App />);

    await user.click(screen.getByText('initial'));

    await user.click(screen.getByRole('button', { name: '1' }));
    expect(screen.getByTestId('value')).toHaveTextContent('1');

    await user.click(screen.getByRole('button', { name: '2' }));
    expect(screen.getByTestId('value')).toHaveTextContent('2');

    await user.click(screen.getByRole('button', { name: 'null' }));
    expect(screen.getByTestId('value')).toHaveTextContent('initial');

    await user.click(screen.getByTestId('trigger'));
    await waitFor(() => {
      expect(screen.queryByRole('option', { name: '2' })).not.toHaveAttribute('data-selected', '');
    });
  });

  it('does not force-mount the popup on a programmatic value change', async () => {
    function App() {
      const [withItems, setWithItems] = React.useState<string | null>(null);
      const [withoutItems, setWithoutItems] = React.useState<string | null>(null);
      return (
        <div>
          <button
            type="button"
            onClick={() => {
              setWithItems('b');
              setWithoutItems('b');
            }}
          >
            set
          </button>
          <Select.Root
            items={{ a: 'Apple', b: 'Banana' }}
            value={withItems}
            onValueChange={setWithItems}
          >
            <Select.Trigger>
              <Select.Value data-testid="items-value" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="a">Apple</Select.Item>
                  <Select.Item value="b">Banana</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
          <Select.Root value={withoutItems} onValueChange={setWithoutItems}>
            <Select.Trigger>
              <Select.Value data-testid="plain-value" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="a">a</Select.Item>
                  <Select.Item value="b">b</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </div>
      );
    }

    const { user } = await render(<App />);

    expect(screen.queryAllByRole('listbox', { hidden: true })).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'set' }));

    // A programmatic value change must not force-mount the popup (which would leave it in the DOM
    // permanently). The label resolves without the list mounted, with or without `items`.
    expect(screen.queryAllByRole('listbox', { hidden: true })).toHaveLength(0);
    expect(screen.getByTestId('items-value')).toHaveTextContent('Banana');
    expect(screen.getByTestId('plain-value')).toHaveTextContent('b');
  });

  describe('Form', () => {
    const { render: renderFakeTimers, clock } = createRenderer({
      clockOptions: {
        shouldAdvanceTime: true,
      },
    });

    clock.withFakeTimers();

    it('submits stringified value to onFormSubmit when itemToStringValue is provided', async () => {
      const items = [
        { code: 'US', label: 'United States' },
        { code: 'CA', label: 'Canada' },
      ];
      const handleFormSubmit = vi.fn();

      const { user } = await renderFakeTimers(
        <Form onFormSubmit={handleFormSubmit}>
          <Field.Root name="country">
            <Select.Root
              defaultValue={items[0]}
              itemToStringLabel={(item) => item.label}
              itemToStringValue={(item) => item.code}
            >
              <Select.Trigger>
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value={items[0]}>United States</Select.Item>
                    <Select.Item value={items[1]}>Canada</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      await user.click(screen.getByText('Submit'));

      expect(handleFormSubmit.mock.calls.length).toBe(1);
      expect(handleFormSubmit.mock.calls[0][0]).toEqual({ country: 'US' });
    });

    it.skipIf(isJSDOM)('submits to an external form when `form` is provided', async () => {
      const submitSpy = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        return formData.get('country');
      });

      await render(
        <React.Fragment>
          <form id="external-form" onSubmit={submitSpy}>
            <button type="submit">Submit</button>
          </form>
          <Select.Root name="country" form="external-form" defaultValue="US">
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="US">United States</Select.Item>
                  <Select.Item value="CA">Canada</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </React.Fragment>,
      );

      fireEvent.click(screen.getByText('Submit'));

      expect(submitSpy.mock.calls.length).toBe(1);
      expect(submitSpy.mock.results.at(-1)?.value).toBe('US');
    });

    it.skipIf(isJSDOM)(
      'submits multiple values to an external form when `form` is provided',
      async () => {
        const submitSpy = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);
          return formData.getAll('countries');
        });

        await render(
          <React.Fragment>
            <form id="external-form" onSubmit={submitSpy}>
              <button type="submit">Submit</button>
            </form>
            <Select.Root multiple name="countries" form="external-form" value={['US', 'CA']}>
              <Select.Trigger>
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="US">United States</Select.Item>
                    <Select.Item value="CA">Canada</Select.Item>
                    <Select.Item value="AU">Australia</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </React.Fragment>,
        );

        fireEvent.click(screen.getByText('Submit'));

        expect(submitSpy.mock.calls.length).toBe(1);
        expect(submitSpy.mock.results.at(-1)?.value).toEqual(['US', 'CA']);
      },
    );

    it('triggers native HTML validation on submit', async () => {
      const { user } = await render(
        <Form>
          <Field.Root name="test" data-testid="field">
            <Select.Root required>
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner />
              </Select.Portal>
            </Select.Root>
            <Field.Error match="valueMissing" data-testid="error">
              required
            </Field.Error>
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const submit = screen.getByText('Submit');

      expect(screen.queryByTestId('error')).toBe(null);

      await user.click(submit);

      const error = screen.getByTestId('error');
      expect(error).toHaveTextContent('required');
    });

    it('clears external errors on change', async () => {
      ignoreActWarnings();

      const { user } = await renderFakeTimers(
        <Form
          errors={{
            select: 'test',
          }}
        >
          <Field.Root name="select">
            <Select.Root>
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="a">a</Select.Item>
                    <Select.Item value="b">b</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form>,
      );

      expect(screen.getByTestId('error')).toHaveTextContent('test');

      const trigger = screen.getByTestId('trigger');
      expect(trigger).toHaveAttribute('aria-invalid', 'true');

      await user.click(trigger);
      await flushMicrotasks();

      const option = screen.getByRole('option', { name: 'b' });
      await clock.tickAsync(200);
      await user.click(option);

      expect(screen.queryByTestId('error')).toBe(null);
      expect(trigger).not.toHaveAttribute('aria-invalid');
    });

    it('revalidates immediately after form submission errors', async () => {
      ignoreActWarnings();

      const { user } = await renderFakeTimers(
        <Form>
          <Field.Root name="select">
            <Select.Root required>
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="a">a</Select.Item>
                    <Select.Item value="b">b</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <Field.Error match="valueMissing" data-testid="error">
              required
            </Field.Error>
          </Field.Root>
          <button type="submit" data-testid="submit">
            Submit
          </button>
        </Form>,
      );

      const submit = screen.getByTestId('submit');
      await user.click(submit);

      expect(screen.getByTestId('error')).toHaveTextContent('required');
      const trigger = screen.getByTestId('trigger');
      expect(trigger).toHaveAttribute('aria-invalid', 'true');

      await user.click(trigger);
      await flushMicrotasks();
      await clock.tickAsync(200);
      await user.click(screen.getByRole('option', { name: 'b' }));

      expect(screen.queryByTestId('error')).toBe(null);
      expect(trigger).not.toHaveAttribute('aria-invalid');
    });
  });

  describe('Field', () => {
    const { render: renderFakeTimers, clock } = createRenderer({
      clockOptions: {
        shouldAdvanceTime: true,
      },
    });

    clock.withFakeTimers();

    it('[data-touched]', async () => {
      await render(
        <Field.Root>
          <Select.Root>
            <Select.Trigger data-testid="trigger" />
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="">Select</Select.Item>
                  <Select.Item value="1">Option 1</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Field.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      expect(trigger).not.toHaveAttribute('data-dirty');

      fireEvent.focus(trigger);
      fireEvent.blur(trigger);

      await flushMicrotasks();

      expect(trigger).toHaveAttribute('data-touched', '');
    });

    it('[data-dirty]', async () => {
      ignoreActWarnings();

      const { user } = await renderFakeTimers(
        <Field.Root>
          <Select.Root>
            <Select.Trigger data-testid="trigger" />
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="">Select</Select.Item>
                  <Select.Item value="1">Option 1</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Field.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      expect(trigger).not.toHaveAttribute('data-dirty');

      await user.click(trigger);
      await flushMicrotasks();
      await clock.tickAsync(200);

      const option = screen.getByRole('option', { name: 'Option 1' });

      // Arrow Down to focus the Option 1
      await user.keyboard('{ArrowDown}');
      await user.click(option);
      await flushMicrotasks();

      expect(trigger).toHaveAttribute('data-dirty', '');
    });

    describe('[data-filled]', () => {
      it('adds [data-filled] attribute when filled', async () => {
        ignoreActWarnings();

        const { user } = await renderFakeTimers(
          <Field.Root>
            <Select.Root>
              <Select.Trigger data-testid="trigger" />
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="">Select</Select.Item>
                    <Select.Item value="1">Option 1</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Field.Root>,
        );

        const trigger = screen.getByTestId('trigger');

        expect(trigger).not.toHaveAttribute('data-filled');

        await user.click(trigger);
        await flushMicrotasks();
        await clock.tickAsync(200);

        const option = screen.getByRole('option', { name: 'Option 1' });

        // Arrow Down to focus the Option 1
        await user.keyboard('{ArrowDown}');
        await user.click(option);
        await flushMicrotasks();

        expect(trigger).toHaveAttribute('data-filled', '');

        await user.click(trigger);

        await flushMicrotasks();

        const select = screen.getByRole('listbox');

        expect(select).not.toHaveAttribute('data-filled');
      });

      it('adds [data-filled] attribute when already filled', async () => {
        await render(
          <Field.Root>
            <Select.Root defaultValue="1">
              <Select.Trigger data-testid="trigger" />
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="1">Option 1</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Field.Root>,
        );

        const trigger = screen.getByTestId('trigger');

        expect(trigger).toHaveAttribute('data-filled');
      });

      it('does not add [data-filled] attribute when single value serializes to empty string', async () => {
        await render(
          <Field.Root>
            <Select.Root value="">
              <Select.Trigger data-testid="trigger" />
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="">Select</Select.Item>
                    <Select.Item value="1">Option 1</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Field.Root>,
        );

        expect(screen.getByTestId('trigger')).not.toHaveAttribute('data-filled');
      });

      it('does not add [data-filled] attribute when a non-string value serializes to empty string', async () => {
        const emptyValue = { id: 1, label: 'Empty option' };

        await render(
          <Field.Root>
            <Select.Root
              value={emptyValue}
              itemToStringLabel={(item) => item.label}
              itemToStringValue={() => ''}
            >
              <Select.Trigger data-testid="trigger" />
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value={emptyValue}>Empty option</Select.Item>
                    <Select.Item value={{ id: 2, label: 'Option 1' }}>Option 1</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Field.Root>,
        );

        expect(screen.getByTestId('trigger')).not.toHaveAttribute('data-filled');
      });

      it('does not add [data-filled] attribute when multiple value is empty', async () => {
        ignoreActWarnings();
        const { user } = await renderFakeTimers(
          <Field.Root>
            <Select.Root multiple>
              <Select.Trigger data-testid="trigger" />
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="">Select</Select.Item>
                    <Select.Item value="1">Option 1</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Field.Root>,
        );

        const trigger = screen.getByTestId('trigger');

        expect(trigger).not.toHaveAttribute('data-filled');

        await user.click(trigger);
        await flushMicrotasks();
        await clock.tickAsync(200);

        const option = screen.getByRole('option', { name: 'Option 1' });

        await user.click(option);
        await flushMicrotasks();

        expect(trigger).toHaveAttribute('data-filled', '');

        await user.click(option);
        await flushMicrotasks();

        expect(trigger).not.toHaveAttribute('data-filled');
      });

      it('does not add [data-filled] attribute when multiple defaultValue is empty array', async () => {
        ignoreActWarnings();

        const { user } = await renderFakeTimers(
          <Field.Root>
            <Select.Root multiple defaultValue={[]}>
              <Select.Trigger data-testid="trigger" />
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="">Select</Select.Item>
                    <Select.Item value="1">Option 1</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Field.Root>,
        );

        const trigger = screen.getByTestId('trigger');

        expect(trigger).not.toHaveAttribute('data-filled');

        await user.click(trigger);
        await flushMicrotasks();
        await clock.tickAsync(200);

        const option = screen.getByRole('option', { name: 'Option 1' });

        await user.click(option);
        await flushMicrotasks();

        expect(trigger).toHaveAttribute('data-filled', '');

        await user.click(option);
        await flushMicrotasks();

        expect(trigger).not.toHaveAttribute('data-filled');
      });
    });

    it('[data-focused]', async () => {
      await render(
        <Field.Root>
          <Select.Root>
            <Select.Trigger data-testid="trigger" />
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="">Select</Select.Item>
                  <Select.Item value="1">Option 1</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Field.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      expect(trigger).not.toHaveAttribute('data-focused');

      fireEvent.focus(trigger);

      expect(trigger).toHaveAttribute('data-focused', '');

      fireEvent.blur(trigger);

      expect(trigger).not.toHaveAttribute('data-focused');
    });

    describe('[data-focused] without a blur event', () => {
      function Selects(props: { firstMounted?: boolean; firstDisabled?: boolean }) {
        const { firstMounted = true, firstDisabled = false } = props;
        return (
          <Field.Root data-testid="field">
            {firstMounted && (
              <Select.Root disabled={firstDisabled}>
                <Select.Trigger data-testid="first" />
              </Select.Root>
            )}
          </Field.Root>
        );
      }

      it('is removed when the focused trigger becomes disabled', async () => {
        const { setProps } = await render(<Selects />);

        const trigger = screen.getByTestId('first');
        act(() => {
          trigger.focus();
        });

        expect(screen.getByTestId('field')).toHaveAttribute('data-focused', '');

        await setProps({ firstDisabled: true });

        expect(screen.getByTestId('field')).not.toHaveAttribute('data-focused');
        expect(trigger).not.toHaveAttribute('data-focused');
      });

      it('is removed when the focused trigger unmounts', async () => {
        const { setProps } = await render(<Selects />);

        act(() => {
          screen.getByTestId('first').focus();
        });

        expect(screen.getByTestId('field')).toHaveAttribute('data-focused', '');

        await setProps({ firstMounted: false });

        expect(screen.getByTestId('field')).not.toHaveAttribute('data-focused');
      });
    });

    it('does not mark as touched when focus moves into the popup', async () => {
      const validateSpy = vi.fn(() => 'error');

      await render(
        <React.Fragment>
          <Field.Root validationMode="onBlur" validate={validateSpy}>
            <Select.Root>
              <Select.Trigger data-testid="trigger" />
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="1">Option 1</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Field.Root>
          <button data-testid="outside">Outside</button>
        </React.Fragment>,
      );

      const trigger = screen.getByTestId('trigger');

      fireEvent.focus(trigger);
      fireEvent.click(trigger);

      await flushMicrotasks();

      const listbox = screen.getByRole('listbox');

      fireEvent.blur(trigger, { relatedTarget: listbox });
      fireEvent.focus(listbox);

      await flushMicrotasks();

      expect(validateSpy.mock.calls.length).toBe(0);
      expect(trigger).toHaveAttribute('data-focused', '');
      expect(trigger).not.toHaveAttribute('data-touched');
      expect(trigger).not.toHaveAttribute('aria-invalid');
    });

    it('validates when the popup is blurred', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      const validateSpy = vi.fn(() => 'error');

      const { user } = await render(
        <React.Fragment>
          <Field.Root validationMode="onBlur" validate={validateSpy}>
            <Select.Root>
              <Select.Trigger data-testid="trigger" />
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="1">Option 1</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Field.Root>
          <button data-testid="outside">Outside</button>
        </React.Fragment>,
      );

      const trigger = screen.getByTestId('trigger');
      const outside = screen.getByTestId('outside');

      await user.click(trigger);
      const listbox = screen.getByRole('listbox');
      await waitFor(() => {
        expect(listbox).toHaveFocus();
      });
      expect(validateSpy.mock.calls.length).toBe(0);

      await user.keyboard('{Tab}');
      expect(outside).toHaveFocus();

      await waitFor(() => {
        expect(validateSpy.mock.calls.length).toBe(1);
      });

      // The above `waitFor` might not ensure re-render has finished
      await waitFor(() => {
        expect(trigger).toHaveAttribute('data-touched', '');
      });
      expect(trigger).not.toHaveAttribute('data-focused');
      expect(trigger).toHaveAttribute('aria-invalid', 'true');
    });

    it('prop: validate', async () => {
      await render(
        <Field.Root validationMode="onBlur" validate={() => 'error'}>
          <Select.Root>
            <Select.Trigger data-testid="trigger" />
            <Select.Portal>
              <Select.Positioner />
            </Select.Portal>
          </Select.Root>
        </Field.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      expect(trigger).not.toHaveAttribute('aria-invalid');

      fireEvent.focus(trigger);
      fireEvent.blur(trigger);

      await flushMicrotasks();

      expect(trigger).toHaveAttribute('aria-invalid', 'true');
    });

    it('passes raw value to validate when itemToStringValue is provided', async () => {
      const items = [
        { code: 'US', label: 'United States' },
        { code: 'CA', label: 'Canada' },
      ];
      const validateSpy = vi.fn((value: unknown) => {
        expect(value).toBe(items[0]);
        return 'error';
      });

      await render(
        <Field.Root validationMode="onBlur" validate={validateSpy}>
          <Select.Root
            defaultValue={items[0]}
            itemToStringLabel={(item) => item.label}
            itemToStringValue={(item) => item.code}
          >
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner />
            </Select.Portal>
          </Select.Root>
        </Field.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      fireEvent.focus(trigger);
      fireEvent.blur(trigger);

      await waitFor(() => {
        expect(validateSpy.mock.calls.length).toBe(1);
      });
      expect(trigger).toHaveAttribute('aria-invalid', 'true');
    });

    it('prop: validateMode=onSubmit', async () => {
      ignoreActWarnings();

      const { user } = await render(
        <Form>
          <Field.Root validate={(val) => (val === '2' ? 'error' : null)}>
            <Select.Root required>
              <Select.Trigger />
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="1">Option 1</Select.Item>
                    <Select.Item value="2">Option 2</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Field.Root>
          <button type="submit">submit</button>
        </Form>,
      );

      const trigger = screen.getByRole('combobox');
      expect(trigger).not.toHaveAttribute('aria-invalid');

      await user.click(screen.getByText('submit'));
      expect(trigger).toHaveAttribute('aria-invalid', 'true');

      // Arrow Down to focus Option 1 (valid)
      await user.keyboard('{ArrowDown}');
      await user.keyboard('{Enter}');
      expect(trigger).not.toHaveAttribute('aria-invalid');

      await user.click(trigger);
      // Arrow Down to focus Option 2 (invalid)
      await user.keyboard('{ArrowDown}');
      await user.keyboard('{Enter}');
      expect(trigger).toHaveAttribute('aria-invalid', 'true');

      await user.click(trigger);
      // Arrow Down to focus Option 1 (valid)
      await user.keyboard('{ArrowUp}');
      await user.keyboard('{Enter}');
      await flushMicrotasks();
      expect(trigger).not.toHaveAttribute('aria-invalid');
    });

    // flaky in real browser
    it.skipIf(!isJSDOM)('prop: validationMode=onChange', async () => {
      ignoreActWarnings();
      const { user } = await render(
        <Field.Root
          validationMode="onChange"
          validate={(value) => {
            return value === '1' ? 'error' : null;
          }}
        >
          <Select.Root>
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="1">Option 1</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Field.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      expect(trigger).not.toHaveAttribute('aria-invalid');

      await user.click(trigger);

      await flushMicrotasks();

      // Arrow Down to focus the Option 1
      await user.keyboard('{ArrowDown}');
      await user.keyboard('{Enter}');

      expect(trigger).toHaveAttribute('aria-invalid', 'true');
    });

    it('revalidates when the controlled value changes externally', async () => {
      const validateSpy = vi.fn((value: unknown) => ((value as string) === 'b' ? 'error' : null));

      function App() {
        const [value, setValue] = React.useState('a');

        return (
          <React.Fragment>
            <Field.Root validationMode="onChange" validate={validateSpy} name="flavor">
              <Select.Root value={value} onValueChange={(next) => setValue(next as string)}>
                <Select.Trigger data-testid="trigger">
                  <Select.Value />
                </Select.Trigger>
                <Select.Portal>
                  <Select.Positioner>
                    <Select.Popup>
                      <Select.Item value="a">Option A</Select.Item>
                      <Select.Item value="b">Option B</Select.Item>
                    </Select.Popup>
                  </Select.Positioner>
                </Select.Portal>
              </Select.Root>
            </Field.Root>
            <button type="button" onClick={() => setValue('b')}>
              Select externally
            </button>
          </React.Fragment>
        );
      }

      await render(<App />);

      const trigger = screen.getByTestId('trigger');
      const toggle = screen.getByText('Select externally');

      expect(trigger).not.toHaveAttribute('aria-invalid');
      const initialCallCount = validateSpy.mock.calls.length;

      fireEvent.click(toggle);
      await flushMicrotasks();

      expect(validateSpy.mock.calls.length).toBe(initialCallCount + 1);
      expect(validateSpy.mock.lastCall?.[0]).toBe('b');
      expect(trigger).toHaveAttribute('aria-invalid', 'true');
    });

    // flaky in real browser
    it.skipIf(!isJSDOM)('prop: validationMode=onBlur', async () => {
      ignoreActWarnings();
      const { user } = await render(
        <Field.Root
          validationMode="onBlur"
          validate={(value) => {
            return value === '1' ? 'error' : null;
          }}
        >
          <Select.Root>
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="1">Option 1</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
          <Field.Error data-testid="error" />
        </Field.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      expect(trigger).not.toHaveAttribute('aria-invalid');

      await user.click(trigger);

      await flushMicrotasks();

      // Arrow Down to focus the Option 1
      await user.keyboard('{ArrowDown}');
      await user.keyboard('{Enter}');

      fireEvent.blur(trigger);

      await flushMicrotasks();

      await waitFor(() => {
        expect(trigger).toHaveAttribute('aria-invalid', 'true');
      });
    });

    it('Field.Label', async () => {
      await render(
        <Field.Root>
          <Select.Root>
            <Select.Trigger data-testid="trigger" />
            <Select.Portal>
              <Select.Positioner />
            </Select.Portal>
          </Select.Root>
          <Field.Label data-testid="label" nativeLabel={false} render={<span />} />
        </Field.Root>,
      );

      expect(screen.getByTestId('trigger')).toHaveAttribute(
        'aria-labelledby',
        screen.getByTestId('label').id,
      );
    });

    it('Select.Label', async () => {
      await render(
        <Select.Root>
          <Select.Label data-testid="label" />
          <Select.Trigger data-testid="trigger" />
          <Select.Portal>
            <Select.Positioner />
          </Select.Portal>
        </Select.Root>,
      );

      expect(screen.getByTestId('trigger')).toHaveAttribute(
        'aria-labelledby',
        screen.getByTestId('label').id,
      );
    });

    it('does not set fallback aria-labelledby when no label is rendered', async () => {
      await render(
        <Select.Root>
          <Select.Trigger data-testid="trigger" aria-label="Font" />
          <Select.Portal>
            <Select.Positioner />
          </Select.Portal>
        </Select.Root>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('trigger')).not.toHaveAttribute('aria-labelledby');
      });
    });

    it('updates Select.Label linkage when root id changes', async () => {
      const { setProps } = await render(
        <Select.Root id="first">
          <Select.Label data-testid="label">Theme</Select.Label>
          <Select.Trigger data-testid="trigger" />
          <Select.Portal>
            <Select.Positioner />
          </Select.Portal>
        </Select.Root>,
      );

      await setProps({ id: 'second' });

      const label = screen.getByTestId('label');
      const trigger = screen.getByTestId('trigger');
      await waitFor(() => {
        expect(trigger).toHaveAttribute('aria-labelledby', 'second-label');
      });
      expect(trigger).toHaveAttribute('id', 'second');
      expect(label).toHaveAttribute('id', 'second-label');
    });

    it('Select.Label focuses trigger without opening', async () => {
      const { user } = await render(
        <Select.Root>
          <Select.Label data-testid="label">Font</Select.Label>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="sans">Sans-serif</Select.Item>
                <Select.Item value="serif">Serif</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await user.click(screen.getByTestId('label'));

      expect(screen.getByTestId('trigger')).toHaveFocus();
      expect(screen.queryByRole('listbox')).toBe(null);
    });

    it('Field.Label links to trigger and focuses it', async () => {
      const { user } = await render(
        <Field.Root>
          <Field.Label data-testid="label">Font</Field.Label>
          <Select.Root>
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="sans">Sans-serif</Select.Item>
                  <Select.Item value="serif">Serif</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Field.Root>,
      );

      const label = screen.getByTestId<HTMLLabelElement>('label');
      const trigger = screen.getByTestId('trigger');

      expect(label).toHaveAttribute('for', trigger.id);
      expect(trigger).toHaveAttribute('id', label?.htmlFor);

      await user.click(label);

      expect(screen.getByRole('listbox')).toHaveFocus();
    });

    it('Field.Label links to trigger when trigger has an explicit id', async () => {
      const { user } = await render(
        <Field.Root>
          <Field.Label data-testid="label">Font</Field.Label>
          <Select.Root>
            <Select.Trigger data-testid="trigger" id="x-id">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="sans">Sans-serif</Select.Item>
                  <Select.Item value="serif">Serif</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Field.Root>,
      );

      const label = screen.getByTestId<HTMLLabelElement>('label');
      const trigger = screen.getByTestId('trigger');

      expect(trigger).toHaveAttribute('id', 'x-id');
      expect(label).toHaveAttribute('for', 'x-id');
      expect(trigger).toHaveAttribute('id', label?.htmlFor);

      await user.click(label);

      expect(screen.getByRole('listbox')).toHaveFocus();
    });

    it('Field.Description', async () => {
      await render(
        <Field.Root>
          <Select.Root>
            <Select.Trigger data-testid="trigger" aria-describedby="external-description" />
            <Select.Portal>
              <Select.Positioner />
            </Select.Portal>
          </Select.Root>
          <Field.Description data-testid="description" />
        </Field.Root>,
      );

      expect(screen.getByTestId('trigger')).toHaveAttribute(
        'aria-describedby',
        `external-description ${screen.getByTestId('description').id}`,
      );
    });
  });

  describe('dynamic items', () => {
    const { render: renderFakeTimers, clock } = createRenderer({
      clockOptions: {
        shouldAdvanceTime: true,
      },
    });

    clock.withFakeTimers();

    it('skips null items when navigating', async () => {
      function DynamicMenu() {
        const [itemsFiltered, setItemsFiltered] = React.useState(false);

        return (
          <Select.Root
            onOpenChange={(newOpen) => {
              if (newOpen) {
                setTimeout(() => {
                  setItemsFiltered(true);
                }, 0);
              }
            }}
            onOpenChangeComplete={(newOpen) => {
              if (!newOpen) {
                setItemsFiltered(false);
              }
            }}
          >
            <Select.Trigger>Toggle</Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item>Add to Library</Select.Item>
                  {!itemsFiltered && (
                    <React.Fragment>
                      <Select.Item>Add to Playlist</Select.Item>
                      <Select.Item>Play Next</Select.Item>
                      <Select.Item>Play Last</Select.Item>
                    </React.Fragment>
                  )}
                  <Select.Item>Favorite</Select.Item>
                  <Select.Item>Share</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user } = await renderFakeTimers(<DynamicMenu />);

      const trigger = screen.getByText('Toggle');

      await act(async () => {
        trigger.focus();
      });

      await user.keyboard('{ArrowDown}');

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).not.toBe(null);
      });

      await user.keyboard('{ArrowDown}');
      await user.keyboard('{ArrowDown}'); // Share
      await user.keyboard('{ArrowDown}'); // Share still

      expect(screen.queryByRole('option', { name: 'Share' })).toHaveFocus();
    });

    it('unselects the selected item if removed', async () => {
      function DynamicMenu() {
        const [items, setItems] = React.useState(['a', 'b', 'c']);
        const [selectedItem, setSelectedItem] = React.useState<string | null>('a');

        return (
          <div>
            <button
              onClick={() => {
                setItems((prev) => prev.filter((item) => item !== 'a'));
              }}
            >
              Remove
            </button>

            <button
              onClick={() => {
                setItems(['a', 'b', 'c']);
              }}
            >
              Add
            </button>
            <div data-testid="value">{selectedItem}</div>

            <Select.Root value={selectedItem} onValueChange={setSelectedItem}>
              <Select.Trigger>Toggle</Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {items.map((item) => (
                      <Select.Item key={item} value={item}>
                        {item}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </div>
        );
      }

      const { user } = await renderFakeTimers(<DynamicMenu />);

      const trigger = screen.getByText('Toggle');

      await act(async () => {
        trigger.focus();
      });
      await user.keyboard('{ArrowDown}');

      expect(screen.queryByRole('option', { name: 'a' })).toHaveAttribute('data-selected');
      expect(screen.getByTestId('value')).toHaveTextContent('a');

      fireEvent.click(screen.getByText('Remove'));

      expect(screen.queryByRole('option', { name: 'b' })).not.toHaveAttribute('data-selected');

      fireEvent.click(screen.getByText('Add'));

      expect(screen.queryByRole('option', { name: 'a' })).not.toHaveAttribute('data-selected');
    });

    it('resets the value when the selected item is replaced and the item count is unchanged', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      const onValueChange = vi.fn();

      function Test() {
        const [items, setItems] = React.useState(['a', 'b', 'c']);
        const [value, setValue] = React.useState<string | null>('c');

        return (
          <div>
            <Select.Root
              value={value}
              onValueChange={(next) => {
                setValue(next);
                onValueChange(next);
              }}
            >
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {items.map((item) => (
                      <Select.Item key={item} value={item}>
                        {item}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <button data-testid="swap" onClick={() => setItems(['a', 'b', 'd'])}>
              Swap C for D
            </button>
          </div>
        );
      }

      const { user } = await render(<Test />);

      const trigger = screen.getByTestId('trigger');
      expect(trigger).toHaveTextContent('c');

      // The items only register once the popup has mounted.
      await user.click(trigger);
      await waitFor(() => {
        expect(screen.getByRole('listbox')).toBeVisible();
      });

      // Replace "c" with "d" while the popup is open, keeping the count at three.
      fireEvent.click(screen.getByTestId('swap'));

      await waitFor(() => {
        expect(onValueChange.mock.lastCall?.[0]).toBe(null);
      });

      expect(trigger).not.toHaveTextContent('c');
    });

    it('resets the value when every item is replaced and the item count is unchanged', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      const onValueChange = vi.fn();

      function Test() {
        const [items, setItems] = React.useState(['a', 'b', 'c']);
        const [value, setValue] = React.useState<string | null>('c');

        return (
          <div>
            <Select.Root
              value={value}
              onValueChange={(next) => {
                setValue(next);
                onValueChange(next);
              }}
            >
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {items.map((item) => (
                      <Select.Item key={item} value={item}>
                        {item}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <button data-testid="swap" onClick={() => setItems(['x', 'y', 'z'])}>
              Swap all
            </button>
          </div>
        );
      }

      const { user } = await render(<Test />);

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);
      await waitFor(() => {
        expect(screen.getByRole('listbox')).toBeVisible();
      });

      fireEvent.click(screen.getByTestId('swap'));

      await waitFor(() => {
        expect(onValueChange.mock.lastCall?.[0]).toBe(null);
      });
    });

    it('keeps the value when the items are only reordered', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      const onValueChange = vi.fn();

      function Test() {
        const [items, setItems] = React.useState(['a', 'b', 'c']);
        const [value, setValue] = React.useState<string | null>('c');

        return (
          <div>
            <Select.Root
              value={value}
              onValueChange={(next) => {
                setValue(next);
                onValueChange(next);
              }}
            >
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {items.map((item) => (
                      <Select.Item key={item} value={item}>
                        {item}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <button data-testid="reorder" onClick={() => setItems(['c', 'a', 'b'])}>
              Reorder
            </button>
          </div>
        );
      }

      const { user } = await render(<Test />);

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);
      await waitFor(() => {
        expect(screen.getByRole('listbox')).toBeVisible();
      });

      fireEvent.click(screen.getByTestId('reorder'));

      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('data-selected', '');
      });

      // The item set is unchanged, so nothing should have been reconciled away.
      expect(onValueChange).not.toHaveBeenCalled();
      expect(trigger).toHaveTextContent('c');
    });

    it('keeps the value when item values are recreated without isItemEqualToValue', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      const onValueChange = vi.fn();
      const createUsers = () => [{ name: 'alice' }, { name: 'bob' }];

      function Test() {
        const [users, setUsers] = React.useState(createUsers);
        const [value, setValue] = React.useState<{ name: string } | null>(users[1]);

        return (
          <div>
            <Select.Root
              value={value}
              onValueChange={(next) => {
                setValue(next);
                onValueChange(next);
              }}
              itemToStringLabel={(user: { name: string }) => user.name}
            >
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {users.map((user) => (
                      <Select.Item key={user.name} value={user}>
                        {user.name}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <button data-testid="refetch" onClick={() => setUsers(createUsers())}>
              Refetch
            </button>
          </div>
        );
      }

      const { user } = await render(<Test />);

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);
      await waitFor(() => {
        expect(screen.getByRole('listbox')).toBeVisible();
      });
      expect(trigger).toHaveTextContent('bob');

      fireEvent.click(screen.getByTestId('refetch'));
      await flushMicrotasks();

      // The same options came back as new objects; none of them was removed.
      expect(onValueChange).not.toHaveBeenCalled();
      expect(trigger).toHaveTextContent('bob');
    });

    describe('items replaced in place', () => {
      interface Option {
        code: string;
      }

      // Keyed by index, so a replaced item keeps its element.
      function renderOptions(options: readonly unknown[]) {
        return (
          <React.Fragment>
            <Select.Trigger>Toggle</Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  {options.map((option, index) => (
                    <Select.Item key={index} value={option}>
                      {JSON.stringify(option)}
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </React.Fragment>
        );
      }

      function submit(onSubmit: (values: FormDataEntryValue[]) => void) {
        return (event: React.FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          onSubmit(new FormData(event.currentTarget).getAll('choice'));
        };
      }

      const cases = [
        {
          name: 'clears a single value',
          multiple: false,
          initialValue: 'b',
          nextValue: null,
          submitted: [''],
        },
        {
          name: 'keeps the other values in multiple mode',
          multiple: true,
          initialValue: ['a', 'b'],
          nextValue: ['a'],
          submitted: ['a'],
        },
      ];

      it.each(cases)(
        '$name when uncontrolled',
        async ({ multiple, initialValue, nextValue, submitted }) => {
          const onSubmit = vi.fn();
          const onValueChange = vi.fn();

          function App({ options }: { options: string[] }) {
            return (
              <form onSubmit={submit(onSubmit)}>
                <Select.Root<string, boolean>
                  name="choice"
                  defaultOpen
                  modal={false}
                  multiple={multiple}
                  defaultValue={initialValue}
                  onValueChange={(value) => onValueChange(value)}
                >
                  {renderOptions(options)}
                </Select.Root>
                <button type="submit">Submit</button>
              </form>
            );
          }

          const { setProps } = await render(<App options={['a', 'b']} />);
          const replaced = screen.getByRole('option', { name: '"b"' });
          await setProps({ options: ['a', 'c'] });
          expect(screen.getByRole('option', { name: '"c"' })).toBe(replaced);

          fireEvent.click(screen.getByText('Submit'));
          expect(onSubmit.mock.calls).toEqual([[submitted]]);
          expect(onValueChange.mock.calls).toEqual([[nextValue]]);
        },
      );

      it.each(cases)(
        '$name when controlled',
        async ({ multiple, initialValue, nextValue, submitted }) => {
          const onSubmit = vi.fn();
          const onValueChange = vi.fn();

          function App({ options }: { options: string[] }) {
            const [value, setValue] = React.useState<string | string[] | null>(initialValue);
            return (
              <form onSubmit={submit(onSubmit)}>
                <Select.Root<string, boolean>
                  name="choice"
                  defaultOpen
                  modal={false}
                  multiple={multiple}
                  value={value}
                  onValueChange={(next) => {
                    setValue(next);
                    onValueChange(next);
                  }}
                >
                  {renderOptions(options)}
                </Select.Root>
                <button type="submit">Submit</button>
              </form>
            );
          }

          const { setProps } = await render(<App options={['a', 'b']} />);
          await setProps({ options: ['a', 'c'] });

          fireEvent.click(screen.getByText('Submit'));
          expect(onSubmit.mock.calls).toEqual([[submitted]]);
          expect(onValueChange.mock.calls).toEqual([[nextValue]]);
        },
      );

      it('resets to the initial value when it is still in the list', async () => {
        const onSubmit = vi.fn();

        function App({ options }: { options: string[] }) {
          return (
            <form onSubmit={submit(onSubmit)}>
              <Select.Root name="choice" defaultValue="a" modal={false}>
                {renderOptions(options)}
              </Select.Root>
              <button type="submit">Submit</button>
            </form>
          );
        }

        const { setProps, user } = await render(<App options={['a', 'b']} />);
        await user.click(screen.getByText('Toggle'));
        await user.click(screen.getByRole('option', { name: '"b"' }));
        await user.click(screen.getByText('Toggle'));
        await setProps({ options: ['a', 'c'] });

        fireEvent.click(screen.getByText('Submit'));
        expect(onSubmit.mock.calls).toEqual([[['a']]]);
      });

      it('resets an object value that isItemEqualToValue no longer finds', async () => {
        const onSubmit = vi.fn();

        function App({ options }: { options: Option[] }) {
          return (
            <form onSubmit={submit(onSubmit)}>
              <Select.Root<Option>
                name="choice"
                defaultOpen
                modal={false}
                defaultValue={{ code: 'b' }}
                itemToStringValue={(option) => option.code}
                isItemEqualToValue={(a, b) => a.code === b.code}
              >
                {renderOptions(options)}
              </Select.Root>
              <button type="submit">Submit</button>
            </form>
          );
        }

        const { setProps } = await render(<App options={[{ code: 'a' }, { code: 'b' }]} />);

        // Recreated, not replaced.
        await setProps({ options: [{ code: 'a' }, { code: 'b' }] });
        fireEvent.click(screen.getByText('Submit'));
        expect(onSubmit.mock.lastCall).toEqual([['b']]);

        await setProps({ options: [{ code: 'a' }, { code: 'c' }] });
        fireEvent.click(screen.getByText('Submit'));
        expect(onSubmit.mock.lastCall).toEqual([['']]);
      });

      it.each([
        { mode: 'single', multiple: false, value: 'b' },
        { mode: 'multiple', multiple: true, value: ['b'] },
      ])(
        'keeps a $mode value whose item loads after a placeholder is replaced',
        async ({ multiple, value }) => {
          const onSubmit = vi.fn();
          const onValueChange = vi.fn();

          function App({ options }: { options: (string | null)[] }) {
            return (
              <form onSubmit={submit(onSubmit)}>
                <Select.Root<string | null, boolean>
                  name="choice"
                  defaultOpen
                  modal={false}
                  multiple={multiple}
                  defaultValue={value}
                  onValueChange={onValueChange}
                >
                  {renderOptions(options)}
                </Select.Root>
                <button type="submit">Submit</button>
              </form>
            );
          }

          const { setProps } = await render(<App options={[null]} />);
          await setProps({ options: ['a'] });
          await setProps({ options: ['a', 'b'] });

          fireEvent.click(screen.getByText('Submit'));
          expect(onSubmit.mock.calls).toEqual([[['b']]]);
          expect(onValueChange).not.toHaveBeenCalled();
          expect(screen.getByRole('option', { name: '"b"' })).toHaveAttribute('data-selected', '');
        },
      );
    });

    it('resets to default when the selected item is removed from the list', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      function Test() {
        const [items, setItems] = React.useState(['a', 'b', 'c']);
        return (
          <div>
            <Select.Root defaultValue="b">
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {items.map((it) => (
                      <Select.Item key={it} value={it}>
                        {it}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <button
              data-testid="remove-c"
              onClick={() => setItems((prev) => prev.filter((i) => i !== 'c'))}
            >
              Remove C
            </button>
          </div>
        );
      }

      const { user } = await render(<Test />);

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);
      await user.click(screen.getByRole('option', { name: 'c' }));

      await user.click(screen.getByTestId('remove-c'));

      await waitFor(() => {
        expect(trigger).toHaveTextContent('b');
      });

      await user.click(trigger);
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('data-selected', '');
      });
    });

    it('resets via onValueChange and does not break in controlled mode when the selected item is removed', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      function TestControlled() {
        const [items, setItems] = React.useState(['a', 'b', 'c']);
        const [value, setValue] = React.useState<string | null>('c');
        return (
          <div>
            <Select.Root value={value} onValueChange={setValue}>
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {items.map((it) => (
                      <Select.Item key={it} value={it}>
                        {it}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <button
              data-testid="remove-c"
              onClick={() => setItems((prev) => prev.filter((i) => i !== 'c'))}
            >
              Remove C
            </button>
          </div>
        );
      }

      const { user } = await render(<TestControlled />);

      const trigger = screen.getByTestId('trigger');
      expect(trigger).toHaveTextContent('c');

      await user.click(screen.getByTestId('remove-c'));

      // Opening should not break; and no option is selected since the value is missing from list
      await user.click(trigger);

      await waitFor(() => {
        expect(screen.getByRole('listbox')).toBeVisible();
      });

      const options = await screen.findAllByRole('option');
      options.forEach((opt) => {
        expect(opt).not.toHaveAttribute('data-selected');
      });
    });

    it.skipIf(isJSDOM)(
      'resets aligned positioning after controlled value reset and option replacement',
      async () => {
        function Test() {
          const [group, setGroup] = React.useState<'a' | 'b'>('a');
          const [value, setValue] = React.useState<string | null>(null);
          const options = Array.from({ length: 40 }, (_, index) => `${group}-${index}`);

          return (
            <div style={{ paddingTop: 120, paddingLeft: 32 }}>
              <button
                data-testid="replace-options"
                onClick={() => {
                  setGroup('b');
                  setValue(null);
                }}
              >
                Replace options
              </button>
              <Select.Root value={value} onValueChange={setValue}>
                <Select.Trigger data-testid="trigger" style={{ width: 160, height: 36 }}>
                  <Select.Value placeholder="Pick one" />
                </Select.Trigger>
                <Select.Portal>
                  <Select.Positioner data-testid="positioner">
                    <Select.Popup style={{ maxHeight: 'none', minHeight: 100 }}>
                      {options.map((option, index) => (
                        <Select.Item key={index} value={option}>
                          <Select.ItemText>{option}</Select.ItemText>
                        </Select.Item>
                      ))}
                    </Select.Popup>
                  </Select.Positioner>
                </Select.Portal>
              </Select.Root>
            </div>
          );
        }

        const { user } = await render(<Test />);

        const trigger = screen.getByTestId('trigger');

        await user.click(trigger);
        await user.click(await screen.findByRole('option', { name: 'a-35' }));
        await user.click(screen.getByTestId('replace-options'));
        await user.click(trigger);

        const listbox = await screen.findByRole('listbox');
        const positioner = screen.getByTestId('positioner');
        const firstOption = screen.getByRole('option', { name: 'b-0' });

        await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'true'));
        await waitFor(() => expect(listbox.scrollTop).toBe(0));
        await waitFor(() =>
          expect(firstOption.getBoundingClientRect().top).toBeGreaterThanOrEqual(
            positioner.getBoundingClientRect().top,
          ),
        );
      },
    );

    it.skipIf(isJSDOM)(
      'resets aligned positioning when value reset, option replacement, and controlled open happen together',
      async () => {
        function Test() {
          const [group, setGroup] = React.useState<'a' | 'b'>('a');
          const [value, setValue] = React.useState<string | null>(null);
          const [open, setOpen] = React.useState(false);
          const options = Array.from({ length: 40 }, (_, index) => `${group}-${index}`);

          return (
            <div style={{ paddingTop: 120, paddingLeft: 32 }}>
              <button
                data-testid="replace-options-and-open"
                onClick={() => {
                  setGroup('b');
                  setValue(null);
                  setOpen(true);
                }}
              >
                Replace options and open
              </button>
              <Select.Root
                value={value}
                onValueChange={setValue}
                open={open}
                onOpenChange={setOpen}
              >
                <Select.Trigger data-testid="trigger" style={{ width: 160, height: 36 }}>
                  <Select.Value placeholder="Pick one" />
                </Select.Trigger>
                <Select.Portal>
                  <Select.Positioner data-testid="positioner">
                    <Select.Popup style={{ maxHeight: 'none', minHeight: 100 }}>
                      {options.map((option, index) => (
                        <Select.Item key={index} value={option}>
                          <Select.ItemText>{option}</Select.ItemText>
                        </Select.Item>
                      ))}
                    </Select.Popup>
                  </Select.Positioner>
                </Select.Portal>
              </Select.Root>
            </div>
          );
        }

        const { user } = await render(<Test />);

        const trigger = screen.getByTestId('trigger');

        await user.click(trigger);
        await user.click(await screen.findByRole('option', { name: 'a-35' }));
        await user.click(screen.getByTestId('replace-options-and-open'));

        const listbox = await screen.findByRole('listbox');
        const positioner = screen.getByTestId('positioner');
        const firstOption = screen.getByRole('option', { name: 'b-0' });

        await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'true'));
        await waitFor(() => expect(listbox.scrollTop).toBe(0));
        await waitFor(() =>
          expect(firstOption.getBoundingClientRect().top).toBeGreaterThanOrEqual(
            positioner.getBoundingClientRect().top,
          ),
        );
      },
    );

    it.skipIf(isJSDOM)(
      'resets aligned positioning when a stale controlled value, option replacement, and controlled open happen together',
      async () => {
        function Test() {
          const [group, setGroup] = React.useState<'a' | 'b'>('a');
          const [value, setValue] = React.useState<string | null>(null);
          const [open, setOpen] = React.useState(false);
          const options = Array.from({ length: 40 }, (_, index) => `${group}-${index}`);

          return (
            <div style={{ paddingTop: 120, paddingLeft: 32 }}>
              <button
                data-testid="replace-options-and-open"
                onClick={() => {
                  setGroup('b');
                  setOpen(true);
                }}
              >
                Replace options and open
              </button>
              <Select.Root
                value={value}
                onValueChange={setValue}
                open={open}
                onOpenChange={setOpen}
              >
                <Select.Trigger data-testid="trigger" style={{ width: 160, height: 36 }}>
                  <Select.Value placeholder="Pick one" />
                </Select.Trigger>
                <Select.Portal>
                  <Select.Positioner data-testid="positioner">
                    <Select.Popup style={{ maxHeight: 'none', minHeight: 100 }}>
                      {options.map((option, index) => (
                        <Select.Item key={index} value={option}>
                          <Select.ItemText>{option}</Select.ItemText>
                        </Select.Item>
                      ))}
                    </Select.Popup>
                  </Select.Positioner>
                </Select.Portal>
              </Select.Root>
            </div>
          );
        }

        const { user } = await render(<Test />);

        const trigger = screen.getByTestId('trigger');

        await user.click(trigger);
        await user.click(await screen.findByRole('option', { name: 'a-35' }));
        await user.click(screen.getByTestId('replace-options-and-open'));

        const listbox = await screen.findByRole('listbox');
        const positioner = screen.getByTestId('positioner');
        const firstOption = screen.getByRole('option', { name: 'b-0' });

        await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'true'));
        await waitFor(() => expect(listbox.scrollTop).toBe(0));
        await waitFor(() =>
          expect(firstOption.getBoundingClientRect().top).toBeGreaterThanOrEqual(
            positioner.getBoundingClientRect().top,
          ),
        );
      },
    );

    it('falls back to null when both selected and initial default are removed (uncontrolled)', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      function Test() {
        const [items, setItems] = React.useState(['a', 'b', 'c']);
        return (
          <div>
            <Select.Root defaultValue="b">
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {items.map((it) => (
                      <Select.Item key={it} value={it}>
                        {it}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <button
              data-testid="remove-b"
              onClick={() => setItems((prev) => prev.filter((i) => i !== 'b'))}
            >
              Remove B
            </button>
            <button
              data-testid="remove-c"
              onClick={() => setItems((prev) => prev.filter((i) => i !== 'c'))}
            >
              Remove C
            </button>
          </div>
        );
      }

      const { user } = await render(<Test />);

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);
      await user.click(screen.getByRole('option', { name: 'c' }));

      await user.click(screen.getByTestId('remove-b'));
      await user.click(screen.getByTestId('remove-c'));

      // Now no fallback remains; value should reset to null
      await waitFor(() => {
        expect(trigger).toHaveTextContent('');
      });

      await user.click(trigger);

      const options = await screen.findAllByRole('option');
      options.forEach((opt) => {
        expect(opt).not.toHaveAttribute('data-selected');
      });
    });

    it('falls back to null when both selected and initial default are removed (controlled)', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      const handleValueChange = vi.fn();
      function TestControlled() {
        const [items, setItems] = React.useState(['a', 'b', 'c']);
        const [value, setValue] = React.useState<string | null>('b');
        return (
          <form data-testid="form">
            <Select.Root
              name="fruit"
              value={value}
              onValueChange={(next) => {
                handleValueChange(next);
                setValue(next);
              }}
            >
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {items.map((it) => (
                      <Select.Item key={it} value={it}>
                        {it}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <button
              type="button"
              data-testid="remove-b"
              onClick={() => setItems((prev) => prev.filter((i) => i !== 'b'))}
            >
              Remove B
            </button>
            <button
              type="button"
              data-testid="remove-c"
              onClick={() => setItems((prev) => prev.filter((i) => i !== 'c'))}
            >
              Remove C
            </button>
          </form>
        );
      }

      const { user } = await render(<TestControlled />);
      const trigger = screen.getByTestId('trigger');

      const form = screen.getByTestId<HTMLFormElement>('form');
      expect(trigger).toHaveTextContent('b');
      await user.click(trigger);
      await user.click(screen.getByRole('option', { name: 'c' }));
      expect(trigger).toHaveTextContent('c');
      expect(new FormData(form).get('fruit')).toBe('c');

      await user.click(screen.getByTestId('remove-b'));
      expect(handleValueChange.mock.calls).toEqual([['c']]);
      expect(new FormData(form).get('fruit')).toBe('c');
      await user.click(screen.getByTestId('remove-c'));

      await waitFor(() => {
        expect(handleValueChange.mock.calls).toEqual([['c'], [null]]);
      });
      expect(trigger.textContent).toBe('');
      expect(new FormData(form).get('fruit')).toBe('');

      await user.click(trigger);

      const options = await screen.findAllByRole('option');
      options.forEach((opt) => {
        expect(opt).not.toHaveAttribute('data-selected');
      });
    });
  });

  describe('typeahead', () => {
    it('commits the latest equal value object on a closed trigger', async () => {
      const onValueChange = vi.fn();
      const original = { id: 1, label: 'Apple', revision: 1 };
      const replacement = { ...original, revision: 2 };

      function App({ item }: { item: typeof original }) {
        return (
          <Select.Root<typeof original>
            isItemEqualToValue={(a, b) => a.id === b.id}
            onValueChange={onValueChange}
          >
            <Select.Trigger>Choose</Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value={item}>{item.label}</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user, setProps } = await render(<App item={original} />);
      const trigger = screen.getByRole('combobox');
      await act(async () => trigger.focus());
      // Focus mounts the closed list asynchronously. Register the original item first.
      await screen.findByText('Apple');
      await setProps({ item: replacement });
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      await user.keyboard('a');
      expect(onValueChange.mock.calls[0]?.[0]).toBe(replacement);
    });

    it('matches an item by its label when the rendered text differs', async () => {
      const { user } = await render(
        <Select.Root>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner alignItemWithTrigger={false}>
              <Select.Popup>
                <Select.Item value="us" label="United States">
                  <Select.ItemText>Option 1</Select.ItemText>
                </Select.Item>
                <Select.Item value="fr" label="France">
                  <Select.ItemText>Option 2</Select.ItemText>
                </Select.Item>
                <Select.Item value="ca" label="Canada">
                  <Select.ItemText>Option 3</Select.ItemText>
                </Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await act(async () => {
        screen.getByTestId('trigger').focus();
      });
      await user.keyboard('{ArrowDown}');
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Option 1' })).toHaveFocus();
      });

      // Only the label matches; the rendered text is "Option 2".
      await user.keyboard('fr');

      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Option 2' })).toHaveFocus();
      });
    });

    it('starts a new search after focus leaves the select', async () => {
      const { user } = await render(
        <div>
          <Select.Root>
            <Select.Trigger data-testid="trigger">
              <Select.Value data-testid="value" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="apple">apple</Select.Item>
                  <Select.Item value="banana">banana</Select.Item>
                  <Select.Item value="avocado">avocado</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
          <button data-testid="outside">outside</button>
        </div>,
      );

      const trigger = screen.getByTestId('trigger');
      await act(async () => {
        trigger.focus();
      });
      await user.keyboard('b');
      expect(screen.getByTestId('value').textContent).toBe('banana');

      // Leaving and returning within the typeahead timeout must not continue the "b" search.
      await act(async () => {
        screen.getByTestId('outside').focus();
        trigger.focus();
      });
      await user.keyboard('a');

      expect(screen.getByTestId('value').textContent).toBe('avocado');
    });

    it.each([
      { name: 'opens with Space right after typing', keys: 'b ', value: 'banana', open: true },
      {
        name: 'continues the search with Space while a label matches with it',
        keys: 'new j',
        value: 'new jersey',
        open: false,
      },
    ])('$name on a closed trigger', async ({ keys, value, open }) => {
      const { user } = await render(
        <Select.Root>
          <Select.Trigger data-testid="trigger">
            <Select.Value data-testid="value" />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="apple">apple</Select.Item>
                <Select.Item value="banana">banana</Select.Item>
                <Select.Item value="new york">new york</Select.Item>
                <Select.Item value="new jersey">new jersey</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      await act(async () => trigger.focus());
      await flushMicrotasks();
      expect(trigger).toHaveAttribute('aria-expanded', 'false');

      await user.keyboard(keys);

      expect(screen.getByTestId('value').textContent).toBe(value);
      expect(trigger).toHaveAttribute('aria-expanded', String(open));
    });

    it.skipIf(isJSDOM)(
      'starts a new search after Space selects an item in a multiple select',
      async () => {
        const { user } = await render(
          <Select.Root multiple open>
            <Select.Trigger />
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="apple">apple</Select.Item>
                  <Select.Item value="banana">banana</Select.Item>
                  <Select.Item value="cherry">cherry</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>,
        );

        const [apple, banana, cherry] = screen.getAllByRole('option');
        await act(async () => apple.focus());

        await user.keyboard('b');
        await waitFor(() => {
          expect(banana).toHaveFocus();
        });

        await user.keyboard('[Space]');
        expect(banana).toHaveAttribute('aria-selected', 'true');

        await user.keyboard('c');
        await waitFor(() => {
          expect(cherry).toHaveFocus();
        });
      },
    );

    it.skipIf(isJSDOM)(
      'does not trigger selection when Space is pressed during text navigation',
      async () => {
        const handleItemClick = vi.fn();
        const handleValueChange = vi.fn();

        const { user } = await render(
          <Select.Root defaultOpen onValueChange={handleValueChange}>
            <Select.Trigger data-testid="trigger">
              <Select.Value data-testid="value" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="one" onClick={() => handleItemClick()}>
                    Item One
                  </Select.Item>
                  <Select.Item value="two" onClick={() => handleItemClick()}>
                    Item Two
                  </Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>,
        );

        const options = screen.getAllByRole('option');

        await act(async () => {
          options[0].focus();
        });

        await user.keyboard('Item T');

        expect(handleItemClick.mock.calls.length > 0).toBe(false);
        expect(handleValueChange.mock.calls.length > 0).toBe(false);

        await waitFor(() => {
          expect(options[1]).toHaveFocus();
        });
      },
    );

    it('continues the search on a closed trigger after a letter commits a value', async () => {
      const { user } = await render(
        <Select.Root
          items={['Belgium', 'Brazil', 'Romania'].map((value) => ({ value, label: value }))}
        >
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.List>
                  <Select.Item value="Belgium">Belgium</Select.Item>
                  <Select.Item value="Brazil">Brazil</Select.Item>
                  <Select.Item value="Romania">Romania</Select.Item>
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      await act(async () => trigger.focus());

      await user.keyboard('b');
      expect(trigger).toHaveTextContent('Belgium');

      await user.keyboard('r');
      expect(trigger).toHaveTextContent('Brazil');
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    it('skips disabled items and commits the next match via typeahead on a closed trigger', async () => {
      function App() {
        const [value, setValue] = React.useState<string | null>(null);
        return (
          <Select.Root value={value} onValueChange={setValue}>
            <Select.Trigger data-testid="trigger">
              <Select.Value data-testid="value" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="apricot" disabled>
                    apricot
                  </Select.Item>
                  <Select.Item value="avocado">avocado</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user } = await render(<App />);
      const trigger = screen.getByTestId('trigger');
      const valueEl = screen.getByTestId('value');

      // "apricot" and "avocado" both start with "a", but "apricot" is disabled. A single "a"
      // keypress must skip the disabled "apricot" and land on "avocado" — like native `<select>`
      // and arrow-key navigation — not stop on (or bail at) the disabled match.
      await act(async () => trigger.focus());
      await user.keyboard('a');
      expect(valueEl.textContent).toBe('avocado');
    });

    it('commits typeahead on a closed trigger when items are provided', async () => {
      function App() {
        const [value, setValue] = React.useState<string | null>(null);
        return (
          <Select.Root
            items={{ apple: 'Apple', cherry: 'Cherry' }}
            value={value}
            onValueChange={setValue}
          >
            <Select.Trigger data-testid="trigger">
              <Select.Value data-testid="value" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="apple">Apple</Select.Item>
                  <Select.Item value="cherry">Cherry</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user } = await render(<App />);
      const trigger = screen.getByTestId('trigger');
      const valueEl = screen.getByTestId('value');

      // The popup is never opened. With `items` provided the value-change effect no longer
      // force-mounts, so this pins the load-bearing claim that the trigger's own onFocus
      // force-mount still registers the list for closed-trigger typeahead.
      await act(async () => trigger.focus());
      await user.keyboard('c');
      expect(valueEl.textContent).toBe('Cherry');
    });

    it('commits nothing when the only typeahead match is disabled (closed trigger)', async () => {
      function App() {
        const [value, setValue] = React.useState<string | null>(null);
        return (
          <Select.Root value={value} onValueChange={setValue}>
            <Select.Trigger data-testid="trigger">
              <Select.Value data-testid="value" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="cherry">cherry</Select.Item>
                  <Select.Item value="banana" disabled>
                    banana
                  </Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user } = await render(<App />);
      const trigger = screen.getByTestId('trigger');
      const valueEl = screen.getByTestId('value');

      // "banana" is the only "b" item and it's disabled, so there is no selectable match.
      await act(async () => trigger.focus());
      await user.keyboard('b');
      expect(valueEl.textContent).toBe('');
    });

    it('does not let a disabled double-letter item block rapid cycling among enabled matches', async () => {
      function App() {
        const [value, setValue] = React.useState<string | null>(null);
        return (
          <Select.Root value={value} onValueChange={setValue}>
            <Select.Trigger data-testid="trigger">
              <Select.Value data-testid="value" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="aaron" disabled>
                    aaron
                  </Select.Item>
                  <Select.Item value="apple">apple</Select.Item>
                  <Select.Item value="avocado">avocado</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user } = await render(<App />);
      const trigger = screen.getByTestId('trigger');
      const valueEl = screen.getByTestId('value');

      // The disabled "aaron" has a doubled first letter, which would otherwise disable
      // rapid same-letter cycling. Because disabled items are skipped while matching, they
      // must not count toward that guard: pressing "a" twice should cycle apple -> avocado.
      await act(async () => trigger.focus());
      await user.keyboard('a');
      expect(valueEl.textContent).toBe('apple');
      await user.keyboard('a');
      expect(valueEl.textContent).toBe('avocado');
    });

    it.skipIf(isJSDOM)(
      'skips disabled items when highlighting via typeahead on an open popup',
      async () => {
        const { user } = await render(
          <Select.Root defaultOpen>
            <Select.Trigger data-testid="trigger">
              <Select.Value data-testid="value" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="banana">banana</Select.Item>
                  <Select.Item value="apricot" disabled>
                    apricot
                  </Select.Item>
                  <Select.Item value="avocado">avocado</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>,
        );

        const apricot = await screen.findByRole('option', { name: 'apricot' });
        const avocado = screen.getByRole('option', { name: 'avocado' });

        await act(async () => {
          screen.getByRole('option', { name: 'banana' }).focus();
        });

        expect(avocado).not.toHaveAttribute('data-highlighted');

        // Open-state typeahead highlights via `activeIndex` (the closed branch commits the value
        // instead). Typing "a" must skip the disabled "apricot" and highlight "avocado".
        await user.keyboard('a');

        await waitFor(() => {
          expect(avocado).toHaveAttribute('data-highlighted');
        });
        expect(avocado).toHaveFocus();
        expect(apricot).not.toHaveAttribute('data-highlighted');
      },
    );

    it('starts from the first match after value reset (closed)', async () => {
      function App() {
        const [value, setValue] = React.useState<string | null>(null);
        return (
          <React.Fragment>
            <button data-testid="reset" onClick={() => setValue(null)}>
              Reset
            </button>
            <Select.Root value={value} onValueChange={setValue}>
              <Select.Trigger data-testid="trigger">
                <Select.Value data-testid="value" />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="a1">A1</Select.Item>
                    <Select.Item value="a2">A2</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);

      const trigger = screen.getByTestId('trigger');
      const valueEl = screen.getByTestId('value');
      const resetBtn = screen.getByTestId('reset');

      await act(async () => trigger.focus());
      await user.keyboard('a');
      expect(valueEl.textContent).toBe('a1');

      await user.click(resetBtn);

      await act(async () => trigger.focus());
      await user.keyboard('a');
      expect(valueEl.textContent).toBe('a1');
    });

    it('does not jump matches after a closed-state value reset', async () => {
      function App() {
        const [value, setValue] = React.useState<string | null>('dog');
        return (
          <React.Fragment>
            <button data-testid="set-car" onClick={() => setValue('car')}>
              Set car
            </button>
            <Select.Root value={value} onValueChange={setValue}>
              <Select.Trigger data-testid="trigger">
                <Select.Value data-testid="value" />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Item value="car">car</Select.Item>
                    <Select.Item value="cat">cat</Select.Item>
                    <Select.Item value="dog">dog</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);

      const trigger = screen.getByTestId('trigger');
      const valueEl = screen.getByTestId('value');
      const setCarButton = screen.getByTestId('set-car');

      expect(valueEl.textContent).toBe('dog');

      await user.click(setCarButton);
      expect(valueEl.textContent).toBe('car');

      await act(async () => trigger.focus());
      // Focus schedules the closed list to mount so typeahead can read the labels.
      await screen.findByText('cat');
      await user.keyboard('c');
      expect(valueEl.textContent).toBe('cat');

      await user.keyboard('a');
      expect(valueEl.textContent).toBe('cat');
    });
  });

  describe('prop: multiple', () => {
    it('removes selections that no longer exist', async () => {
      function Test() {
        const [items, setItems] = React.useState(['a', 'b', 'c']);
        return (
          <div>
            <Select.Root multiple defaultValue={['a', 'c']}>
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {items.map((it) => (
                      <Select.Item key={it} value={it}>
                        {it}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <button
              data-testid="remove-a"
              onClick={() => setItems((prev) => prev.filter((i) => i !== 'a'))}
            >
              Remove A
            </button>
            <button
              data-testid="remove-c"
              onClick={() => setItems((prev) => prev.filter((i) => i !== 'c'))}
            >
              Remove C
            </button>
          </div>
        );
      }

      const { user } = await render(<Test />);

      const trigger = screen.getByTestId('trigger');
      await user.click(trigger);

      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('data-selected', '');
      });
      expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('data-selected', '');

      // Remove one of the selected items; remaining selection should persist
      await user.click(screen.getByTestId('remove-c'));

      await user.click(trigger);

      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('data-selected', '');
      });
      expect(screen.queryByRole('option', { name: 'c' })).toBe(null);

      // Remove the last selected item; selection should become empty
      await user.click(screen.getByTestId('remove-a'));

      await user.click(trigger);

      const options = await screen.findAllByRole('option');
      options.forEach((opt) => {
        expect(opt).not.toHaveAttribute('data-selected');
      });
    });

    it('removes selections replaced without changing the item count', async () => {
      const onValueChange = vi.fn();

      function Test() {
        const [items, setItems] = React.useState(['a', 'b', 'c']);
        const [value, setValue] = React.useState(['a', 'c']);

        return (
          <div>
            <Select.Root
              multiple
              defaultOpen
              value={value}
              onValueChange={(nextValue) => {
                setValue(nextValue);
                onValueChange(nextValue);
              }}
            >
              <Select.Trigger>
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {items.map((item) => (
                      <Select.Item key={item} value={item}>
                        {item}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <button onClick={() => setItems(['a', 'b', 'd'])}>Replace C with D</button>
          </div>
        );
      }

      await render(<Test />);

      expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('data-selected', '');
      expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('data-selected', '');

      fireEvent.click(screen.getByRole('button', { name: 'Replace C with D' }));

      await waitFor(() => {
        expect(onValueChange.mock.lastCall?.[0]).toEqual(['a']);
      });
      expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('data-selected', '');
      expect(screen.getByRole('option', { name: 'd' })).not.toHaveAttribute('data-selected');
    });

    it('should allow multiple selections when multiple is true', async () => {
      const handleValueChange = vi.fn();

      function App() {
        const [value, setValue] = React.useState<any[]>([]);

        return (
          <Select.Root
            multiple
            value={value}
            onValueChange={(newValue) => {
              setValue(newValue);
              handleValueChange(newValue);
            }}
          >
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="a">a</Select.Item>
                  <Select.Item value="b">b</Select.Item>
                  <Select.Item value="c">c</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user } = await render(<App />);

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);
      await flushMicrotasks();

      const optionA = await screen.findByRole('option', { name: 'a' });
      await user.click(optionA);
      await flushMicrotasks();

      expect(handleValueChange.mock.calls[0][0]).toEqual(['a']);
      expect(optionA).toHaveAttribute('data-selected', '');

      const optionB = screen.getByRole('option', { name: 'b' });
      await user.click(optionB);
      await flushMicrotasks();

      expect(handleValueChange.mock.calls[1][0]).toEqual(['a', 'b']);
      expect(optionA).toHaveAttribute('data-selected', '');
      expect(optionB).toHaveAttribute('data-selected', '');

      expect(screen.getByRole('listbox')).not.toBe(null);
    });

    it('keeps the selection when items are added and none of the selected ones are removed', async () => {
      const handleValueChange = vi.fn();

      function App() {
        const [items, setItems] = React.useState(['a', 'b']);

        return (
          <div>
            <Select.Root multiple open defaultValue={['a']} onValueChange={handleValueChange}>
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {items.map((item) => (
                      <Select.Item key={item} value={item}>
                        {item}
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <button data-testid="add" onClick={() => setItems((prev) => [...prev, 'c'])}>
              Add C
            </button>
          </div>
        );
      }

      const { user } = await render(<App />);

      expect(await screen.findByRole('option', { name: 'a' })).toHaveAttribute('data-selected', '');

      await user.click(screen.getByTestId('add'));

      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'c' })).not.toBe(null);
      });

      // Growing the list must not rewrite a still-valid selection.
      expect(handleValueChange).not.toHaveBeenCalled();
      expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('data-selected', '');
    });

    it('should deselect items when clicked again in multiple mode', async () => {
      const handleValueChange = vi.fn();

      function App() {
        const [value, setValue] = React.useState(['a', 'b']);

        return (
          <Select.Root
            multiple
            value={value}
            onValueChange={(newValue) => {
              setValue(newValue);
              handleValueChange(newValue);
            }}
          >
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="a">a</Select.Item>
                  <Select.Item value="b">b</Select.Item>
                  <Select.Item value="c">c</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user } = await render(<App />);

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);
      await flushMicrotasks();

      const optionA = await screen.findByRole('option', { name: 'a' });
      const optionB = screen.getByRole('option', { name: 'b' });

      expect(optionA).toHaveAttribute('data-selected', '');
      expect(optionB).toHaveAttribute('data-selected', '');

      await user.click(optionA);
      await flushMicrotasks();

      expect(handleValueChange.mock.calls[0][0]).toEqual(['b']);
      expect(optionA).not.toHaveAttribute('data-selected');
      expect(optionB).toHaveAttribute('data-selected', '');
    });

    it('should update selected items when the controlled value prop changes while open', async () => {
      const { setProps } = await render(
        <Select.Root multiple value={['a', 'b']}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      fireEvent.click(trigger);
      await flushMicrotasks();

      expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('data-selected', '');
      expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('data-selected', '');

      await setProps({ value: ['b'] });

      expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('data-selected', '');
      expect(screen.getByRole('option', { name: 'a' })).not.toHaveAttribute('data-selected');
    });

    it('keeps the active index on a deselected item in multiple mode', async () => {
      const { user } = await render(
        <Select.Root multiple value={['a']}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);

      const optionB = await screen.findByRole('option', { name: 'b' });

      await user.click(optionB);

      await waitFor(() => {
        expect(optionB).toHaveAttribute('data-highlighted');
      });

      await user.click(optionB);

      await waitFor(() => {
        expect(optionB).toHaveAttribute('data-highlighted');
      });
    });

    it('highlights the first selected item in rendered order regardless of value order', async () => {
      // `a` renders first but sits in the middle of the value array, so neither end of that
      // array points at it and only the rendered order does.
      const { user } = await render(
        <Select.Root multiple defaultValue={['b', 'a', 'c']}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await user.click(screen.getByTestId('trigger'));

      const optionA = await screen.findByRole('option', { name: 'a' });
      await waitFor(() => {
        expect(optionA).toHaveAttribute('data-highlighted');
      });
      expect(screen.getByRole('option', { name: 'b' })).not.toHaveAttribute('data-highlighted');
      expect(screen.getByRole('option', { name: 'c' })).not.toHaveAttribute('data-highlighted');
    });

    it('re-elects the anchor when the anchor item value changes in place', async () => {
      function App(props: { replaceA?: boolean }) {
        return (
          <Select.Root multiple defaultValue={['a', 'c']}>
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value={props.replaceA ? 'x' : 'a'}>
                    {props.replaceA ? 'x' : 'a'}
                  </Select.Item>
                  <Select.Item value="b">b</Select.Item>
                  <Select.Item value="c">c</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user, setProps } = await render(<App />);

      // The list only mounts on the first open, and stays mounted once closed. Opening
      // first is what makes the swap below happen in place, on items that already
      // registered their values and elected an anchor.
      const trigger = screen.getByTestId('trigger');
      await user.click(trigger);
      await screen.findByRole('option', { name: 'a' });
      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });

      await setProps({ replaceA: true });

      await user.click(trigger);

      const optionC = await screen.findByRole('option', { name: 'c' });
      await waitFor(() => {
        expect(optionC).toHaveAttribute('data-highlighted');
      });
      expect(screen.getByRole('option', { name: 'x' })).not.toHaveAttribute('data-highlighted');
    });

    it('moves the anchor to the next selected item when the anchor item leaves the list', async () => {
      function App(props: { trimmed?: boolean }) {
        return (
          <Select.Root multiple defaultValue={['a', 'b', 'c']}>
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  {!props.trimmed && <Select.Item value="a">a</Select.Item>}
                  <Select.Item value="b">b</Select.Item>
                  <Select.Item value="c">c</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user, setProps } = await render(<App />);

      // The items have to register under the full list before one of them can leave it.
      await user.click(screen.getByTestId('trigger'));
      await screen.findByRole('option', { name: 'a' });
      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });

      await setProps({ trimmed: true });

      await user.click(screen.getByTestId('trigger'));

      const optionB = await screen.findByRole('option', { name: 'b' });
      await waitFor(() => {
        expect(optionB).toHaveAttribute('data-highlighted');
      });
      expect(screen.getByRole('option', { name: 'c' })).not.toHaveAttribute('data-highlighted');
    });

    it('re-anchors backwards when a new isItemEqualToValue identity re-runs every item', async () => {
      // An inline comparer gives every render a new identity, so all item effects re-run. The
      // anchor moving to an earlier item must survive the old anchor's own effect.
      interface Option {
        id: number;
      }
      const options: Option[] = [{ id: 0 }, { id: 1 }, { id: 2 }, { id: 3 }];

      function App(props: { value: Option[] }) {
        return (
          <Select.Root
            multiple
            value={props.value}
            isItemEqualToValue={(a: Option, b: Option) => a.id === b.id}
          >
            <Select.Trigger data-testid="trigger">
              <Select.Value>{() => 'value'}</Select.Value>
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  {options.map((option) => (
                    <Select.Item key={option.id} value={option}>
                      <Select.ItemText>{`opt-${option.id}`}</Select.ItemText>
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user, setProps } = await render(<App value={[{ id: 2 }, { id: 3 }]} />);

      await user.click(screen.getByTestId('trigger'));
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'opt-2' })).toHaveAttribute('data-highlighted');
      });
      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });

      await setProps({ value: [{ id: 0 }, { id: 1 }] });

      await user.click(screen.getByTestId('trigger'));

      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'opt-0' })).toHaveAttribute('data-highlighted');
      });
      expect(screen.getByRole('option', { name: 'opt-1' })).not.toHaveAttribute('data-highlighted');
    });

    it.skipIf(isJSDOM)(
      'aligns the first selected item with the trigger when alignItemWithTrigger is active',
      async () => {
        // The list has to be long enough, and the popup unconstrained enough, for aligned
        // positioning to stay active. Otherwise the popup falls back to a side and the
        // measurement below would be meaningless, so `data-side` is asserted first.
        const options = Array.from({ length: 40 }, (_, index) => `opt-${index}`);

        const { user } = await render(
          <div style={{ paddingTop: 120, paddingLeft: 32 }}>
            <Select.Root multiple defaultValue={['opt-10', 'opt-30']}>
              <Select.Trigger data-testid="trigger" style={{ width: 160, height: 36 }}>
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup data-testid="popup" style={{ maxHeight: 'none', minHeight: 100 }}>
                    {options.map((option) => (
                      <Select.Item key={option} value={option}>
                        <Select.ItemText>{option}</Select.ItemText>
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </div>,
        );

        const trigger = screen.getByTestId('trigger');
        await user.click(trigger);

        const anchorItem = await screen.findByRole('option', { name: 'opt-10' });
        await waitFor(() => {
          expect(anchorItem).toHaveAttribute('data-highlighted');
        });
        await waitFor(() => {
          expect(screen.getByTestId('popup')).toHaveAttribute('data-side', 'none');
        });

        const verticalCenter = (element: Element) => {
          const rect = element.getBoundingClientRect();
          return rect.top + rect.height / 2;
        };

        await waitFor(() => {
          expect(
            Math.abs(verticalCenter(anchorItem) - verticalCenter(trigger)),
          ).toBeLessThanOrEqual(1);
        });
      },
    );

    it('anchors to the first selected item when opened with the keyboard', async () => {
      const { user } = await render(
        <Select.Root multiple defaultValue={['b', 'c']}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await user.keyboard('{Tab}');
      expect(screen.getByTestId('trigger')).toHaveFocus();
      await user.keyboard('{ArrowDown}');

      const optionB = await screen.findByRole('option', { name: 'b' });
      await waitFor(() => {
        expect(optionB).toHaveAttribute('data-highlighted');
      });
      expect(screen.getByRole('option', { name: 'c' })).not.toHaveAttribute('data-highlighted');
    });

    it('continues arrow navigation from the anchor rather than the top of the list', async () => {
      const { user } = await render(
        <Select.Root multiple defaultValue={['b', 'c']}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
                <Select.Item value="d">d</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await user.click(screen.getByTestId('trigger'));
      const optionB = await screen.findByRole('option', { name: 'b' });
      await waitFor(() => {
        expect(optionB).toHaveAttribute('data-highlighted');
      });
      // Focus reaches the anchor asynchronously. Keys sent before it lands are lost.
      await waitFor(() => {
        expect(optionB).toHaveFocus();
      });

      // The next item after the anchor, not `a` at the top.
      await user.keyboard('{ArrowDown}');
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('data-highlighted');
      });

      await user.keyboard('{ArrowUp}');
      await waitFor(() => {
        expect(optionB).toHaveAttribute('data-highlighted');
      });
    });

    it('keeps the highlight on an item deselected with the keyboard', async () => {
      const { user } = await render(
        <Select.Root multiple defaultValue={['b', 'c']}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await user.click(screen.getByTestId('trigger'));
      const optionB = await screen.findByRole('option', { name: 'b' });
      await waitFor(() => {
        expect(optionB).toHaveAttribute('data-highlighted');
      });
      // Focus reaches the anchor asynchronously. Keys sent before it lands are lost.
      await waitFor(() => {
        expect(optionB).toHaveFocus();
      });

      await user.keyboard('{Enter}');
      await waitFor(() => {
        expect(optionB).toHaveAttribute('aria-selected', 'false');
      });
      expect(optionB).toHaveAttribute('data-highlighted');
    });

    it('keeps the highlight on an item deselected with the keyboard when item values are recreated', async () => {
      // The controlled value re-renders the items, which recreates their values.
      function Test() {
        const [value, setValue] = React.useState([{ id: 'b' }, { id: 'c' }]);
        return (
          <Select.Root
            multiple
            value={value}
            onValueChange={setValue}
            // Inline props are recreated on every render, as in typical usage.
            isItemEqualToValue={(item, selected) => item.id === selected.id}
            itemToStringLabel={(item: { id: string }) => item.id}
          >
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  {['a', 'b', 'c'].map((id) => (
                    <Select.Item key={id} value={{ id }}>
                      {id}
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user } = await render(<Test />);

      await user.click(screen.getByTestId('trigger'));
      const optionB = await screen.findByRole('option', { name: 'b' });
      await waitFor(() => {
        expect(optionB).toHaveFocus();
      });
      expect(optionB).toHaveAttribute('data-highlighted');

      await user.keyboard('{Enter}');
      await waitFor(() => {
        expect(optionB).toHaveAttribute('aria-selected', 'false');
      });
      expect(optionB).toHaveAttribute('data-highlighted');
      expect(optionB).toHaveFocus();
    });

    it('anchors to the first selected item in rendered order across groups', async () => {
      // `spinach` renders first but is not the last value, so anchoring to the rendered order
      // and anchoring to the end of the value array give different answers.
      const { user } = await render(
        <Select.Root multiple defaultValue={['spinach', 'plum']}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Group>
                  <Select.GroupLabel>Vegetables</Select.GroupLabel>
                  <Select.Item value="artichoke">artichoke</Select.Item>
                  <Select.Item value="spinach">spinach</Select.Item>
                </Select.Group>
                <Select.Group>
                  <Select.GroupLabel>Fruits</Select.GroupLabel>
                  <Select.Item value="apple">apple</Select.Item>
                  <Select.Item value="plum">plum</Select.Item>
                </Select.Group>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await user.click(screen.getByTestId('trigger'));

      const spinachItem = await screen.findByRole('option', { name: 'spinach' });
      await waitFor(() => {
        expect(spinachItem).toHaveAttribute('data-highlighted');
      });
      expect(screen.getByRole('option', { name: 'plum' })).not.toHaveAttribute('data-highlighted');
    });

    it.skipIf(isJSDOM)(
      'scrolls the first selected item into view on open',
      async ({ onTestFinished }) => {
        const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
        onTestFinished(() => scrollIntoView.mockRestore());
        const options = Array.from({ length: 100 }, (_, index) => `item ${index}`);

        const { user } = await render(
          <Select.Root multiple defaultValue={['item 80', 'item 90']}>
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              {/* Aligned positioning translates the popup instead of scrolling the list, so the
                  scroll path only runs with it turned off. */}
              <Select.Positioner alignItemWithTrigger={false}>
                <Select.Popup style={{ maxHeight: 200, overflowY: 'auto' }}>
                  {options.map((option) => (
                    <Select.Item key={option} value={option}>
                      <Select.ItemText>{option}</Select.ItemText>
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>,
        );

        scrollIntoView.mockClear();
        await user.click(screen.getByTestId('trigger'));

        const selectedItem = await screen.findByRole('option', { name: 'item 80' });
        await waitFor(() => {
          expect(selectedItem).toHaveAttribute('data-highlighted');
        });
        await waitFor(() => {
          expect(scrollIntoView.mock.contexts).toContain(selectedItem);
        });
      },
    );

    it('should handle defaultValue as array in multiple mode', async () => {
      await render(
        <Select.Root multiple defaultValue={['a', 'c']}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      fireEvent.click(trigger);
      await flushMicrotasks();

      expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('data-selected', '');
      expect(screen.getByRole('option', { name: 'b' })).not.toHaveAttribute('data-selected');
      expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('data-selected', '');
    });

    it('should serialize multiple values correctly for form submission', async () => {
      const { container } = await render(
        <Select.Root multiple name="select" value={['a', 'c']}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      // eslint-disable-next-line testing-library/no-container -- No appropriate method on screen since it's a hidden input without any type
      const hiddenInputs = container.querySelectorAll(
        '[name="select"]',
      ) as NodeListOf<HTMLInputElement>;
      expect(hiddenInputs).toHaveLength(2);
      const values = Array.from(hiddenInputs).map((input) => input.value);
      expect(values).toEqual(['a', 'c']);
    });

    it.skipIf(isJSDOM)('does not submit multiple values when disabled', async () => {
      const submitSpy = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        return formData.getAll('select');
      });

      const { user } = await render(
        <form onSubmit={submitSpy}>
          <Select.Root multiple disabled name="select" value={['a', 'c']}>
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="a">a</Select.Item>
                  <Select.Item value="b">b</Select.Item>
                  <Select.Item value="c">c</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
          <button type="submit">Submit</button>
        </form>,
      );

      await user.click(screen.getByRole('button', { name: 'Submit' }));

      expect(submitSpy.mock.calls.length).toBe(1);
      expect(submitSpy.mock.results.at(-1)?.value).toEqual([]);
    });

    it('should serialize empty array as empty string in multiple mode', async () => {
      const { container } = await render(
        <Select.Root multiple name="select">
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      // In multiple mode with empty array, no hidden inputs with name should exist
      // eslint-disable-next-line testing-library/no-container -- No appropriate method on screen since it's a hidden input without any type
      const namedHiddenInputs = container.querySelectorAll('[name="select"]');
      expect(namedHiddenInputs).toHaveLength(0);

      // But the main input should have the serialized empty value for Field validation purposes
      // eslint-disable-next-line testing-library/no-container -- No appropriate method on screen since it's a hidden input without any type
      const mainInput = container.querySelector<HTMLInputElement>('input[aria-hidden="true"]');
      expect(mainInput).not.toBe(null);
      expect(mainInput?.value).toBe('');
    });

    it('does not mark the hidden input as required when selection exists', async () => {
      await render(
        <Select.Root multiple required name="select" value={['a']}>
          <Select.Trigger>
            <Select.Value />
          </Select.Trigger>
        </Select.Root>,
      );

      const hiddenInput = screen.getByRole('textbox', { hidden: true });
      expect(hiddenInput).not.toBe(null);
      expect(hiddenInput).not.toHaveAttribute('required');
    });

    it('keeps the hidden input required when no selection exists', async () => {
      await render(
        <Select.Root multiple required name="select" value={[]}>
          <Select.Trigger>
            <Select.Value />
          </Select.Trigger>
        </Select.Root>,
      );

      const hiddenInput = screen.getByRole('textbox', { hidden: true });
      expect(hiddenInput).not.toBe(null);
      expect(hiddenInput).toHaveAttribute('required');
    });

    it('should not close popup when selecting items in multiple mode', async () => {
      const { user } = await render(
        <Select.Root multiple>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);
      await flushMicrotasks();

      await waitFor(() => {
        expect(screen.getByRole('listbox')).not.toBe(null);
      });

      const optionA = await screen.findByRole('option', { name: 'a' });
      await user.click(optionA);
      await flushMicrotasks();

      expect(screen.getByRole('listbox')).not.toBe(null);

      const optionB = screen.getByRole('option', { name: 'b' });
      await user.click(optionB);
      await flushMicrotasks();

      expect(screen.getByRole('listbox')).not.toBe(null);
    });

    it('should close popup in single select mode', async () => {
      const { user } = await render(
        <Select.Root>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      await user.click(trigger);
      await flushMicrotasks();

      await waitFor(() => {
        expect(screen.getByRole('listbox')).not.toBe(null);
      });

      const optionA = await screen.findByRole('option', { name: 'a' });
      await user.click(optionA);
      await flushMicrotasks();

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });
    });

    it('should update selected items when value prop changes', async () => {
      const { setProps } = await render(
        <Select.Root multiple value={['a']}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      fireEvent.click(trigger);
      await flushMicrotasks();

      expect(await screen.findByRole('option', { name: 'a' })).toHaveAttribute('data-selected', '');
      expect(screen.getByRole('option', { name: 'b' })).not.toHaveAttribute('data-selected');

      await setProps({ value: ['a', 'b', 'c'] });

      expect(screen.getByRole('option', { name: 'a' })).toHaveAttribute('data-selected', '');
      expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('data-selected', '');
      expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('data-selected', '');
    });
  });

  describe('prop: isItemEqualToValue', () => {
    it('matches object values using the provided comparator', async () => {
      const users = [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
      ];

      await render(
        <Select.Root
          value={{ id: 2, name: 'Bob' }}
          itemToStringLabel={(item) => item.name}
          itemToStringValue={(item) => String(item.id)}
          isItemEqualToValue={(item, value) => item.id === value.id}
        >
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                {users.map((user) => (
                  <Select.Item key={user.id} value={user}>
                    {user.name}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      expect(trigger).toHaveTextContent('Bob');

      fireEvent.click(trigger);

      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Bob' })).toHaveAttribute('data-selected', '');
      });
    });

    it('matches object values when the popup is mounted on the initial render', async () => {
      const users = [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
      ];

      await render(
        <Select.Root
          defaultOpen
          value={{ id: 2, name: 'Bob' }}
          itemToStringLabel={(item) => item.name}
          itemToStringValue={(item) => String(item.id)}
          isItemEqualToValue={(item, value) => item.id === value.id}
        >
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                {users.map((user) => (
                  <Select.Item key={user.id} value={user}>
                    {user.name}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      expect(screen.getByRole('option', { name: 'Bob' })).toHaveAttribute('data-selected', '');
      expect(screen.getByRole('option', { name: 'Alice' })).not.toHaveAttribute('data-selected');
    });

    it('passes item as the first comparator argument in multiple mode', async () => {
      const users = [
        { id: 1, name: 'Alice', source: 'item' },
        { id: 2, name: 'Bob', source: 'item' },
      ];

      await render(
        <Select.Root
          multiple
          defaultOpen
          defaultValue={[{ id: 2, name: 'Bob', source: 'selected' }]}
          itemToStringLabel={(item) => item.name}
          itemToStringValue={(item) => String(item.id)}
          isItemEqualToValue={(item, value) =>
            item.id === value.id && item.source === 'item' && value.source === 'selected'
          }
        >
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                {users.map((user) => (
                  <Select.Item key={user.id} value={user}>
                    {user.name}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const option = screen.getByRole('option', { name: 'Bob' });
      expect(option).toHaveAttribute('data-selected', '');

      fireEvent.click(option);

      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Bob' })).not.toHaveAttribute('data-selected');
      });
    });
  });

  describe('prop: onItemHighlighted', () => {
    it('reports the highlighted value and index with the reason for each change', async () => {
      const onItemHighlighted = vi.fn();
      const { user } = await render(
        <Select.Root onItemHighlighted={onItemHighlighted}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );
      const reports = () =>
        onItemHighlighted.mock.calls.map(([value, details]) => [
          value,
          details.reason,
          details.index,
        ]);

      await act(async () => screen.getByTestId('trigger').focus());
      await user.keyboard('[ArrowDown]');
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'a' })).toHaveFocus();
      });
      await user.keyboard('[ArrowDown]');
      await hoverItem(user, screen.getByRole('option', { name: 'c' }));
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'c' })).toHaveAttribute('data-highlighted');
      });
      await user.unhover(screen.getByRole('option', { name: 'c' }));
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'c' })).not.toHaveAttribute('data-highlighted');
      });
      await user.keyboard('[ArrowUp]');
      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });

      expect(reports()).toEqual([
        ['a', REASONS.none, 0],
        ['b', REASONS.keyboard, 1],
        ['c', REASONS.pointer, 2],
        [undefined, REASONS.pointer, -1],
        ['c', REASONS.keyboard, 2],
        [undefined, REASONS.none, -1],
      ]);
    });

    it('reports a typeahead match as a keyboard highlight', async () => {
      const onItemHighlighted = vi.fn();
      const { user } = await render(
        <Select.Root onItemHighlighted={onItemHighlighted}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="apple">Apple</Select.Item>
                <Select.Item value="banana">Banana</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await act(async () => screen.getByTestId('trigger').focus());
      await user.keyboard('[ArrowDown]');
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Apple' })).toHaveFocus();
      });
      onItemHighlighted.mockClear();

      await user.keyboard('b');
      await waitFor(() => {
        expect(onItemHighlighted).toHaveBeenCalledTimes(1);
      });
      expect(onItemHighlighted.mock.calls[0][0]).toBe('banana');
      expect(onItemHighlighted.mock.calls[0][1].reason).toBe(REASONS.keyboard);
    });
  });

  describe('prop: highlightItemOnHover', () => {
    it('highlights an item on mouse move by default', async () => {
      const { user } = await render(
        <Select.Root defaultOpen>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const optionB = screen.getByRole('option', { name: 'b' });
      await hoverItem(user, optionB);

      await waitFor(() => {
        expect(optionB).toHaveAttribute('data-highlighted');
      });
    });

    it.skipIf(isJSDOM)(
      'highlights the first item after opening when alignItemWithTrigger is active and no value is selected',
      async () => {
        await render(
          <div style={{ paddingTop: 120, paddingLeft: 24 }}>
            <Select.Root>
              <Select.Trigger data-testid="trigger" style={{ width: 120, height: 36 }}>
                <Select.Value placeholder="Pick one" />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup style={{ maxHeight: 'none' }}>
                    <Select.Item value="a">a</Select.Item>
                    <Select.Item value="b">b</Select.Item>
                    <Select.Item value="c">c</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </div>,
        );

        const trigger = screen.getByTestId('trigger');
        fireEvent.pointerDown(trigger, { pointerType: 'mouse' });
        fireEvent.mouseDown(trigger);

        const optionA = await screen.findByRole('option', { name: 'a' });

        await waitFor(() => {
          expect(optionA).toHaveAttribute('data-highlighted');
        });
      },
    );

    it('does not highlight items from mouse movement when disabled', async () => {
      const { user } = await render(
        <Select.Root defaultOpen highlightItemOnHover={false}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const optionB = screen.getByRole('option', { name: 'b' });
      await hoverItem(user, optionB);

      await flushMicrotasks();

      expect(optionB).not.toHaveAttribute('data-highlighted');
    });

    it('does not remove highlight when mousing out of popup when disabled', async () => {
      const { user } = await render(
        <Select.Root defaultOpen highlightItemOnHover={false}>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const optionA = screen.getByRole('option', { name: 'a' });
      await hoverItem(user, optionA);

      const popup = screen.getByRole('listbox');
      await waitFor(() => {
        expect(popup).toHaveFocus();
      });

      await user.keyboard('{ArrowDown}');

      await waitFor(() => {
        expect(optionA).toHaveAttribute('data-highlighted');
      });

      await user.unhover(popup);

      await waitFor(() => {
        expect(optionA).toHaveAttribute('data-highlighted');
      });
    });
  });

  describe('groups', () => {
    it('navigates across groups without stopping on labels or separators', async () => {
      const { user } = await render(
        <Select.Root>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner alignItemWithTrigger={false}>
              <Select.Popup>
                <Select.Group>
                  <Select.GroupLabel>Fruits</Select.GroupLabel>
                  <Select.Item value="apple">apple</Select.Item>
                  <Select.Item value="banana">banana</Select.Item>
                </Select.Group>
                <Select.Separator />
                <Select.Group>
                  <Select.GroupLabel>Vegetables</Select.GroupLabel>
                  <Select.Item value="carrot">carrot</Select.Item>
                  <Select.Item value="leek">leek</Select.Item>
                </Select.Group>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await act(async () => {
        screen.getByTestId('trigger').focus();
      });
      await user.keyboard('{ArrowDown}');
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'apple' })).toHaveFocus();
      });

      await user.keyboard('{ArrowDown}{ArrowDown}');
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'carrot' })).toHaveFocus();
      });

      await user.keyboard('{End}');
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'leek' })).toHaveFocus();
      });

      await user.keyboard('{Home}');
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'apple' })).toHaveFocus();
      });
    });
  });

  describe.skipIf(isJSDOM)('item-aligned popup interaction', () => {
    const items = Array.from({ length: 30 }, (_, index) => `Item ${index}`);

    function AlignedSelect() {
      return (
        <div style={{ paddingTop: 240 }}>
          <Select.Root defaultValue="Item 15">
            <Select.Trigger data-testid="trigger" style={{ height: 30 }}>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup data-testid="popup" style={{ maxHeight: 200 }}>
                  {items.map((item) => (
                    <Select.Item key={item} value={item} style={{ height: 30 }}>
                      {item}
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </div>
      );
    }

    async function settleFrames() {
      await act(async () => {
        await waitSingleFrame();
        await waitSingleFrame();
      });
    }

    function getPopupGeometry() {
      const popup = screen.getByTestId('popup');
      const rect = popup.getBoundingClientRect();
      return { top: rect.top, height: rect.height, scrollTop: popup.scrollTop };
    }

    it('does not move the popup or its list when hovering items at its edges', async () => {
      const { user } = await render(<AlignedSelect />);
      await user.click(screen.getByTestId('trigger'));
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Item 15' })).toHaveFocus();
      });
      await settleFrames();
      const before = getPopupGeometry();
      const popupRect = screen.getByTestId('popup').getBoundingClientRect();
      const options = screen.getAllByRole('option');
      const topEdgeItem = options.find((option) => {
        return option.getBoundingClientRect().bottom > popupRect.top;
      })!;
      const bottomEdgeItem = options
        .filter((option) => {
          return option.getBoundingClientRect().top < popupRect.bottom;
        })
        .at(-1)!;

      for (const item of [bottomEdgeItem, topEdgeItem]) {
        // eslint-disable-next-line no-await-in-loop
        await hoverItem(user, item);
        // eslint-disable-next-line no-await-in-loop
        await waitFor(() => {
          expect(item).toHaveAttribute('data-highlighted');
        });
        // eslint-disable-next-line no-await-in-loop
        await settleFrames();
        expect(getPopupGeometry()).toEqual(before);
      }
    });

    it('keeps the highlighted item visible while keyboard navigation grows the popup', async () => {
      // An early selected item near the bottom of the viewport opens the popup short, so
      // navigating down has to grow it toward its max height.
      const { user } = await render(
        <div style={{ position: 'fixed', left: 20, bottom: 160 }}>
          <Select.Root defaultValue="Item 1">
            <Select.Trigger data-testid="trigger" style={{ height: 30 }}>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner data-testid="positioner">
                <Select.Popup data-testid="popup" style={{ maxHeight: 400 }}>
                  {items.map((item) => (
                    <Select.Item key={item} value={item} style={{ height: 30 }}>
                      <Select.ItemText>{item}</Select.ItemText>
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </div>,
      );
      await act(async () => {
        screen.getByTestId('trigger').focus();
      });
      await user.keyboard('{ArrowDown}');
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'Item 1' })).toHaveFocus();
      });
      await settleFrames();
      const positioner = screen.getByTestId('positioner');
      const initialHeight = positioner.getBoundingClientRect().height;

      function isInsidePopup(name: string) {
        const popupRect = screen.getByTestId('popup').getBoundingClientRect();
        const itemRect = screen.getByRole('option', { name }).getBoundingClientRect();
        return itemRect.top >= popupRect.top - 1 && itemRect.bottom <= popupRect.bottom + 1;
      }

      async function navigate(from: number, to: number) {
        await user.keyboard('{ArrowDown}'.repeat(to - from));
        await waitFor(() => {
          expect(screen.getByRole('option', { name: `Item ${to}` })).toHaveFocus();
        });
        await settleFrames();
      }

      // While there is room to grow, the popup grows instead of scrolling its first items away.
      await navigate(1, 9);
      expect(positioner.getBoundingClientRect().height).toBeGreaterThan(initialHeight);
      expect(isInsidePopup('Item 0')).toBe(true);
      expect(isInsidePopup('Item 9')).toBe(true);

      await navigate(9, 25);
      expect(positioner.getBoundingClientRect().height).toBeGreaterThan(initialHeight + 100);
      expect(isInsidePopup('Item 25')).toBe(true);
    });
  });

  describe('opening', () => {
    it('does not carry an ArrowUp opening over to a later pointer opening', async () => {
      // A selected item claims the keyboard opening, so the ArrowUp is never consumed.
      function Test() {
        const [value, setValue] = React.useState<string | null>('b');
        return (
          <div>
            <button data-testid="clear" onClick={() => setValue(null)}>
              Clear
            </button>
            <Select.Root value={value} onValueChange={setValue}>
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner alignItemWithTrigger={false}>
                  <Select.Popup>
                    <Select.Item value="a">a</Select.Item>
                    <Select.Item value="b">b</Select.Item>
                    <Select.Item value="c">c</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </div>
        );
      }

      const { user } = await render(<Test />);
      const trigger = screen.getByTestId('trigger');
      await act(async () => {
        trigger.focus();
      });
      await user.keyboard('{ArrowUp}');
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'b' })).toHaveFocus();
      });
      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
      });

      await user.click(screen.getByTestId('clear'));
      await user.click(trigger);
      await waitFor(() => {
        expect(screen.getByRole('listbox')).toHaveFocus();
      });
      await act(async () => {
        await wait(50);
      });

      expect(screen.getByRole('option', { name: 'c' })).not.toHaveAttribute('data-highlighted');
    });
  });

  describe('closing', () => {
    it('reports a close after the parent declined an open without canceling it', async () => {
      const handleOpenChange = vi.fn();
      const actionsRef = React.createRef<Select.Root.Actions>();

      function App() {
        const [open, setOpen] = React.useState(false);
        return (
          <Select.Root
            actionsRef={actionsRef}
            open={open}
            onOpenChange={(nextOpen, eventDetails) => {
              handleOpenChange(nextOpen, eventDetails.reason);
              if (!nextOpen) {
                setOpen(false);
              }
            }}
          >
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="a">a</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user } = await render(<App />);
      await user.click(screen.getByTestId('trigger'));
      await waitFor(() => {
        expect(handleOpenChange).toHaveBeenLastCalledWith(true, REASONS.triggerPress);
      });
      expect(screen.queryByRole('listbox')).toBe(null);

      await act(async () => {
        actionsRef.current!.close();
      });

      // The store can't tell a declined open from one the parent applies later, so the close is
      // reported.
      expect(handleOpenChange).toHaveBeenLastCalledWith(false, REASONS.imperativeAction);
    });

    it('does not report a close after the parent canceled an open', async () => {
      const handleOpenChange = vi.fn();
      const actionsRef = React.createRef<Select.Root.Actions>();

      function App() {
        const [open, setOpen] = React.useState(false);
        return (
          <Select.Root
            actionsRef={actionsRef}
            open={open}
            onOpenChange={(nextOpen, eventDetails) => {
              handleOpenChange(nextOpen, eventDetails.reason);
              if (nextOpen) {
                eventDetails.cancel();
              } else {
                setOpen(false);
              }
            }}
          >
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="a">a</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      const { user } = await render(<App />);
      await user.click(screen.getByTestId('trigger'));
      await waitFor(() => {
        expect(handleOpenChange).toHaveBeenLastCalledWith(true, REASONS.triggerPress);
      });

      await act(async () => {
        actionsRef.current!.close();
      });

      expect(handleOpenChange.mock.calls).toEqual([[true, REASONS.triggerPress]]);
    });

    it('does not notify the interactions of a close that onOpenChange cancels', async () => {
      const onOpenChange = vi.fn((open: boolean, eventDetails: Select.Root.ChangeEventDetails) => {
        if (!open) {
          eventDetails.cancel();
        }
      });
      const handleInteractionOpenChange = vi.fn();

      function InteractionOpenChangeListener() {
        const store = useSelectRootContext();
        React.useEffect(() => {
          store.context.events.on('openChange', handleInteractionOpenChange);
          return () => {
            store.context.events.off('openChange', handleInteractionOpenChange);
          };
        }, [store]);
        return null;
      }

      const { user } = await render(
        <Select.Root defaultOpen onOpenChange={onOpenChange}>
          <InteractionOpenChangeListener />
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Item value="a">a</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      expect(await screen.findByRole('listbox')).not.toBe(null);

      await user.keyboard('{Escape}');

      expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything());
      expect(screen.getByRole('listbox')).not.toBe(null);
      expect(handleInteractionOpenChange).not.toHaveBeenCalled();
    });

    it.skipIf(isJSDOM)(
      'keeps the highlight on the item while the popup animates out',
      async ({ onTestFinished }) => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
        onTestFinished(() => {
          globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
        });

        const { user } = await render(
          <React.Fragment>
            <style>
              {`@keyframes select-test-exit { to { opacity: 0; } }
              .select-test-exit[data-ending-style] { animation: select-test-exit 10s; }`}
            </style>
            <Select.Root>
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner alignItemWithTrigger={false}>
                  <Select.Popup className="select-test-exit" data-testid="popup">
                    <Select.Item value="a">a</Select.Item>
                    <Select.Item value="b">b</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </React.Fragment>,
        );

        await act(async () => {
          screen.getByTestId('trigger').focus();
        });
        await user.keyboard('{ArrowDown}');
        const optionA = await screen.findByRole('option', { name: 'a' });
        const optionB = screen.getByRole('option', { name: 'b' });
        await waitFor(() => {
          expect(optionA).toHaveFocus();
        });
        await user.keyboard('{ArrowDown}');
        await waitFor(() => {
          expect(optionB).toHaveFocus();
        });

        await user.keyboard('{Escape}');

        await waitFor(() => {
          expect(screen.getByTestId('popup')).toHaveAttribute('data-ending-style');
        });
        expect(optionB).toHaveAttribute('data-highlighted');

        // Items moving under the pointer while the popup fades out don't take the highlight.
        fireEvent.mouseMove(optionA, {
          movementX: 1,
          movementY: 1,
        });
        expect(optionB).toHaveAttribute('data-highlighted');
      },
    );
  });

  describe('trigger render cost', () => {
    it('does not re-render the trigger while navigating the list', async () => {
      let triggerRenders = 0;

      const { user } = await render(
        <Select.Root>
          <Select.Trigger
            render={(props) => {
              triggerRenders += 1;
              return <button type="button" {...props} />;
            }}
          >
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                {Array.from({ length: 10 }, (_, index) => (
                  <Select.Item key={index} value={String(index)}>{`Item ${index}`}</Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await user.click(screen.getByRole('combobox'));
      await waitFor(() => {
        expect(screen.queryByRole('listbox')).not.toBe(null);
      });
      await flushMicrotasks();

      triggerRenders = 0;
      await user.keyboard('[ArrowDown][ArrowDown][ArrowDown]');
      await flushMicrotasks();

      // See the matching assertion in MenuRoot.test.tsx: the shared list-navigation hook must not
      // rebuild trigger props when the highlight moves.
      expect(triggerRenders).toBe(0);
    });
  });

  describe('item render cost', () => {
    it.each([
      { name: 'single', multiple: false, Wrapper: React.Fragment, input: null },
      { name: 'multiple', multiple: true, Wrapper: React.Fragment, input: null },
      {
        name: 'filterable',
        multiple: false,
        Wrapper: Select.FilterProvider,
        input: <Select.Input />,
      },
    ])(
      'does not re-render an item without a highlight when a $name select opens or closes',
      async ({ multiple, Wrapper, input }) => {
        let itemRenders = 0;

        const { user } = await render(
          <Wrapper>
            <Select.Root multiple={multiple} modal={false}>
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    {input}
                    <Select.List>
                      {['a', 'b', 'c'].map((value) => (
                        <Select.Item
                          key={value}
                          value={value}
                          render={(props) => {
                            // Opening highlights the first item, which has to re-render.
                            if (value === 'c') {
                              itemRenders += 1;
                            }
                            return <div {...props} />;
                          }}
                        >
                          {value}
                        </Select.Item>
                      ))}
                    </Select.List>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Wrapper>,
        );
        const trigger = screen.getByTestId('trigger');

        // The items stay mounted after the first opening.
        await act(async () => trigger.focus());
        await user.keyboard('{Enter}');
        await flushMicrotasks();
        await user.keyboard('{Escape}');
        await flushMicrotasks();
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(itemRenders).toBeGreaterThan(0);

        itemRenders = 0;
        await user.keyboard('{Enter}');
        await flushMicrotasks();
        expect(trigger).toHaveAttribute('aria-expanded', 'true');
        expect(itemRenders).toBe(0);

        await user.keyboard('{Escape}');
        await flushMicrotasks();
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(itemRenders).toBe(0);
      },
    );
  });

  it('only passes single items to isItemEqualToValue when a selected item is removed in multiple mode', async () => {
    interface Item {
      code: string;
    }

    const onValueChange = vi.fn();
    const isItemEqualToValue = (a: Item, b: Item) => a.code.toLowerCase() === b.code.toLowerCase();

    function App({ codes }: { codes: string[] }) {
      return (
        <Select.Root<Item, true>
          open
          multiple
          defaultValue={[{ code: 'A' }, { code: 'B' }]}
          isItemEqualToValue={isItemEqualToValue}
          onValueChange={onValueChange}
        >
          <Select.Trigger>
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                {codes.map((code) => (
                  <Select.Item key={code} value={{ code }}>
                    {code}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      );
    }

    const { setProps } = await render(<App codes={['A', 'B', 'C']} />);
    expect(screen.getAllByRole('option')).toHaveLength(3);

    await setProps({ codes: ['A', 'C'] });
    expect(onValueChange.mock.calls.map((call) => call[0])).toEqual([[{ code: 'A' }]]);
  });
});
