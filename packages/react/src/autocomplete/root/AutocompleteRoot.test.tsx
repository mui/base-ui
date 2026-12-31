import { expect, vi, describe, beforeEach, it } from 'vitest';
import * as React from 'react';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import {
  createFormDataSpy,
  createRenderer,
  hoverItem,
  isJSDOM,
  popupFocusConformanceTests,
  positionerConformanceTests,
  resetForm,
} from '#test-utils';
import { Autocomplete, AutocompleteSeparatorDataAttributes } from '@base-ui/react/autocomplete';
import { Dialog } from '@base-ui/react/dialog';
import { Field } from '@base-ui/react/field';
import { Form } from '@base-ui/react/form';
import { Input } from '@base-ui/react/input';
import { REASONS } from '../../internals/reasons';
import { portalConformanceTests } from '../../../test/portalConformanceTests';

describe('<Autocomplete.Root />', () => {
  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render, renderToString } = createRenderer();

  // Only an input inside the popup moves focus: with the input outside, focus stays on it.
  describe('input inside the popup', () => {
    popupFocusConformanceTests({
      render,
      triggerRole: 'combobox',
      // The input inside the popup takes focus on open.
      initialFocus: false,
      // Focusing the trigger mounts the list so typeahead works while closed.
      alwaysMounted: true,
      focusTrap: false,
      createComponent: ({
        children,
        open,
        onOpenChange,
        keepMounted,
        initialFocus,
        finalFocus,
        'data-testid': testId,
      }) => (
        <Autocomplete.Root open={open} onOpenChange={onOpenChange}>
          <Autocomplete.Trigger>Open</Autocomplete.Trigger>
          <Autocomplete.Portal keepMounted={keepMounted}>
            <Autocomplete.Positioner>
              <Autocomplete.Popup
                data-testid={testId}
                initialFocus={initialFocus}
                finalFocus={finalFocus}
              >
                {children}
                <Autocomplete.Input aria-label="Filter" />
                <Autocomplete.List>
                  <Autocomplete.Item value="close">Close</Autocomplete.Item>
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>
      ),
    });
  });

  portalConformanceTests({
    render,
    createComponent: (props) => (
      <Autocomplete.Root open>
        <Autocomplete.Portal {...props.portal}>
          <Autocomplete.Positioner>
            <Autocomplete.Popup data-testid="popup">{props.children}</Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>
    ),
  });

  positionerConformanceTests({
    render,
    stableState: false,
    createComponent: ({ root, trigger, positioner, popup }) => (
      <Autocomplete.Root {...root}>
        <Autocomplete.Input {...trigger} />
        <Autocomplete.Portal>
          <Autocomplete.Positioner {...positioner}>
            <Autocomplete.Popup {...popup}>Popup</Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>
    ),
  });

  it('exposes the orientation attribute rendered by Separator', async () => {
    await render(<Autocomplete.Separator orientation="vertical" />);

    const separator = screen.getByRole('presentation');
    expect(separator).toHaveAttribute(AutocompleteSeparatorDataAttributes.orientation, 'vertical');
  });

  describe('manual unmount lifecycle', () => {
    function Popup(
      props: Pick<
        Autocomplete.Root.Props<string>,
        'open' | 'defaultOpen' | 'onOpenChange' | 'onOpenChangeComplete' | 'actionsRef'
      >,
    ) {
      const [open, setOpen] = React.useState(props.defaultOpen ?? false);
      return (
        <Autocomplete.Root
          {...props}
          openOnInputClick
          open={props.open ?? open}
          onOpenChange={(nextOpen, details) => {
            props.onOpenChange?.(nextOpen, details);
            if (!details.isCanceled) {
              setOpen(nextOpen);
            }
          }}
        >
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  <Autocomplete.Item value="apple">Apple</Autocomplete.Item>
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>
      );
    }

    it('automatically unmounts with an actions ref and completes closing once', async () => {
      const actionsRef = React.createRef<Autocomplete.Root.Actions>();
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
      const actionsRef = React.createRef<Autocomplete.Root.Actions>();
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
      const actionsRef = React.createRef<Autocomplete.Root.Actions>();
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
      const actionsRef = React.createRef<Autocomplete.Root.Actions>();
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
      const actionsRef = React.createRef<Autocomplete.Root.Actions>();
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
      const actionsRef = React.createRef<Autocomplete.Root.Actions>();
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
      const actionsRef = React.createRef<Autocomplete.Root.Actions>();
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
      const actionsRef = React.createRef<Autocomplete.Root.Actions>();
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

    it('does not call `onOpenChange` when the `close` action is called while closed', async () => {
      const actionsRef = React.createRef<Autocomplete.Root.Actions>();
      const onOpenChange = vi.fn();
      await render(<Popup actionsRef={actionsRef} onOpenChange={onOpenChange} />);

      act(() => actionsRef.current!.close());
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(screen.getByRole('combobox')).toHaveAttribute('aria-expanded', 'false');
    });

    it('completes closing once when `unmount` is called twice in one batch', async () => {
      const actionsRef = React.createRef<Autocomplete.Root.Actions>();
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
  describe('keyboard interactions', () => {
    // Browsers report keyCode 229 for every keydown an IME handles, including the committing Enter.
    it('does not fill the input with the highlighted item on an Enter that commits IME text', async () => {
      const onValueChange = vi.fn();
      const { user } = await render(
        <Autocomplete.Root items={['apple', 'banana']} onValueChange={onValueChange}>
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );
      const input = screen.getByTestId('input');
      await act(async () => input.focus());
      await user.keyboard('{ArrowDown}{ArrowDown}');
      const apple = screen.getByRole('option', { name: 'apple' });
      await waitFor(() => {
        expect(apple).toHaveAttribute('data-highlighted');
      });

      fireEvent.keyDown(input, { key: 'Enter', keyCode: 229, which: 229 });
      await flushMicrotasks();

      expect(input).toHaveValue('');
      expect(onValueChange).not.toHaveBeenCalled();
      expect(input).toHaveAttribute('aria-expanded', 'true');
    });

    it('closes popup on Tab after selecting with Enter and typing again', async () => {
      const { user } = await render(
        <Autocomplete.Root items={['alpha', 'alpine', 'beta']} autoHighlight>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
          <button />
        </Autocomplete.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');

      await user.click(input);
      await user.type(input, 'al');

      const firstOption = await screen.findByRole('option', { name: 'alpha' });
      expect(firstOption).toHaveAttribute('data-highlighted');

      await user.keyboard('{Enter}');
      expect(input.value).toBe('alpha');

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });

      await user.clear(input);
      await user.type(input, 'a');

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).not.toBe(null);
      });

      await user.tab();

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });
    });

    it('fills the input with the highlighted item on Space while the input is empty', async () => {
      const onValueChange = vi.fn();
      const { user } = await render(
        <Autocomplete.Root items={['alpha', 'beta']} onValueChange={onValueChange}>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      await user.click(input);
      await user.keyboard('{ArrowDown}');
      const alpha = await screen.findByRole('option', { name: 'alpha' });
      await user.keyboard('{ArrowDown}');
      await waitFor(() => {
        expect(alpha).toHaveAttribute('data-highlighted');
      });
      expect(input.value).toBe('');

      await user.keyboard(' ');

      expect(input.value).toBe('alpha');
      expect(onValueChange.mock.lastCall?.[0]).toBe('alpha');
    });
  });

  describe('input inside popup composition', () => {
    // Vitest's browser runner cannot wrap mount-time adapter updates in React act.
    // Keep the subtree mounted there while preserving unmount/remount coverage in jsdom.
    const keepPopupMounted = !isJSDOM;

    it('commits a keyboard selection, restores trigger focus, and preserves it on reopen', async () => {
      const { user } = await render(
        <Autocomplete.Root items={['alpha', 'alpine', 'beta']} autoHighlight>
          <Autocomplete.Trigger data-testid="trigger">
            <Autocomplete.Value />
          </Autocomplete.Trigger>
          <Autocomplete.Portal keepMounted={keepPopupMounted}>
            <Autocomplete.Positioner>
              <Autocomplete.Popup aria-label="Commands">
                <Autocomplete.Input data-testid="input" />
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      await user.click(trigger);

      const input = await screen.findByTestId('input');
      await waitFor(() => expect(input).toHaveFocus());
      await user.type(input, 'al');

      const alpha = screen.getByRole('option', { name: 'alpha' });
      await waitFor(() => expect(alpha).toHaveAttribute('data-highlighted'));
      await user.keyboard('{Enter}');

      await waitFor(() => expect(screen.queryByRole('dialog')).toBe(null));
      expect(trigger).toHaveFocus();
      expect(trigger).toHaveTextContent('alpha');

      await user.click(trigger);

      expect(await screen.findByTestId('input')).toHaveValue('alpha');
      expect(await screen.findByRole('option', { name: 'alpha' })).not.toBe(null);

      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBe(null));
    });

    it('preserves the typed value when the popup is dismissed with Escape', async () => {
      const onValueChange = vi.fn();
      const { user } = await render(
        <Autocomplete.Root items={['alpha', 'alpine', 'beta']} onValueChange={onValueChange}>
          <Autocomplete.Trigger data-testid="trigger">
            <Autocomplete.Value />
          </Autocomplete.Trigger>
          <Autocomplete.Portal keepMounted={keepPopupMounted}>
            <Autocomplete.Positioner>
              <Autocomplete.Popup aria-label="Commands">
                <Autocomplete.Input data-testid="input" />
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      await user.click(trigger);
      const input = await screen.findByTestId('input');
      await waitFor(() => expect(input).toHaveFocus());
      await user.type(input, 'al');
      await user.keyboard('{Escape}');

      await waitFor(() => expect(screen.queryByRole('dialog')).toBe(null));
      expect(trigger).toHaveFocus();
      expect(trigger).toHaveTextContent('al');
      expect(onValueChange.mock.lastCall?.[0]).toBe('al');

      await user.click(trigger);

      expect(await screen.findByTestId('input')).toHaveValue('al');
      expect(await screen.findByRole('option', { name: 'alpha' })).not.toBe(null);
      expect(await screen.findByRole('option', { name: 'alpine' })).not.toBe(null);
      await waitFor(() => expect(screen.queryByRole('option', { name: 'beta' })).toBe(null));

      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBe(null));
    });
  });

  it('applies hidden-input autofill to the popup input value', async () => {
    const onValueChange = vi.fn();
    await render(
      <Autocomplete.Root name="search" onValueChange={onValueChange}>
        <Autocomplete.Trigger>
          <Autocomplete.Value />
        </Autocomplete.Trigger>
        <Autocomplete.Portal>
          <Autocomplete.Positioner>
            <Autocomplete.Popup>
              <Autocomplete.Input />
              <Autocomplete.List>
                <Autocomplete.Item value="alpha">alpha</Autocomplete.Item>
                <Autocomplete.Item value="beta">beta</Autocomplete.Item>
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>,
    );

    const hidden = screen.getByRole<HTMLInputElement>('textbox', { hidden: true });
    expect(hidden).toHaveAttribute('name', 'search');

    fireEvent.change(hidden, { target: { value: 'beta' } });
    await flushMicrotasks();

    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange.mock.calls[0][0]).toBe('beta');
    expect(onValueChange.mock.calls[0][1].reason).toBe('none');
    expect(screen.getByRole('combobox')).toHaveTextContent('beta');
  });

  // https://github.com/mui/base-ui/issues/6495
  it('ignores hidden-input autofill when the visible input owns the form value', async () => {
    const onValueChange = vi.fn();
    await render(
      <Field.Root name="addressLine1">
        <Autocomplete.Root items={['1 Main St']} onValueChange={onValueChange}>
          <Autocomplete.Input data-testid="input" autoComplete="address-line1" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>
      </Field.Root>,
    );

    const input = screen.getByTestId<HTMLInputElement>('input');
    expect(input).toHaveAttribute('name', 'addressLine1');

    fireEvent.input(input, { target: { value: '1 Test St' } });
    expect(input).toHaveValue('1 Test St');

    // Browsers can classify the nameless hidden input as a neighboring field.
    const hidden = screen.getByRole<HTMLInputElement>('textbox', { hidden: true });
    expect(hidden).not.toHaveAttribute('name');
    fireEvent.change(hidden, { target: { value: 'Apt 4B' } });
    await flushMicrotasks();

    expect(input).toHaveValue('1 Test St');
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(
      '1 Test St',
      expect.objectContaining({ reason: 'input-change' }),
    );
  });

  it.each([{ name: 'readOnly' }, { name: 'disabled' }] as const)(
    'ignores hidden-input autofill when $name',
    async ({ name }) => {
      const onValueChange = vi.fn();
      await render(
        <Autocomplete.Root
          name="search"
          readOnly={name === 'readOnly'}
          disabled={name === 'disabled'}
          onValueChange={onValueChange}
        >
          <Autocomplete.Trigger>
            <Autocomplete.Value />
          </Autocomplete.Trigger>
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.Input />
                <Autocomplete.List>
                  <Autocomplete.Item value="alpha">alpha</Autocomplete.Item>
                  <Autocomplete.Item value="beta">beta</Autocomplete.Item>
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const hidden = screen.getByRole<HTMLInputElement>('textbox', { hidden: true });
      fireEvent.change(hidden, { target: { value: 'beta' } });
      await flushMicrotasks();

      expect(onValueChange).not.toHaveBeenCalled();
      expect(screen.getByRole('combobox').textContent).toBe('');
    },
  );

  it('opens the list with the arrow keys but does not commit on item press when readOnly', async () => {
    const onValueChange = vi.fn();
    const { user } = await render(
      <Autocomplete.Root defaultValue="" readOnly onValueChange={onValueChange}>
        <Autocomplete.Input data-testid="input" />
        <Autocomplete.Portal>
          <Autocomplete.Positioner>
            <Autocomplete.Popup>
              <Autocomplete.List>
                <Autocomplete.Item value="alpha">alpha</Autocomplete.Item>
                <Autocomplete.Item value="beta">beta</Autocomplete.Item>
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>,
    );

    const input = screen.getByTestId<HTMLInputElement>('input');
    await user.click(input);
    await user.keyboard('{ArrowDown}');

    expect(await screen.findByRole('listbox')).toHaveAttribute('aria-readonly', 'true');

    await user.click(await screen.findByRole('option', { name: 'beta' }));

    expect(onValueChange).not.toHaveBeenCalled();
    expect(input.value).toBe('');
  });

  it('does not fill the input with the highlighted item when readOnly', async () => {
    const { user } = await render(
      <Autocomplete.Root defaultValue="" readOnly mode="both">
        <Autocomplete.Input data-testid="input" />
        <Autocomplete.Portal>
          <Autocomplete.Positioner>
            <Autocomplete.Popup>
              <Autocomplete.List>
                <Autocomplete.Item value="alpha">alpha</Autocomplete.Item>
                <Autocomplete.Item value="beta">beta</Autocomplete.Item>
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>,
    );

    const input = screen.getByTestId<HTMLInputElement>('input');
    // Focused without a pointer event so the highlight is reported as keyboard-driven.
    await act(async () => {
      input.focus();
    });

    await user.keyboard('{ArrowDown}');
    await user.keyboard('{ArrowDown}');

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'alpha' })).toHaveAttribute('data-highlighted');
    });
    expect(input).toHaveValue('');
  });

  it('drops a pending inline completion when readOnly is turned on', async () => {
    const { user, setProps } = await render(
      <Autocomplete.Root defaultValue="" mode="both">
        <Autocomplete.Input data-testid="input" />
        <Autocomplete.Portal>
          <Autocomplete.Positioner>
            <Autocomplete.Popup>
              <Autocomplete.List>
                <Autocomplete.Item value="alpha">alpha</Autocomplete.Item>
                <Autocomplete.Item value="beta">beta</Autocomplete.Item>
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>,
    );

    const input = screen.getByTestId<HTMLInputElement>('input');
    await user.click(input);
    await user.keyboard('a');
    await user.keyboard('{ArrowDown}');
    expect(input).toHaveValue('alpha');

    await setProps({ readOnly: true });
    expect(input).toHaveValue('a');

    // The suppressed completion must not come back when editing is restored.
    await setProps({ readOnly: false });
    expect(input).toHaveValue('a');
  });

  it('exposes aria-autocomplete="none" when readOnly', async () => {
    await render(
      <Autocomplete.Root defaultValue="" readOnly mode="both">
        <Autocomplete.Input data-testid="input" />
      </Autocomplete.Root>,
    );

    expect(screen.getByTestId('input')).toHaveAttribute('aria-autocomplete', 'none');
  });

  it('should pass autoComplete to the visible input', async () => {
    await render(
      <Autocomplete.Root name="search">
        <Autocomplete.Input autoComplete="on" />
        <Autocomplete.Portal>
          <Autocomplete.Positioner>
            <Autocomplete.Popup>
              <Autocomplete.List>
                <Autocomplete.Item value="alpha">alpha</Autocomplete.Item>
                <Autocomplete.Item value="beta">beta</Autocomplete.Item>
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>,
    );

    const input = screen.getByRole('combobox');
    const hiddenInput = screen.getByRole('textbox', { hidden: true });

    expect(input).toHaveAttribute('name', 'search');
    expect(input).toHaveAttribute('autocomplete', 'on');
    expect(hiddenInput).not.toHaveAttribute('name');
    expect(hiddenInput).toHaveAttribute('id');
    expect(hiddenInput).not.toHaveAttribute('autocomplete');
  });

  it('does not expose data-placeholder on Trigger or InputGroup', async () => {
    const { user } = await render(
      <Autocomplete.Root items={['alpha', 'beta']} openOnInputClick>
        <Autocomplete.InputGroup data-testid="group">
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Trigger data-testid="trigger" />
        </Autocomplete.InputGroup>
        <Autocomplete.Portal>
          <Autocomplete.Positioner>
            <Autocomplete.Popup>
              <Autocomplete.List>
                {(item: string) => (
                  <Autocomplete.Item key={item} value={item}>
                    {item}
                  </Autocomplete.Item>
                )}
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>,
    );

    const group = screen.getByTestId('group');
    const input = screen.getByTestId('input');
    const trigger = screen.getByTestId('trigger');

    expect(group).not.toHaveAttribute('data-placeholder');
    expect(trigger).not.toHaveAttribute('data-placeholder');

    await user.type(input, 'al');

    expect(group).not.toHaveAttribute('data-placeholder');
    expect(trigger).not.toHaveAttribute('data-placeholder');
  });

  describe('highlight when items change', () => {
    function TestAutocomplete(
      props: Omit<Autocomplete.Root.Props<string>, 'items'> & { items: string[] },
    ) {
      return (
        <Autocomplete.Root {...props}>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {props.itemToStringValue?.(item) ?? item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>
      );
    }

    it.each([
      { mode: 'inline', keepHighlight: false },
      { mode: 'both', keepHighlight: false },
      { mode: 'inline', keepHighlight: true },
      { mode: 'both', keepHighlight: true },
    ] as const)(
      'preserves the typed input when a hovered item moves in $mode mode (keepHighlight=$keepHighlight)',
      async ({ mode, keepHighlight }) => {
        const onItemHighlighted = vi.fn();
        const { user, setProps } = await render(
          <TestAutocomplete
            open
            items={['Apple', 'Apricot', 'Avocado']}
            mode={mode}
            keepHighlight={keepHighlight}
            onItemHighlighted={onItemHighlighted}
          />,
        );
        const input = screen.getByRole('combobox');
        await user.type(input, 'a');
        const avocado = screen.getByRole('option', { name: 'Avocado' });
        await hoverItem(user, avocado);
        expect(avocado).toHaveAttribute('data-highlighted');
        expect(input).toHaveValue('a');
        onItemHighlighted.mockClear();

        await setProps({ items: keepHighlight ? ['Avocado'] : ['Avocado', 'Apple', 'Apricot'] });
        if (keepHighlight) {
          // Shrinking the list leaves the stationary pointer outside it.
          await user.unhover(avocado);
        }

        expect(avocado).toHaveAttribute('data-highlighted');
        expect(input).toHaveValue('a');
        expect(onItemHighlighted.mock.calls).toEqual([
          ['Avocado', expect.objectContaining({ index: 0, reason: REASONS.none })],
        ]);

        await user.keyboard('{Enter}');
        expect(input).toHaveValue('Avocado');
      },
    );

    it.each([{ mode: 'inline' as const }, { mode: 'both' as const }])(
      'updates the $mode keyboard completion when a moved item changes its label',
      async ({ mode }) => {
        const { user, setProps } = await render(
          <TestAutocomplete open mode={mode} items={['Apple', 'Apricot']} />,
        );
        const input = screen.getByRole('combobox');
        await user.type(input, 'a');
        await user.keyboard('{ArrowDown}{ArrowDown}');
        expect(screen.getByRole('option', { name: 'Apricot' })).toHaveAttribute('data-highlighted');
        expect(input).toHaveValue('Apricot');

        await setProps({
          items: ['Apricot', 'Apple'],
          itemToStringValue: (item: string) => (item === 'Apricot' ? 'Ripe apricot' : item),
        });

        expect(screen.getByRole('option', { name: 'Ripe apricot' })).toHaveAttribute(
          'data-highlighted',
        );
        expect(input).toHaveValue('Ripe apricot');
      },
    );

    it.each([
      { name: 'autoHighlight after typing', autoHighlight: true, defaultValue: 'a' },
      {
        name: 'autoHighlight="always" on open',
        autoHighlight: 'always' as const,
        defaultValue: 'ap',
      },
    ])('accepts the first async result with $name', async ({ autoHighlight, defaultValue }) => {
      const { setProps, user } = await render(
        <TestAutocomplete
          open
          defaultValue={defaultValue}
          autoHighlight={autoHighlight}
          items={['Apple', 'Avocado', 'Apricot']}
          filter={null}
        />,
      );
      const input = screen.getByRole('combobox');
      await user.click(input);
      if (defaultValue === 'a') {
        await user.keyboard('p');
      }
      expect(input).toHaveValue('ap');
      expect(screen.getByRole('option', { name: 'Apple' })).toHaveAttribute('data-highlighted');

      await setProps({ items: ['Apricot', 'Apple'] });

      expect(screen.getByRole('option', { name: 'Apricot' })).toHaveAttribute('data-highlighted');
      await user.keyboard('{Enter}');
      expect(input).toHaveValue('Apricot');
    });

    it('resets a keyboard highlight when typing restarts autoHighlight under the same trimmed query', async () => {
      const { user, setProps } = await render(
        <TestAutocomplete open autoHighlight items={['Apple', 'Apricot']} filter={null} />,
      );
      const input = screen.getByRole('combobox');
      await user.type(input, 'ap');
      await user.keyboard('{ArrowDown}{ArrowUp}');
      const apple = screen.getByRole('option', { name: 'Apple' });
      expect(apple).toHaveAttribute('data-highlighted');

      // The input edit resets to the first match before fresh results arrive.
      await user.keyboard(' ');
      expect(input).toHaveValue('ap ');
      expect(apple).toHaveAttribute('data-highlighted');
      await setProps({ items: ['Apricot', 'Apple'] });

      expect(screen.getByRole('option', { name: 'Apricot' })).toHaveAttribute('data-highlighted');
    });

    it.each([
      { name: 'keeps the item under the same query', query: 'ap', expected: 'Apple' },
      { name: 'keeps the index under a new query', query: 'a', expected: 'Apricot' },
    ])('$name when refreshed results reorder the matches', async ({ query, expected }) => {
      const { setProps, user } = await render(
        <TestAutocomplete
          open
          mode="inline"
          autoHighlight
          value="ap"
          items={['Apple', 'Apricot']}
        />,
      );
      const input = screen.getByRole('combobox');
      await user.click(input);
      await user.keyboard('{ArrowDown}');
      expect(screen.getByRole('option', { name: 'Apple' })).toHaveAttribute('data-highlighted');

      await setProps({ value: query, items: ['Apricot', 'Apple'] });

      expect(screen.getByRole('option', { name: expected })).toHaveAttribute('data-highlighted');
    });
  });

  describe('prop: onItemHighlighted', () => {
    it('passes native mouse and pointer events for pointer highlights', async () => {
      const onItemHighlighted = vi.fn();
      await render(
        <Autocomplete.Root open onItemHighlighted={onItemHighlighted}>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  <Autocomplete.Item value="apple">Apple</Autocomplete.Item>
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const option = screen.getByRole('option', { name: 'Apple' });
      const hoverEvent = new MouseEvent('mousemove', { bubbles: true, movementX: 1 });
      fireEvent(option, hoverEvent);
      await waitFor(() => {
        expect(onItemHighlighted).toHaveBeenLastCalledWith(
          'apple',
          expect.objectContaining({ reason: 'pointer', event: hoverEvent }),
        );
      });
      expect(onItemHighlighted.mock.lastCall?.[1].event).toBe(hoverEvent);

      const leaveEvent = new PointerEvent('pointerout', {
        bubbles: true,
        pointerType: 'mouse',
      });
      fireEvent(option, leaveEvent);
      await waitFor(() => {
        expect(onItemHighlighted).toHaveBeenLastCalledWith(
          undefined,
          expect.objectContaining({ reason: 'pointer', event: leaveEvent }),
        );
      });
      expect(onItemHighlighted.mock.lastCall?.[1].event).toBe(leaveEvent);
    });
  });

  describe('prop: autoHighlight', () => {
    it('calls onItemHighlighted when the popup auto highlights on open', async () => {
      const onItemHighlighted = vi.fn();

      const { user } = await render(
        <Autocomplete.Root
          items={['alpha', 'alpine', 'beta']}
          autoHighlight
          onItemHighlighted={onItemHighlighted}
        >
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByTestId<HTMLInputElement>('input');
      await user.type(input, 'a');

      const firstOption = await screen.findByRole('option', { name: 'alpha' });
      expect(onItemHighlighted.mock.calls.length).toBeGreaterThan(0);

      const [value, eventDetails] = onItemHighlighted.mock.lastCall ?? [];
      expect(value).toBe('alpha');
      expect(eventDetails.reason).toBe('none');

      await waitFor(() => {
        expect(firstOption).toHaveAttribute('data-highlighted');
      });
    });

    it('highlights the first item when typing and keeps it during filtering', async () => {
      const { user } = await render(
        <Autocomplete.Root autoHighlight>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  <Autocomplete.Item value="new york">new york</Autocomplete.Item>
                  <Autocomplete.Item value="new york city">new york city</Autocomplete.Item>
                  <Autocomplete.Item value="newcastle">newcastle</Autocomplete.Item>
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole('combobox');
      await user.click(input);
      await user.type(input, 'new');

      const newYorkOption = screen.getByRole('option', { name: 'new york' });
      expect(newYorkOption).toHaveAttribute('data-highlighted');
      expect(input.getAttribute('aria-activedescendant')).toBe(newYorkOption.id);

      // Trailing space should not clear highlight if matches remain
      await user.type(input, ' ');

      expect(newYorkOption).toHaveAttribute('data-highlighted');
      expect(input.getAttribute('aria-activedescendant')).toBe(newYorkOption.id);
    });

    it('does not highlight on open via click or when pressing arrow keys initially', async () => {
      const { user } = await render(
        <Autocomplete.Root items={['apple', 'banana']} autoHighlight openOnInputClick>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      fireEvent.click(input);

      await waitFor(() => {
        expect(input).not.toHaveAttribute('aria-activedescendant');
      });

      await user.keyboard('{ArrowDown}');
      await waitFor(() => {
        expect(input).not.toHaveAttribute('aria-activedescendant');
      });

      await user.keyboard('{ArrowDown}');
      await waitFor(() => {
        expect(input).not.toHaveAttribute('aria-activedescendant');
      });

      await user.keyboard('{Escape}');
      await user.click(input);

      expect(input).not.toHaveAttribute('aria-activedescendant');

      await user.keyboard('{ArrowUp}');
      await waitFor(() => {
        expect(input).toHaveAttribute('aria-activedescendant');
      });
    });

    it('highlights the first item when opening via ArrowDown', async () => {
      const { user } = await render(
        <Autocomplete.Root items={['alpha', 'beta', 'gamma']} autoHighlight>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');

      await user.click(input);
      await user.keyboard('{ArrowDown}');

      const firstOption = await screen.findByRole('option', { name: 'alpha' });
      expect(firstOption).toHaveAttribute('data-highlighted');
      expect(input.getAttribute('aria-activedescendant')).toBe(firstOption.id);
    });

    it('links aria-activedescendant to the highlighted item after filtering', async () => {
      const { user } = await render(
        <Autocomplete.Root items={['feature', 'fix']} autoHighlight>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole('combobox');
      await user.click(input);

      // Type 'f' — both items remain, first should be highlighted
      await user.type(input, 'f');
      const firstOption = screen.getByRole('option', { name: 'feature' });
      expect(firstOption).toHaveAttribute('data-highlighted');
      expect(input.getAttribute('aria-activedescendant')).toBe(firstOption.id);

      // Type 'i' — filters to "fix" and highlight should follow, with ids stable
      await user.type(input, 'i');
      const fixOption = screen.getByRole('option', { name: 'fix' });
      expect(fixOption).toHaveAttribute('data-highlighted');
      expect(input.getAttribute('aria-activedescendant')).toBe(fixOption.id);
    });

    it('does not highlight first/last item when pressing ArrowDown/ArrowUp initially', async () => {
      const { user } = await render(
        <Autocomplete.Root items={['alpha', 'beta', 'gamma']}>
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByTestId<HTMLInputElement>('input');

      await user.click(input);
      expect(input).not.toHaveAttribute('aria-activedescendant');

      await user.keyboard('{ArrowDown}');
      await waitFor(() => {
        expect(input).not.toHaveAttribute('aria-activedescendant');
      });

      await user.keyboard('{ArrowDown}');
      await waitFor(() => {
        expect(input).toHaveAttribute('aria-activedescendant');
      });
    });

    it('retains highlight when clearing the query with autoHighlight enabled', async () => {
      const { user } = await render(
        <Autocomplete.Root items={['apple', 'banana', 'cherry']} autoHighlight openOnInputClick>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');

      await user.click(input);
      await user.type(input, 'ban');

      await waitFor(() => expect(screen.getByRole('listbox')).not.toBe(null));
      expect(input).toHaveAttribute('aria-activedescendant');

      const highlightedBefore = input.getAttribute('aria-activedescendant');
      expect(highlightedBefore).not.toBe(null);

      await user.clear(input);

      await waitFor(() => expect(screen.getByRole('listbox')).not.toBe(null));
      expect(input.getAttribute('aria-activedescendant')).toBe(highlightedBefore);
    });

    it('highlights the first item immediately when behavior is "always"', async () => {
      await render(
        <Autocomplete.Root items={['alpha', 'beta', 'gamma']} autoHighlight="always" defaultOpen>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      const firstOption = screen.getByRole('option', { name: 'alpha' });

      expect(input).toHaveAttribute('aria-activedescendant', firstOption.id);
      expect(firstOption).toHaveAttribute('data-highlighted');
    });

    it('keeps the latest pointer highlight on outside blur when behavior is "always"', async () => {
      const { user } = await render(
        <React.Fragment>
          <Autocomplete.Root
            items={['apple', 'banana', 'cherry']}
            autoHighlight="always"
            keepHighlight
            open
            inline
          >
            <Autocomplete.Input data-testid="input" />
            <Autocomplete.List>
              {(item: string) => (
                <Autocomplete.Item key={item} value={item}>
                  {item}
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Root>
          <button data-testid="outside">outside</button>
        </React.Fragment>,
      );

      const input = screen.getByTestId<HTMLInputElement>('input');
      const banana = screen.getByRole('option', { name: 'banana' });

      await act(async () => {
        input.focus();
      });

      await hoverItem(user, banana);

      await waitFor(() => {
        expect(banana).toHaveAttribute('data-highlighted');
      });
      expect(input).toHaveAttribute('aria-activedescendant', banana.id);

      const outside = screen.getByTestId('outside');
      fireEvent.pointerDown(outside);
      fireEvent.blur(input, { relatedTarget: outside });
      fireEvent.focus(outside);
      await flushMicrotasks();

      expect(banana).toHaveAttribute('data-highlighted');
      expect(input).toHaveAttribute('aria-activedescendant', banana.id);

      expect(screen.getByRole('option', { name: 'apple' })).not.toHaveAttribute('data-highlighted');
    });

    describe('asynchronous items', () => {
      function AsyncAutocomplete({
        items = [],
        keepMounted = false,
        ...props
      }: Omit<Autocomplete.Root.Props<string>, 'items'> & {
        items?: string[];
        keepMounted?: boolean;
      }) {
        return (
          <Autocomplete.Root items={items} autoHighlight filter={null} {...props}>
            <Autocomplete.Input />
            <Autocomplete.Trigger data-testid="trigger" />
            <Autocomplete.Clear data-testid="clear" />
            <Autocomplete.Portal keepMounted={keepMounted}>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  <Autocomplete.List>
                    {(item: string) => (
                      <Autocomplete.Item key={item} value={item}>
                        {item}
                      </Autocomplete.Item>
                    )}
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>
        );
      }

      it('highlights a candidate arriving after typing', async () => {
        const { user, setProps } = await render(<AsyncAutocomplete />);
        const input = screen.getByRole('combobox');
        await user.type(input, '32');
        await setProps({ items: ['32', '320'] });

        const option = screen.getByRole('option', { name: '32' });
        expect(option).toHaveAttribute('data-highlighted');
        expect(input).toHaveAttribute('aria-activedescendant', option.id);

        await user.keyboard('{Enter}');
        expect(input).toHaveValue('32');
      });

      it('highlights asynchronous results while an inline input stays focused', async () => {
        function Test({ items = [] }: { items?: string[] }) {
          return (
            <Autocomplete.Root inline defaultOpen autoHighlight items={items}>
              <Autocomplete.Input />
              <Autocomplete.List>
                {(item: string) => (
                  <Autocomplete.Item key={item} value={item}>
                    {item}
                  </Autocomplete.Item>
                )}
              </Autocomplete.List>
            </Autocomplete.Root>
          );
        }

        const { user, setProps } = await render(<Test />);
        const input = screen.getByRole('combobox');
        await user.type(input, '32');
        await setProps({ items: ['32'] });

        const option = screen.getByRole('option');
        expect(option).toHaveAttribute('data-highlighted');
        expect(input).toHaveAttribute('aria-activedescendant', option.id);
      });

      it.each([true, 'always'] as const)(
        'handles asynchronous results after an inline input blurs with autoHighlight=%s',
        async (autoHighlight) => {
          function Test({ items = [] }: { items?: string[] }) {
            return (
              <React.Fragment>
                <Autocomplete.Root inline defaultOpen autoHighlight={autoHighlight} items={items}>
                  <Autocomplete.Input />
                  <Autocomplete.List>
                    {(item: string) => (
                      <Autocomplete.Item key={item} value={item}>
                        {item}
                      </Autocomplete.Item>
                    )}
                  </Autocomplete.List>
                </Autocomplete.Root>
                <button type="button">Blur target</button>
              </React.Fragment>
            );
          }

          const { user, setProps } = await render(<Test />);
          const input = screen.getByRole('combobox');
          await user.type(input, '32');
          await user.click(screen.getByRole('button', { name: 'Blur target' }));
          await setProps({ items: ['32'] });

          const option = screen.getByRole('option');
          expect(option.hasAttribute('data-highlighted')).toBe(autoHighlight === 'always');
          expect(input.getAttribute('aria-activedescendant')).toBe(
            autoHighlight === 'always' ? option.id : null,
          );
        },
      );

      it('discards the request when the clear button clears the query', async () => {
        const { user, setProps } = await render(<AsyncAutocomplete />);
        const input = screen.getByRole('combobox');
        await user.type(input, '32');
        await user.click(screen.getByTestId('clear'));
        await setProps({ items: ['32'] });

        expect(input).toHaveValue('');
        expect(screen.getByRole('option')).not.toHaveAttribute('data-highlighted');
        expect(input).not.toHaveAttribute('aria-activedescendant');
      });

      it.each([false, true])(
        'discards the request when closing with keepMounted=%s',
        async (keepMounted) => {
          const { user, setProps } = await render(<AsyncAutocomplete keepMounted={keepMounted} />);
          const input = screen.getByRole('combobox');
          await user.type(input, '32');
          await user.keyboard('{Escape}');
          await waitFor(() => expect(input).toHaveAttribute('aria-expanded', 'false'));
          await user.click(screen.getByTestId('trigger'));
          await waitFor(() => expect(input).toHaveAttribute('aria-expanded', 'true'));
          await setProps({ items: ['32'] });

          expect(input).toHaveValue('32');
          expect(screen.getByRole('option')).not.toHaveAttribute('data-highlighted');
          expect(input).not.toHaveAttribute('aria-activedescendant');
        },
      );

      it('discards the request when a controlled popup closes', async () => {
        const { user, setProps } = await render(<AsyncAutocomplete open />);
        const input = screen.getByRole('combobox');
        await user.type(input, '32');
        await setProps({ open: false });
        await setProps({ open: true });
        await setProps({ open: true, items: ['32'] });

        expect(input).toHaveValue('32');
        expect(screen.getByRole('option')).not.toHaveAttribute('data-highlighted');
        expect(input).not.toHaveAttribute('aria-activedescendant');
      });
    });
  });

  describe('prop: keepHighlight', () => {
    it('keeps the current highlight when the pointer leaves the list', async () => {
      const { user } = await render(
        <Autocomplete.Root items={['apple', 'banana']} autoHighlight keepHighlight>
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      await user.click(input);
      await user.type(input, 'ap');

      const apple = await screen.findByRole('option', { name: 'apple' });
      await waitFor(() => expect(apple).toHaveAttribute('data-highlighted'));

      // Hovering puts the list into pointer modality, so leaving it runs the reset path.
      await user.hover(apple);

      const outside = document.createElement('div');
      document.body.appendChild(outside);
      fireEvent.pointerLeave(apple, { pointerType: 'mouse', relatedTarget: outside });

      await waitFor(() => expect(apple).toHaveAttribute('data-highlighted'));
      outside.remove();
    });

    it('clears the highlight when the pointer leaves the list without keepHighlight', async () => {
      const { user } = await render(
        <Autocomplete.Root items={['apple', 'banana']} autoHighlight>
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      await user.click(input);
      await user.type(input, 'ap');

      const apple = await screen.findByRole('option', { name: 'apple' });
      await waitFor(() => expect(apple).toHaveAttribute('data-highlighted'));

      await hoverItem(user, apple);

      const outside = document.createElement('div');
      document.body.appendChild(outside);
      fireEvent.pointerLeave(apple, { pointerType: 'mouse', relatedTarget: outside });

      await waitFor(() => expect(apple).not.toHaveAttribute('data-highlighted'));
      outside.remove();
    });

    it('continues keyboard navigation from the kept highlight after pointer leave', async () => {
      const { user } = await render(
        <Autocomplete.Root items={['apple', 'banana', 'carrot']} autoHighlight keepHighlight>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      await user.click(input);
      await user.type(input, 'a');

      const apple = await screen.findByRole('option', { name: 'apple' });
      await waitFor(() => expect(apple).toHaveAttribute('data-highlighted'));

      // Hovering puts the list into pointer modality, so leaving it runs the reset path.
      await user.hover(apple);

      const outside = document.createElement('div');
      document.body.appendChild(outside);
      fireEvent.pointerLeave(apple, { pointerType: 'mouse', relatedTarget: outside });

      await user.keyboard('{ArrowDown}');

      const banana = screen.getByRole('option', { name: 'banana' });
      await waitFor(() => expect(banana).toHaveAttribute('data-highlighted'));
      outside.remove();
    });
  });

  describe('prop: mode', () => {
    it.each(['list', 'both'] as const)(
      'mode="%s": uses the locale when applying the default filter',
      async (mode) => {
        const items = ['Isparta', 'İzmir'];

        const { user } = await render(
          <Autocomplete.Root mode={mode} items={items} locale="tr">
            <Autocomplete.Input />
            <Autocomplete.Portal>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  <Autocomplete.List>
                    {(item) => (
                      <Autocomplete.Item key={item} value={item}>
                        {item}
                      </Autocomplete.Item>
                    )}
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>,
        );

        const input = screen.getByRole<HTMLInputElement>('combobox');
        await user.type(input, 'i');

        expect(screen.queryByRole('option', { name: 'Isparta' })).toBe(null);
        expect(screen.getByRole('option', { name: 'İzmir' })).not.toBe(null);
      },
    );

    it('mode="list" (default): no inline overlay, consumer handles filtering', async () => {
      const items = ['apple', 'banana', 'cherry'];

      const { user } = await render(
        <Autocomplete.Root mode="list" items={items}>
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');

      await user.click(input);
      await user.type(input, 'a');

      expect(screen.getAllByRole('option')).toHaveLength(2); // apple, banana

      await user.keyboard('{ArrowDown}');

      expect(input.value).toBe('a');
      expect(screen.getAllByRole('option')).toHaveLength(2);
    });

    it('mode="both": inline overlay + autocomplete handles filtering', async () => {
      const items = ['apple', 'banana', 'cherry'];

      const { user } = await render(
        <Autocomplete.Root mode="both" items={items}>
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByTestId<HTMLInputElement>('input');

      await user.click(input);
      await user.type(input, 'a');

      expect(screen.getAllByRole('option')).toHaveLength(2); // apple, banana

      await user.keyboard('{ArrowDown}');

      expect(input.value).toBe('apple');
      expect(screen.getAllByRole('option')).toHaveLength(2);
    });

    it('mode="both": hovering items should not change the inline overlay (preserve temporary value)', async () => {
      const items = ['alpha', 'alpine', 'beta'];

      const { user } = await render(
        <Autocomplete.Root mode="both" items={items}>
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      await user.click(input);
      await user.type(input, 'al');

      await user.keyboard('{ArrowDown}');
      expect(input.value).toBe('alpha');

      await user.hover(screen.getByRole('option', { name: 'alpine' }));
      expect(input.value).toBe('alpha');
    });

    it('mode="both": external controlled updates replace the temporary inline value', async () => {
      const items = ['apple', 'banana'];

      function Test() {
        const [value, setValue] = React.useState('');
        return (
          <div>
            <button type="button" onClick={() => setValue('ba')}>
              update value
            </button>
            <Autocomplete.Root mode="both" items={items} value={value} onValueChange={setValue}>
              <Autocomplete.Input />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      {(item) => (
                        <Autocomplete.Item key={item} value={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </div>
        );
      }

      const { user } = await render(<Test />);
      const input = screen.getByRole<HTMLInputElement>('combobox');

      await user.type(input, 'a');
      await user.keyboard('{ArrowDown}');
      expect(input.value).toBe('apple');

      fireEvent.click(screen.getByText('update value'));
      expect(input.value).toBe('ba');
    });

    it('mode="both": a completion queued after a pointer highlight does not replace an external controlled update', async () => {
      const items = ['apple', 'banana'];

      function Test() {
        const [value, setValue] = React.useState('');
        return (
          <div>
            <button type="button" onClick={() => setValue('ba')}>
              update value
            </button>
            <Autocomplete.Root mode="both" items={items} value={value} onValueChange={setValue}>
              <Autocomplete.Input />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      {(item) => (
                        <Autocomplete.Item key={item} value={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </div>
        );
      }

      const { user } = await render(<Test />);
      const input = screen.getByRole<HTMLInputElement>('combobox');

      await user.type(input, 'a');
      await hoverItem(user, screen.getByRole('option', { name: 'apple' }));
      expect(screen.getByRole('option', { name: 'apple' })).toHaveAttribute('data-highlighted');
      expect(input.value).toBe('a');

      fireEvent.click(screen.getByText('update value'));
      expect(input.value).toBe('ba');
    });

    it('mode="inline": static items with inline overlay', async () => {
      const { user } = await render(
        <Autocomplete.Root mode="inline" openOnInputClick>
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  <Autocomplete.Item value="apple">apple</Autocomplete.Item>
                  <Autocomplete.Item value="banana">banana</Autocomplete.Item>
                  <Autocomplete.Item value="cherry">cherry</Autocomplete.Item>
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');

      await user.click(input);

      await waitFor(() => {
        expect(screen.getAllByRole('option')).toHaveLength(3);
      });

      await user.keyboard('{ArrowDown}');

      await waitFor(() => {
        expect(input.value).toBe('apple');
      });

      await user.type(input, 'b');

      expect(input.value).toBe('appleb');
      expect(screen.getAllByRole('option')).toHaveLength(3);
    });

    it('mode="none": static items without inline overlay', async () => {
      const { user } = await render(
        <Autocomplete.Root mode="none" openOnInputClick>
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  <Autocomplete.Item value="apple">apple</Autocomplete.Item>
                  <Autocomplete.Item value="banana">banana</Autocomplete.Item>
                  <Autocomplete.Item value="cherry">cherry</Autocomplete.Item>
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');

      await user.click(input);
      await user.keyboard('{ArrowDown}');

      expect(input.value).toBe('');
      expect(screen.getAllByRole('option')).toHaveLength(3);

      await user.type(input, 'x');
      await user.keyboard('{ArrowDown}');

      expect(input.value).toBe('x');
      expect(screen.getAllByRole('option')).toHaveLength(3);
    });
  });

  describe('scroll reset on input value change', () => {
    const manyItems = Array.from({ length: 50 }, (_, index) => `item-${index}`);

    it.skipIf(isJSDOM)('resets the list scroll position to the top when typing', async () => {
      const filteringItems = Array.from({ length: 50 }, (_, index) =>
        index < 25 ? `alpha-${index}` : `beta-${index - 25}`,
      );

      const { user } = await render(
        <Autocomplete.Root items={filteringItems} openOnInputClick>
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List style={{ maxHeight: 100, overflowY: 'auto' }}>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByTestId('input');
      await user.click(input);

      const list = screen.getByRole('listbox');
      list.scrollTop = 40;
      expect(list.scrollTop).toBeGreaterThan(0);

      // Remove the current first item while keeping enough matches for the list to scroll.
      await user.type(input, 'b');

      await waitFor(() => {
        expect(list.scrollTop).toBe(0);
      });
    });

    it.skipIf(isJSDOM)(
      'mode="both": inline navigation does not reset the scroll to the top',
      async () => {
        const { user } = await render(
          <Autocomplete.Root mode="both" items={manyItems}>
            <Autocomplete.Input data-testid="input" />
            <Autocomplete.Portal>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  <Autocomplete.List style={{ maxHeight: 100, overflowY: 'auto' }}>
                    {(item: string) => (
                      <Autocomplete.Item key={item} value={item}>
                        {item}
                      </Autocomplete.Item>
                    )}
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>,
        );

        const input = screen.getByTestId<HTMLInputElement>('input');
        await user.click(input);
        // Keep every item in the filtered list so navigation can scroll far down.
        await user.type(input, 'item');

        // Navigate to an item that sits below the visible viewport. Inline autocompletion
        // rewrites the input value on each step, but that must not reset the scroll to the top.
        for (let i = 0; i < 20; i += 1) {
          // eslint-disable-next-line no-await-in-loop
          await user.keyboard('{ArrowDown}');
        }

        const list = screen.getByRole('listbox');
        await waitFor(() => {
          expect(list.scrollTop).toBeGreaterThan(0);
        });
      },
    );
  });

  describe('prop: filter', () => {
    it('mode="both": keeps filtering against the typed query during inline completion', async () => {
      const items = ['apple', 'banana'];
      const filter = vi.fn((item: string, query: string) => item.includes(query));
      const { setProps, user } = await render(
        <Autocomplete.Root mode="both" items={items} filter={filter}>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      await user.type(input, 'a');
      await user.keyboard('{ArrowDown}');

      expect(input).toHaveValue('apple');

      filter.mockClear();
      await setProps({ items: [...items, 'apricot'] });

      expect(filter).toHaveBeenCalled();
      expect(filter.mock.calls.every(([, query]) => query === 'a')).toBe(true);
    });

    it('mode="inline": does not call a custom filter', async () => {
      const filter = vi.fn(() => false);
      const { user } = await render(
        <Autocomplete.Root mode="inline" items={['apple', 'banana']} filter={filter}>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      await user.type(screen.getByRole('combobox'), 'a');

      expect(screen.getAllByRole('option')).toHaveLength(2);
      expect(filter).not.toHaveBeenCalled();
    });

    it.each(['list', 'both'] as const)(
      'mode="%s": uses a custom filter instead of the locale-aware default',
      async (mode) => {
        const items = ['Isparta', 'İzmir'];
        const filter = (item: string, query: string) => item[0] === query.toUpperCase();

        const { user } = await render(
          <Autocomplete.Root mode={mode} items={items} locale="tr" filter={filter}>
            <Autocomplete.Input />
            <Autocomplete.Portal>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  <Autocomplete.List>
                    {(item) => (
                      <Autocomplete.Item key={item} value={item}>
                        {item}
                      </Autocomplete.Item>
                    )}
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>,
        );

        const input = screen.getByRole<HTMLInputElement>('combobox');
        await user.type(input, 'i');

        expect(screen.getByRole('option', { name: 'Isparta' })).not.toBe(null);
        expect(screen.queryByRole('option', { name: 'İzmir' })).toBe(null);
      },
    );

    it.each(['list', 'both'] as const)(
      'mode="%s": does not apply default filtering when filter is null',
      async (mode) => {
        interface Movie {
          id: string;
          title: string;
          year: number;
        }

        const asyncResults: Movie[] = [
          { id: '1', title: 'Pulp Fiction', year: 1994 },
          { id: '2', title: 'The Godfather', year: 1972 },
          { id: '3', title: 'The Dark Knight', year: 2008 },
        ];

        const { user } = await render(
          <Autocomplete.Root
            mode={mode}
            items={asyncResults}
            filter={null}
            itemToStringValue={(movie: Movie) => movie.title}
          >
            <Autocomplete.Input data-testid="input" />
            <Autocomplete.Portal>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  <Autocomplete.List>
                    {(movie: Movie) => (
                      <Autocomplete.Item key={movie.id} value={movie}>
                        {movie.title}
                      </Autocomplete.Item>
                    )}
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>,
        );

        const input = screen.getByTestId<HTMLInputElement>('input');
        await user.type(input, '1994');

        await waitFor(() => {
          expect(screen.getAllByRole('option')).toHaveLength(3);
        });
        expect(screen.getByRole('option', { name: 'Pulp Fiction' })).not.toBe(null);
        expect(screen.getByRole('option', { name: 'The Godfather' })).not.toBe(null);
        expect(screen.getByRole('option', { name: 'The Dark Knight' })).not.toBe(null);
      },
    );
  });

  describe('prop: value', () => {
    it('treats a controlled null value as an empty query', async () => {
      await render(
        <Autocomplete.Root mode="both" value={null as never} items={['apple']} defaultOpen>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      expect(screen.getByRole('combobox')).toHaveValue('');
      expect(screen.getByRole('option', { name: 'apple' })).not.toBe(null);
    });

    it.each([
      { mode: 'none' as const },
      { mode: 'list' as const },
      { mode: 'inline' as const },
      { mode: 'both' as const },
    ])(
      'delivers a burst of controlled input without exceeding the update depth (mode="$mode")',
      async ({ mode }) => {
        const reactGlobals = globalThis as typeof globalThis & {
          IS_REACT_ACT_ENVIRONMENT?: boolean;
        };
        const handleValueChange = vi.fn();

        function Controlled() {
          const [value, setValue] = React.useState('');
          return (
            <Autocomplete.Root
              mode={mode}
              value={value}
              onValueChange={(nextValue) => {
                handleValueChange(nextValue);
                setValue(nextValue);
              }}
            >
              <Autocomplete.Input />
            </Autocomplete.Root>
          );
        }

        await render(<Controlled />);

        const input = screen.getByRole<HTMLInputElement>('combobox');
        const setNativeValue = Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        )!.set!;
        const errors: string[] = [];
        const handleError = (event: ErrorEvent) => {
          errors.push(String(event.error?.message ?? event.message));
          event.preventDefault();
        };
        const expectedValues = Array.from({ length: 120 }, (_, index) => 'x'.repeat(index + 1));

        window.addEventListener('error', handleError);
        // Outside act() so React schedules each update the way it does for real keystrokes.
        reactGlobals.IS_REACT_ACT_ENVIRONMENT = false;
        try {
          expectedValues.forEach((nextValue) => {
            setNativeValue.call(input, nextValue);
            input.dispatchEvent(new Event('input', { bubbles: true }));
          });

          await waitFor(() => {
            expect(input).toHaveValue(expectedValues[expectedValues.length - 1]);
          });
        } finally {
          reactGlobals.IS_REACT_ACT_ENVIRONMENT = true;
          window.removeEventListener('error', handleError);
        }

        expect(errors).toEqual([]);
        expect(handleValueChange.mock.calls.map(([nextValue]) => nextValue)).toEqual(
          expectedValues,
        );
      },
    );
  });

  describe('prop: submitOnItemClick', () => {
    it('prevents submit on Enter when an item is highlighted by default (false)', async () => {
      const handleSubmit = createFormDataSpy('search');

      const { user } = await render(
        <form onSubmit={handleSubmit}>
          <Field.Root name="search">
            <Autocomplete.Root items={['apple', 'banana']} autoHighlight>
              <Autocomplete.Input />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      {(item) => (
                        <Autocomplete.Item key={item} value={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
        </form>,
      );

      const input = screen.getByRole('combobox');
      await user.click(screen.getByRole('combobox'));
      await user.type(input, 'a'); // open and highlight first
      await user.keyboard('{Enter}');

      expect(handleSubmit).not.toHaveBeenCalled();
    });

    it('when true, clicking with pointer submits the owning form', async () => {
      const handleSubmit = createFormDataSpy('q');

      const { user } = await render(
        <form onSubmit={handleSubmit}>
          <Field.Root name="q">
            <Autocomplete.Root items={['alpha', 'alpine']} submitOnItemClick>
              <Autocomplete.Input />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      {(item) => (
                        <Autocomplete.Item key={item} value={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
        </form>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      await user.type(input, 'al');

      const alphaButton = screen.getByRole('option', { name: 'alpha' });
      await user.click(alphaButton);

      expect(handleSubmit).toHaveBeenCalledTimes(1);
      expect(handleSubmit.mock.results.at(-1)?.value).toBe('alpha');
    });

    it('submits the form of the input when only the input is inside the form', async () => {
      const handleSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
      });

      const { user } = await render(
        <Autocomplete.Root items={['alpha']} submitOnItemClick>
          {/* The hidden input renders after the children, outside this form. */}
          <form onSubmit={handleSubmit}>
            <Autocomplete.Input />
          </form>
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  <Autocomplete.Item value="alpha">alpha</Autocomplete.Item>
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      await user.type(screen.getByRole('combobox'), 'a');
      await user.click(screen.getByRole('option', { name: 'alpha' }));

      expect(handleSubmit).toHaveBeenCalledTimes(1);
    });

    it('submits its own form when an unscoped control in another form owns the validation ref', async () => {
      const handleSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
      });
      const handleOtherSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
      });

      const { user } = await render(
        <React.Fragment>
          <form onSubmit={handleSubmit}>
            <Autocomplete.Root items={['alpha']} submitOnItemClick>
              <Autocomplete.Input />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      <Autocomplete.Item value="alpha">alpha</Autocomplete.Item>
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </form>
          <form onSubmit={handleOtherSubmit}>
            <Input aria-label="Unrelated input" />
          </form>
        </React.Fragment>,
      );

      await user.type(screen.getByRole('combobox'), 'a');
      await user.click(screen.getByRole('option', { name: 'alpha' }));

      expect(handleSubmit).toHaveBeenCalledTimes(1);
      expect(handleOtherSubmit).not.toHaveBeenCalled();
    });

    it('when true, pressing Enter in the Input submits the owning form when an item is highlighted', async () => {
      const handleSubmit = createFormDataSpy('q');

      const { user } = await render(
        <form onSubmit={handleSubmit}>
          <Field.Root name="q">
            <Autocomplete.Root items={['alpha', 'alpine']} submitOnItemClick>
              <Autocomplete.Input />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      {(item) => (
                        <Autocomplete.Item key={item} value={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
        </form>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      await user.type(input, 'al');
      await user.keyboard('{ArrowDown}');

      const alphaButton = screen.getByRole('option', { name: 'alpha' });
      expect(alphaButton).toHaveAttribute('data-highlighted');

      await user.keyboard('{Enter}');

      expect(handleSubmit).toHaveBeenCalledTimes(1);
      expect(handleSubmit.mock.results.at(-1)?.value).toBe('alpha');
    });

    it.skipIf(isJSDOM)(
      'when true, clicking with pointer submits an associated external form when `form` is provided',
      async () => {
        const handleSubmit = createFormDataSpy('q');

        const { user } = await render(
          <React.Fragment>
            <form id="external-form" onSubmit={handleSubmit} />
            <Autocomplete.Root
              items={['alpha', 'alpine']}
              name="q"
              form="external-form"
              submitOnItemClick
            >
              <Autocomplete.Input />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      {(item) => (
                        <Autocomplete.Item key={item} value={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </React.Fragment>,
        );

        const input = screen.getByRole<HTMLInputElement>('combobox');
        await user.type(input, 'al');
        await user.click(screen.getByRole('option', { name: 'alpha' }));

        expect(handleSubmit).toHaveBeenCalledTimes(1);
        expect(handleSubmit.mock.results.at(-1)?.value).toBe('alpha');
      },
    );

    it('focusing the listbox should keep the input focused and maintain functionality', async () => {
      const handleSubmit = createFormDataSpy('q');

      const { user } = await render(
        <form onSubmit={handleSubmit}>
          <Field.Root name="q">
            <Autocomplete.Root items={['alpha', 'alpine']} submitOnItemClick>
              <Autocomplete.Input />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List data-testid="listbox">
                      {(item) => (
                        <Autocomplete.Item key={item} value={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
        </form>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      await user.type(input, 'al');
      await user.keyboard('{ArrowDown}');

      const listbox = screen.getByRole('listbox');
      const alphaOption = screen.getByRole('option', { name: 'alpha' });
      await waitFor(() => {
        expect(alphaOption).toHaveAttribute('data-highlighted');
      });

      await act(() => {
        listbox.focus();
      });
      expect(input).toHaveFocus();

      await user.keyboard('{Enter}');

      expect(handleSubmit).toHaveBeenCalledTimes(1);
      expect(handleSubmit.mock.results.at(-1)?.value).toBe('alpha');
    });
  });

  describe('Form', () => {
    const { render: renderFakeTimers, clock } = createRenderer({
      clockOptions: {
        shouldAdvanceTime: true,
      },
    });

    clock.withFakeTimers();

    it('submits the typed input value when wrapped in Field.Root', async () => {
      const handleSubmit = createFormDataSpy('search');

      const { user } = await render(
        <Form onSubmit={handleSubmit}>
          <Field.Root name="search">
            <Autocomplete.Root>
              <Autocomplete.Input data-testid="input" />
            </Autocomplete.Root>
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const input = screen.getByTestId('input');
      await user.type(input, 'hello world');
      await user.click(screen.getByText('Submit'));

      expect(handleSubmit).toHaveBeenCalledTimes(1);
      expect(handleSubmit.mock.results.at(-1)?.value).toBe('hello world');
    });

    it('submits the typed input value when name is provided on Autocomplete.Root', async () => {
      const handleSubmit = createFormDataSpy('query');

      const { user } = await render(
        <Form onSubmit={handleSubmit}>
          <Field.Root name="query">
            <Autocomplete.Root>
              <Autocomplete.Input data-testid="input" />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      <Autocomplete.Item value="base-ui">base-ui</Autocomplete.Item>
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
          <button type="submit" data-testid="submit-btn">
            Submit
          </button>
        </Form>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      await user.type(input, 'base ui');

      expect(input.getAttribute('name'), 'input should have name attribute').toBe('query');
      expect(input.value, 'input should have typed value').toBe('base ui');

      await user.click(screen.getByText('Submit'));

      expect(handleSubmit).toHaveBeenCalledTimes(1);
      expect(handleSubmit.mock.results.at(-1)?.value).toBe('base ui');
    });

    it('submits the popup input value through native FormData when rendering a field-aware input', async () => {
      const handleSubmit = createFormDataSpy('search');

      const { user } = await render(
        <Form onSubmit={handleSubmit}>
          <Field.Root name="search">
            <Autocomplete.Root items={['alpha', 'alpine']}>
              <Autocomplete.Trigger>
                <Autocomplete.Value />
              </Autocomplete.Trigger>
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.Input render={<Input data-testid="input" />} />
                    <Autocomplete.List>
                      {(item) => (
                        <Autocomplete.Item key={item} value={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      await user.click(screen.getByRole('combobox'));
      const input = await screen.findByTestId('input');
      expect(input).not.toHaveAttribute('name');

      await user.click(screen.getByRole('option', { name: 'alpha' }));

      await waitFor(() => {
        expect(screen.getByRole('combobox')).toHaveTextContent('alpha');
      });

      await user.click(screen.getByText('Submit'));

      expect(handleSubmit).toHaveBeenCalledTimes(1);
      expect(handleSubmit.mock.results.at(-1)?.value).toBe('alpha');
    });

    it('submits the inline input value through native FormData', async () => {
      const handleSubmit = createFormDataSpy('search');

      const { user } = await render(
        <Form onSubmit={handleSubmit}>
          <Field.Root name="search">
            <Autocomplete.Root items={['alpha', 'alpine']} inline>
              <Autocomplete.Input data-testid="input" />
              <Autocomplete.List>
                {(item) => (
                  <Autocomplete.Item key={item} value={item}>
                    {item}
                  </Autocomplete.Item>
                )}
              </Autocomplete.List>
            </Autocomplete.Root>
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const input = screen.getByTestId('input');
      expect(input).toHaveAttribute('name', 'search');

      const hiddenInput = screen.getByRole('textbox', { hidden: true });
      expect(hiddenInput).not.toHaveAttribute('name');

      await user.type(input, 'alp');
      await user.click(screen.getByText('Submit'));

      expect(handleSubmit).toHaveBeenCalledTimes(1);
      expect(handleSubmit.mock.results.at(-1)?.value).toBe('alp');
    });

    it('server-renders only the inline input name for native FormData', () => {
      renderToString(
        <Form>
          <Field.Root name="search">
            <Autocomplete.Root items={['alpha', 'alpine']} inline>
              <Autocomplete.Input data-testid="input" />
              <Autocomplete.List>
                {(item) => (
                  <Autocomplete.Item key={item} value={item}>
                    {item}
                  </Autocomplete.Item>
                )}
              </Autocomplete.List>
            </Autocomplete.Root>
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const namedInputs = screen
        .getAllByDisplayValue('')
        .filter((element) => element.getAttribute('name') === 'search');
      expect(namedInputs).toHaveLength(1);
      expect(screen.getByTestId('input')).toHaveAttribute('name', 'search');
    });

    it('server-renders only the outside-popup input name for native FormData', () => {
      renderToString(
        <Form>
          <Field.Root name="search">
            <Autocomplete.Root items={['alpha', 'alpine']}>
              <Autocomplete.InputGroup>
                <Autocomplete.Input data-testid="input" />
                <Autocomplete.Trigger>Open</Autocomplete.Trigger>
              </Autocomplete.InputGroup>
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      {(item) => (
                        <Autocomplete.Item key={item} value={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const namedInputs = screen
        .getAllByDisplayValue('')
        .filter((element) => element.getAttribute('name') === 'search');
      expect(namedInputs).toHaveLength(1);
      expect(screen.getByTestId('input')).toHaveAttribute('name', 'search');
    });

    it('submits a default popup input value through native FormData before the popup opens', async () => {
      const handleSubmit = createFormDataSpy('search');

      const { user } = await render(
        <Form onSubmit={handleSubmit}>
          <Field.Root name="search">
            <Autocomplete.Root items={['alpha', 'alpine']} defaultValue="alpha">
              <Autocomplete.Trigger>
                <Autocomplete.Value />
              </Autocomplete.Trigger>
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.Input render={<Input data-testid="input" />} />
                    <Autocomplete.List>
                      {(item) => (
                        <Autocomplete.Item key={item} value={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      await user.click(screen.getByText('Submit'));

      expect(handleSubmit).toHaveBeenCalledTimes(1);
      expect(handleSubmit.mock.results.at(-1)?.value).toBe('alpha');
    });

    it('server-renders the default popup input value without a form name before hydration', () => {
      renderToString(
        <Form>
          <Field.Root name="search">
            <Autocomplete.Root items={['alpha', 'alpine']} defaultValue="alpha">
              <Autocomplete.Trigger>
                <Autocomplete.Value />
              </Autocomplete.Trigger>
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.Input render={<Input data-testid="input" />} />
                    <Autocomplete.List>
                      {(item) => (
                        <Autocomplete.Item key={item} value={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const namedInputs = screen
        .getAllByDisplayValue('alpha')
        .filter((element) => element.getAttribute('name') === 'search');
      expect(namedInputs).toHaveLength(0);
      expect(screen.queryByTestId('input')).toBe(null);
    });

    it.skipIf(isJSDOM)('submits to an external form when `form` is provided', async () => {
      const handleSubmit = createFormDataSpy('query');

      const { user } = await render(
        <React.Fragment>
          <form id="external-form" onSubmit={handleSubmit}>
            <button type="submit">Submit</button>
          </form>
          <Autocomplete.Root name="query" form="external-form">
            <Autocomplete.Input data-testid="input" />
          </Autocomplete.Root>
        </React.Fragment>,
      );

      await user.type(screen.getByTestId('input'), 'base ui');
      await user.click(screen.getByText('Submit'));

      expect(handleSubmit).toHaveBeenCalledTimes(1);
      expect(handleSubmit.mock.results.at(-1)?.value).toBe('base ui');
    });

    it('triggers native validation when required and empty', async () => {
      const { user } = await render(
        <Form>
          <Field.Root name="auto" data-testid="field">
            <Autocomplete.Root required>
              <Autocomplete.Input data-testid="input" />
            </Autocomplete.Root>
            <Field.Error match="valueMissing" data-testid="error">
              required
            </Field.Error>
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      expect(screen.queryByTestId('error')).toBe(null);

      await user.click(screen.getByText('Submit'));

      const error = screen.getByTestId('error');
      expect(error).toHaveTextContent('required');
    });

    it('clears external errors on change', async () => {
      const { user } = await renderFakeTimers(
        <Form
          errors={{
            autocomplete: 'test',
          }}
        >
          <Field.Root name="autocomplete">
            <Autocomplete.Root>
              <Autocomplete.Input data-testid="input" />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      <Autocomplete.Item value="a">a</Autocomplete.Item>
                      <Autocomplete.Item value="b">b</Autocomplete.Item>
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
            <Field.Error data-testid="error" />
          </Field.Root>
        </Form>,
      );

      expect(screen.getByTestId('error')).toHaveTextContent('test');

      const input = screen.getByTestId('input');
      expect(input).toHaveAttribute('aria-invalid', 'true');

      await user.type(input, 'test input');
      await flushMicrotasks();

      expect(screen.queryByTestId('error')).toBe(null);
      expect(input).not.toHaveAttribute('aria-invalid');
    });

    it('submits the input value directly (not selection value)', async () => {
      const handleSubmit = createFormDataSpy('search');

      const { user } = await render(
        <Form onSubmit={handleSubmit}>
          <Field.Root name="search">
            <Autocomplete.Root>
              <Autocomplete.Input data-testid="input" />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      <Autocomplete.Item value="apple">apple</Autocomplete.Item>
                      <Autocomplete.Item value="banana">banana</Autocomplete.Item>
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const input = screen.getByTestId('input');
      // Type something that doesn't exactly match any option
      await user.type(input, 'appl');
      await user.click(screen.getByText('Submit'));

      expect(handleSubmit).toHaveBeenCalledTimes(1);
      expect(handleSubmit.mock.results.at(-1)?.value).toBe('appl');
    });

    it('Enter submits when no item is highlighted', async () => {
      const handleSubmit = createFormDataSpy('search');

      const { user } = await render(
        <Form onSubmit={handleSubmit}>
          <Field.Root name="search">
            <Autocomplete.Root items={['alpha', 'beta']} openOnInputClick>
              <Autocomplete.Input />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      {(item) => (
                        <Autocomplete.Item key={item} value={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      await user.click(screen.getByRole('combobox'));
      await user.keyboard('{Enter}');

      expect(handleSubmit).toHaveBeenCalledTimes(1);
    });

    it('pressing Enter in the Input submits the owning form when no item is highlighted', async () => {
      const handleSubmit = createFormDataSpy('q');

      const { user } = await render(
        <Form onSubmit={handleSubmit}>
          <Field.Root name="q">
            <Autocomplete.Root items={['alpha', 'alpine']} submitOnItemClick>
              <Autocomplete.Input />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      {(item) => (
                        <Autocomplete.Item key={item} value={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
          <button type="submit">Submit</button>
        </Form>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');

      await user.type(input, 'xyz');
      await user.keyboard('{Enter}');

      expect(handleSubmit).toHaveBeenCalledTimes(1);
      expect(handleSubmit.mock.results.at(-1)?.value).toBe('xyz');
    });

    it('pressing Enter in the List when it has focus submits the owning form', async () => {
      const handleSubmit = createFormDataSpy('q');

      const { user } = await render(
        <Form onSubmit={handleSubmit}>
          <Field.Root name="q">
            <Autocomplete.Root items={['alpha', 'alpine']} submitOnItemClick>
              <Autocomplete.Input />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      {(item) => (
                        <Autocomplete.Item key={item} value={item}>
                          {item}
                        </Autocomplete.Item>
                      )}
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
        </Form>,
      );

      const input = screen.getByRole<HTMLInputElement>('combobox');
      await user.type(input, 'al');
      await user.keyboard('{ArrowDown}');

      const alphaButton = screen.getByRole('option', { name: 'alpha' });
      expect(alphaButton).toHaveAttribute('data-highlighted');

      const list = screen.getByRole('listbox');
      act(() => {
        list.focus();
      });

      await user.keyboard('{Enter}');

      expect(handleSubmit).toHaveBeenCalledTimes(1);
      expect(handleSubmit.mock.results.at(-1)?.value).toBe('alpha');
    });
  });

  describe('object item stringification', () => {
    it('filters and displays using label for {label} objects', async () => {
      const items = [{ label: 'United States' }, { label: 'Canada' }, { label: 'Australia' }];

      const { user } = await render(
        <Autocomplete.Root items={items}>
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: { label: string }) => (
                    <Autocomplete.Item key={item.label} value={item}>
                      {item.label}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByTestId('input');
      await user.click(input);
      await user.type(input, 'can');

      // Should match the item by its label, not its value
      await waitFor(() => {
        expect(screen.getAllByRole('option')).toHaveLength(1);
      });
      await user.click(screen.getByRole('option', { name: 'Canada' }));

      expect(input).toHaveValue('Canada');
    });

    it('uses itemToStringValue when object lacks label', async () => {
      const items = [{ country: 'United States' }, { country: 'Canada' }, { country: 'Australia' }];

      const { user } = await render(
        <Autocomplete.Root items={items} itemToStringValue={(i) => i.country}>
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: { country: string }) => (
                    <Autocomplete.Item key={item.country} value={item}>
                      {item.country}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByTestId('input');
      await user.click(input);
      await user.type(input, 'can');

      // Should match by the provided itemToStringValue mapping
      await waitFor(() => {
        expect(screen.getAllByRole('option')).toHaveLength(1);
      });
      await user.keyboard('{ArrowDown}');
      await user.keyboard('{Enter}');

      expect(input).toHaveValue('Canada');
    });

    it('filters and displays using value for {value} objects', async () => {
      const items = [{ value: 'United States' }, { value: 'Canada' }, { value: 'Australia' }];

      const { user } = await render(
        <Autocomplete.Root items={items}>
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: { value: string }) => (
                    <Autocomplete.Item key={item.value} value={item}>
                      {item.value}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByTestId('input');
      await user.type(input, 'can');

      await waitFor(() => {
        expect(screen.getAllByRole('option')).toHaveLength(1);
      });
      await user.click(screen.getByRole('option', { name: 'Canada' }));

      expect(input).toHaveValue('Canada');
    });
  });

  describe('Field', () => {
    const { render: renderFakeTimers, clock } = createRenderer({
      clockOptions: {
        shouldAdvanceTime: true,
      },
    });

    clock.withFakeTimers();

    it('sets `required` on the visible input', async () => {
      await render(
        <Field.Root>
          <Autocomplete.Root required>
            <Autocomplete.Input data-testid="input" />
            <Autocomplete.Portal>
              <Autocomplete.Positioner />
            </Autocomplete.Portal>
          </Autocomplete.Root>
        </Field.Root>,
      );

      expect(screen.getByTestId('input')).toHaveAttribute('required');
    });

    it('[data-touched]', async () => {
      await render(
        <Field.Root>
          <Autocomplete.Root>
            <Autocomplete.Input data-testid="input" />
            <Autocomplete.Portal>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  <Autocomplete.List>
                    <Autocomplete.Item value="">Select</Autocomplete.Item>
                    <Autocomplete.Item value="1">Option 1</Autocomplete.Item>
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>
        </Field.Root>,
      );

      const input = screen.getByTestId('input');

      expect(input).not.toHaveAttribute('data-touched');

      fireEvent.focus(input);
      fireEvent.blur(input);

      await flushMicrotasks();

      expect(input).toHaveAttribute('data-touched', '');
    });

    it('[data-dirty]', async () => {
      const { user } = await renderFakeTimers(
        <Field.Root>
          <Autocomplete.Root>
            <Autocomplete.Input data-testid="input" />
            <Autocomplete.Portal>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  <Autocomplete.List>
                    <Autocomplete.Item value="">Select</Autocomplete.Item>
                    <Autocomplete.Item value="1">Option 1</Autocomplete.Item>
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>
        </Field.Root>,
      );

      const input = screen.getByTestId('input');

      expect(input).not.toHaveAttribute('data-dirty');

      await user.type(input, 'test');
      await flushMicrotasks();

      expect(input).toHaveAttribute('data-dirty', '');
    });

    describe('[data-filled]', () => {
      it('adds [data-filled] attribute when input has content', async () => {
        const { user } = await renderFakeTimers(
          <Field.Root>
            <Autocomplete.Root>
              <Autocomplete.Input data-testid="input" />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      <Autocomplete.Item value="">Select</Autocomplete.Item>
                      <Autocomplete.Item value="1">Option 1</Autocomplete.Item>
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>,
        );

        const input = screen.getByTestId('input');

        expect(input).not.toHaveAttribute('data-filled');

        await user.type(input, 'test input');
        await flushMicrotasks();

        expect(input).toHaveAttribute('data-filled', '');
      });

      it('adds [data-filled] attribute when already filled with defaultValue', async () => {
        await render(
          <Field.Root>
            <Autocomplete.Root defaultValue="initial value">
              <Autocomplete.Input data-testid="input" />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      <Autocomplete.Item value="1">Option 1</Autocomplete.Item>
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>,
        );

        const input = screen.getByTestId('input');

        expect(input).toHaveAttribute('data-filled');
      });
    });

    it('[data-focused]', async () => {
      await render(
        <Field.Root>
          <Autocomplete.Root>
            <Autocomplete.Input data-testid="input" />
            <Autocomplete.Portal>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  <Autocomplete.List>
                    <Autocomplete.Item value="">Select</Autocomplete.Item>
                    <Autocomplete.Item value="1">Option 1</Autocomplete.Item>
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>
        </Field.Root>,
      );

      const input = screen.getByTestId('input');

      expect(input).not.toHaveAttribute('data-focused');

      fireEvent.focus(input);

      expect(input).toHaveAttribute('data-focused', '');

      fireEvent.blur(input);

      expect(input).not.toHaveAttribute('data-focused');
    });

    it('[data-invalid]', async () => {
      await render(
        <Field.Root invalid>
          <Autocomplete.Root>
            <Autocomplete.Input data-testid="input" />
            <Autocomplete.Portal>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  <Autocomplete.List>
                    <Autocomplete.Item value="1">Option 1</Autocomplete.Item>
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>
        </Field.Root>,
      );

      const input = screen.getByTestId('input');

      expect(input).toHaveAttribute('data-invalid', '');
    });

    it('[data-valid]', async () => {
      const { user } = await render(
        <Field.Root validationMode="onBlur">
          <Autocomplete.Root required>
            <Autocomplete.Input data-testid="input" />
            <Autocomplete.Portal>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  <Autocomplete.List>
                    <Autocomplete.Item value="1">Option 1</Autocomplete.Item>
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>
        </Field.Root>,
      );

      const input = screen.getByRole('combobox');
      expect(input).not.toHaveAttribute('data-valid');
      expect(input).not.toHaveAttribute('data-invalid');

      await user.type(input, 'ok');
      await act(async () => input.blur());
      await flushMicrotasks();

      expect(input).toHaveAttribute('data-valid', '');
      expect(input).not.toHaveAttribute('data-invalid');
    });

    it('prop: validate', async () => {
      await render(
        <Field.Root validationMode="onBlur" validate={() => 'error'}>
          <Autocomplete.Root>
            <Autocomplete.Input data-testid="input" />
            <Autocomplete.Portal>
              <Autocomplete.Positioner />
            </Autocomplete.Portal>
          </Autocomplete.Root>
        </Field.Root>,
      );

      const input = screen.getByTestId('input');
      expect(input).not.toHaveAttribute('aria-invalid');

      fireEvent.focus(input);
      fireEvent.blur(input);
      await flushMicrotasks();
      expect(input).toHaveAttribute('aria-invalid', 'true');
    });

    it('prop: validationMode=onSubmit', async () => {
      const { user } = await render(
        <Form>
          <Field.Root
            validate={(value) => {
              return value === 'one' ? 'error' : null;
            }}
          >
            <Autocomplete.Root required>
              <Autocomplete.Input data-testid="input" />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      <Autocomplete.Item value="one">Option 1</Autocomplete.Item>
                      <Autocomplete.Item value="two">Option 2</Autocomplete.Item>
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
          <button type="submit">submit</button>
        </Form>,
      );

      const input = screen.getByTestId('input');
      expect(input).not.toHaveAttribute('aria-invalid');

      await user.click(screen.getByText('submit'));
      expect(input).toHaveAttribute('aria-invalid', 'true');

      await user.type(input, 'two');
      expect(input).not.toHaveAttribute('aria-invalid');

      await user.clear(input);
      await user.type(input, 'one');
      expect(input).toHaveAttribute('aria-invalid', 'true');

      await user.clear(input);
      await user.type(input, 'three');
      expect(input).not.toHaveAttribute('aria-invalid');
    });

    // flaky in real browser
    it.skipIf(!isJSDOM)('prop: validationMode=onChange', async () => {
      const { user } = await render(
        <Field.Root
          validationMode="onChange"
          validate={(value) => {
            return value === 'invalid' ? 'error' : null;
          }}
        >
          <Autocomplete.Root>
            <Autocomplete.Input data-testid="input" />
            <Autocomplete.Portal>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  <Autocomplete.List>
                    <Autocomplete.Item value="valid">Valid Option</Autocomplete.Item>
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>
        </Field.Root>,
      );

      const input = screen.getByTestId('input');

      expect(input).not.toHaveAttribute('aria-invalid');

      await user.type(input, 'invalid');

      expect(input).toHaveAttribute('aria-invalid', 'true');
    });

    // flaky in real browser
    it.skipIf(!isJSDOM)('prop: validationMode=onBlur', async () => {
      const { user } = await render(
        <Field.Root
          validationMode="onBlur"
          validate={(value) => {
            return value === 'invalid' ? 'error' : null;
          }}
        >
          <Autocomplete.Root>
            <Autocomplete.Input data-testid="input" />
            <Autocomplete.Portal>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  <Autocomplete.List>
                    <Autocomplete.Item value="valid">Valid Option</Autocomplete.Item>
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>
          <Field.Error data-testid="error" />
        </Field.Root>,
      );

      const input = screen.getByTestId('input');

      expect(input).not.toHaveAttribute('aria-invalid');

      await user.type(input, 'invalid');

      fireEvent.blur(input);

      await waitFor(() => {
        expect(input).toHaveAttribute('aria-invalid', 'true');
      });
    });

    it('Field.Label', async () => {
      await render(
        <Field.Root>
          <Autocomplete.Root>
            <Autocomplete.Input data-testid="input" />
            <Autocomplete.Portal>
              <Autocomplete.Positioner />
            </Autocomplete.Portal>
          </Autocomplete.Root>
          <Field.Label data-testid="label" render={<span />} nativeLabel={false} />
        </Field.Root>,
      );

      expect(screen.getByTestId('input')).toHaveAttribute(
        'aria-labelledby',
        screen.getByTestId('label').id,
      );
    });

    it('Field.Description', async () => {
      await render(
        <Field.Root>
          <Autocomplete.Root>
            <Autocomplete.Input data-testid="input" />
            <Autocomplete.Portal>
              <Autocomplete.Positioner />
            </Autocomplete.Portal>
          </Autocomplete.Root>
          <Field.Description data-testid="description" />
        </Field.Root>,
      );

      expect(screen.getByTestId('input')).toHaveAttribute(
        'aria-describedby',
        screen.getByTestId('description').id,
      );
    });
  });

  it.each([
    { autoHighlight: 'always' as const, expected: 'apple' },
    { autoHighlight: false, expected: null },
  ])(
    'does not highlight the last pressed item after clearing the text with autoHighlight=$autoHighlight',
    async ({ autoHighlight, expected }) => {
      const { user } = await render(
        <Autocomplete.Root
          items={['apple', 'banana', 'cherry']}
          autoHighlight={autoHighlight}
          openOnInputClick
        >
          <Autocomplete.Input data-testid="input" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>,
      );

      const input = screen.getByTestId('input');
      await user.click(input);
      await user.click(await screen.findByRole('option', { name: 'banana' }));
      await waitFor(() => expect(screen.queryByRole('listbox')).toBe(null));
      expect(input).toHaveValue('banana');

      await user.click(input);
      await screen.findByRole('listbox');
      await user.clear(input);
      await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3));
      await flushMicrotasks();

      const highlightedLabels = screen
        .getAllByRole('option')
        .filter((option) => option.hasAttribute('data-highlighted'))
        .map((option) => option.textContent);
      expect(highlightedLabels).toEqual(expected == null ? [] : [expected]);
    },
  );

  it('clears the highlight when the items of an inline list in a dialog become empty', async () => {
    const onItemHighlighted = vi.fn();

    function App({ items }: { items: string[] }) {
      return (
        <Dialog.Root open>
          <Dialog.Portal>
            <Dialog.Popup>
              <Autocomplete.Root
                inline
                autoHighlight
                items={items}
                onItemHighlighted={onItemHighlighted}
              >
                <Autocomplete.Input data-testid="input" />
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Root>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      );
    }

    const { user, setProps } = await render(<App items={['a', 'b', 'c']} />);
    const input = screen.getByTestId('input');
    await user.click(input);
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('option', { name: 'b' })).toHaveAttribute('data-highlighted');
    expect(onItemHighlighted).toHaveBeenLastCalledWith('b', expect.objectContaining({ index: 1 }));

    await setProps({ items: [] });
    await flushMicrotasks();
    expect(input).not.toHaveAttribute('aria-activedescendant');
    expect(onItemHighlighted).toHaveBeenLastCalledWith(
      undefined,
      expect.objectContaining({ index: -1 }),
    );

    await setProps({ items: ['x', 'y', 'z'] });
    await flushMicrotasks();
    expect(screen.getByRole('option', { name: 'y' })).not.toHaveAttribute('data-highlighted');
  });

  describe('form reset', () => {
    it('keeps the value when the reset change is canceled', async () => {
      await render(
        <form data-testid="form">
          <Autocomplete.Root
            items={['apple', 'pear']}
            defaultValue="apple"
            onValueChange={(_, eventDetails) => {
              if (eventDetails.reason === 'form-reset') {
                eventDetails.cancel();
              }
            }}
          >
            <Autocomplete.Input data-testid="input" />
          </Autocomplete.Root>
        </form>,
      );

      const input = screen.getByTestId('input');
      fireEvent.change(input, { target: { value: 'pear' } });
      expect(input).toHaveValue('pear');

      await resetForm();

      expect(input).toHaveValue('pear');
    });

    it.each([
      { name: 'an empty default', defaultValue: undefined, restored: '' },
      { name: 'a default equal to the completion', defaultValue: 'banana', restored: 'banana' },
    ])('drops the inline completion when restoring $name', async ({ defaultValue, restored }) => {
      const onValueChange = vi.fn();
      const { user } = await render(
        <form data-testid="form">
          <Autocomplete.Root
            name="fruit"
            mode="both"
            items={['apple', 'banana']}
            defaultValue={defaultValue}
            onValueChange={(value, details) => onValueChange(value, details.reason)}
          >
            <Autocomplete.Input />
            <Autocomplete.Portal>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  <Autocomplete.List>
                    {(item: string) => (
                      <Autocomplete.Item key={item} value={item}>
                        {item}
                      </Autocomplete.Item>
                    )}
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>
        </form>,
      );
      const form = screen.getByTestId<HTMLFormElement>('form');
      const input = screen.getByRole<HTMLInputElement>('combobox');
      await user.clear(input);
      await user.type(input, 'b');
      await user.keyboard('{ArrowDown}');
      expect(input.value).toBe('banana');

      await resetForm();
      await flushMicrotasks();

      expect(onValueChange).toHaveBeenLastCalledWith(restored, 'form-reset');
      expect(input.value).toBe(restored);
      expect(new FormData(form).get('fruit')).toBe(restored);
      expect(input).not.toHaveAttribute('aria-activedescendant');

      // The typed text must not come back once nothing is highlighted.
      await user.keyboard('{Escape}');
      expect(input.value).not.toBe('b');
    });

    it('follows the form that owns the visible input', async () => {
      await render(
        <React.Fragment>
          <form data-testid="a">
            <Autocomplete.Root name="q" items={['apple']}>
              <Autocomplete.Input form="form-b" />
            </Autocomplete.Root>
          </form>
          <form data-testid="b" id="form-b" />
        </React.Fragment>,
      );
      const input = screen.getByRole<HTMLInputElement>('combobox');
      fireEvent.change(input, { target: { value: 'draft' } });

      await resetForm(screen.getByTestId('a'));
      expect(input.value).toBe('draft');

      await resetForm(screen.getByTestId('b'));
      expect(input.value).toBe('');
    });

    it('restores the default value and reports form-reset', async () => {
      const onValueChange = vi.fn();
      await render(
        <form data-testid="form">
          <Autocomplete.Root
            items={['apple']}
            defaultValue="ap"
            onValueChange={(v, d) => onValueChange(v, d.reason)}
          >
            <Autocomplete.Input data-testid="input" />
          </Autocomplete.Root>
        </form>,
      );

      const input = screen.getByTestId<HTMLInputElement>('input');
      fireEvent.change(input, { target: { value: 'apple' } });
      expect(input.value).toBe('apple');

      await resetForm();

      expect(onValueChange).toHaveBeenLastCalledWith('ap', 'form-reset');
      expect(input.value).toBe('ap');
    });
  });
});
