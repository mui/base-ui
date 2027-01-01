import * as React from 'react';
import { afterEach, expect, vi, describe, it, onTestFinished } from 'vitest';
import { platform } from '@base-ui/utils/platform';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import type { createRenderer } from '#test-utils';
import { firePointer, hoverItem, isJSDOM, waitSingleFrame } from '#test-utils';
import { setApplePlatform } from './platformMock';

/**
 * Contracts that `Menu.FilterProvider` and `Select.FilterProvider` share: input focus by opening
 * modality, label resolution, the keyboard-opening state across controlled closes, the trigger's
 * relay of navigation and typing to the input, Space in the input, focus kept on the input when
 * the list takes it, and an input that ignores keys and edits while the popup animates out.
 *
 * `createComponent` renders a filterable popup with a trigger (`data-testid="trigger"`), an
 * input labelled "Filter", and the items "Alpha", "Beta", and "Gamma".
 */
export function filterablePopupConformanceTests(config: FilterablePopupConformanceTestsConfig) {
  const { render, createComponent, itemRole, platformMocked = false } = config;
  const listRole = itemRole === 'option' ? 'listbox' : 'menu';

  function ControlledTest(props: FilterablePopupTestProps & { open: boolean | undefined }) {
    const { open: openProp, ...otherProps } = props;
    const [open, setOpen] = React.useState(false);
    return createComponent({
      ...otherProps,
      rootProps: { ...otherProps.rootProps, open: openProp ?? open, onOpenChange: setOpen },
    });
  }

  function openWithPointer(trigger: HTMLElement, init: PointerEventInit) {
    firePointer.down(trigger, { ...init, timeStamp: 10 });
    fireEvent.mouseDown(trigger, { detail: 1 });
    firePointer.up(trigger, { ...init, timeStamp: 20 });
    fireEvent.mouseUp(trigger, { detail: 1 });
    fireEvent.click(trigger, { detail: 1 });
  }

  // Holds the popup in its exit animation until the test finishes it.
  function slowExitAnimation() {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
    const style = document.createElement('style');
    style.textContent =
      '@keyframes filterable-popup-exit{to{opacity:0}}' +
      '[role="dialog"][data-ending-style]{animation:filterable-popup-exit 10s linear}';
    document.head.appendChild(style);
    onTestFinished(() => style.remove());
  }

  // Renders the popup inside a form through a custom portal container.
  function FormTest(props: { onSubmit?: () => void }) {
    const [container, setContainer] = React.useState<HTMLFormElement | null>(null);
    return (
      <form
        ref={setContainer}
        onSubmit={(event) => {
          event.preventDefault();
          props.onSubmit?.();
        }}
      >
        {container && createComponent({ portalContainer: container })}
        <button type="submit">Submit</button>
      </form>
    );
  }

  async function findFocusedInput() {
    const input = await screen.findByRole('searchbox', { name: 'Filter' });
    await waitFor(() => {
      expect(input).toHaveFocus();
    });
    return input;
  }

  async function openAndRefocusTrigger(user: Awaited<ReturnType<typeof render>>['user']) {
    await user.click(screen.getByTestId('trigger'));
    const input = await findFocusedInput();
    const trigger = screen.getByTestId('trigger');
    await act(async () => trigger.focus());
    expect(trigger).toHaveFocus();
    expect(input).not.toHaveAttribute('aria-activedescendant');
    return input;
  }

  describe('filterable popup conformance', () => {
    describe('input focus on open', () => {
      it.each([
        { pointerType: 'mouse', focuses: true },
        { pointerType: 'touch', focuses: false },
        { pointerType: 'pen', focuses: false },
      ])(
        'focuses the input only for a mouse open: $pointerType',
        async ({ pointerType, focuses }) => {
          const onInputFocus = vi.fn();
          await render(createComponent({ onInputFocus }));
          const trigger = screen.getByTestId('trigger');
          await act(async () => trigger.focus());

          openWithPointer(trigger, { pointerType });

          const input = await screen.findByRole('searchbox', { name: 'Filter' });
          await act(() => waitSingleFrame());
          await waitFor(() => {
            expect(input.matches(':focus')).toBe(focuses);
          });
          expect(onInputFocus.mock.calls.length > 0).toBe(focuses);
          expect(input).not.toHaveAttribute('aria-activedescendant');
        },
      );

      // iOS VoiceOver presses with a touch whose contact is under a pixel and carries no pressure.
      it.skipIf(isJSDOM)('focuses the input when a screen reader touch press opens', async () => {
        await render(createComponent({}));
        const trigger = screen.getByTestId('trigger');
        await act(async () => trigger.focus());

        openWithPointer(trigger, {
          pointerType: 'touch',
          width: 0.333,
          height: 0.333,
          pressure: 0,
        });

        const input = await screen.findByRole('searchbox', { name: 'Filter' });
        await waitFor(() => {
          expect(input).toHaveFocus();
        });
      });
    });

    describe('labels', () => {
      it.each([
        { name: 'popup prop', part: 'popup', props: { 'aria-label': 'Explicit' } },
        {
          name: 'popup render element',
          part: 'popup',
          props: { render: <div aria-label="Explicit" /> },
        },
        { name: 'list prop', part: 'list', props: { 'aria-label': 'Explicit' } },
        {
          name: 'list render element',
          part: 'list',
          props: { render: <div aria-label="Explicit" /> },
        },
      ] as const)('uses an explicit label from the $name', async ({ part, props }) => {
        const { user } = await render(
          createComponent(part === 'popup' ? { popupProps: props } : { listProps: props }),
        );
        await user.click(screen.getByTestId('trigger'));

        const element = await screen.findByRole(part === 'popup' ? 'dialog' : listRole, {
          name: 'Explicit',
        });
        expect(element).not.toHaveAttribute('aria-labelledby');
      });
    });

    it('does not highlight an item when a controlled open follows a keyboard open', async () => {
      const { user, setProps } = await render(<ControlledTest open={undefined} />);
      await act(async () => screen.getByTestId('trigger').focus());
      await user.keyboard('[ArrowDown]');
      const input = await findFocusedInput();
      await waitFor(() => {
        expect(input).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole(itemRole, { name: 'Alpha' }).id,
        );
      });

      await setProps({ open: false });
      await waitFor(() => {
        expect(screen.queryByRole('searchbox', { name: 'Filter' })).toBe(null);
      });
      await setProps({ open: true });

      const reopenedInput = await screen.findByRole('searchbox', { name: 'Filter' });
      await act(() => waitSingleFrame());
      expect(reopenedInput).not.toHaveAttribute('aria-activedescendant');
    });

    it('keeps the highlight when the trigger is focused while open', async () => {
      const { user } = await render(createComponent({}));
      const trigger = screen.getByTestId('trigger');
      await act(async () => trigger.focus());
      await user.keyboard('[ArrowDown]');

      const input = await findFocusedInput();
      const alpha = screen.getByRole(itemRole, { name: 'Alpha' });
      await waitFor(() => {
        expect(input).toHaveAttribute('aria-activedescendant', alpha.id);
      });

      await act(async () => trigger.focus());

      expect(trigger).toHaveFocus();
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(input).toHaveAttribute('aria-activedescendant', alpha.id);
    });

    it('does not submit a surrounding form with Enter while nothing is highlighted', async () => {
      const onSubmit = vi.fn();
      const { user } = await render(<FormTest onSubmit={onSubmit} />);
      await user.click(screen.getByTestId('trigger'));
      const input = await findFocusedInput();
      expect(input.closest('form')).not.toBe(null);
      await user.keyboard('zz');
      expect(input).not.toHaveAttribute('aria-activedescendant');

      await user.keyboard('{Enter}');

      expect(onSubmit).not.toHaveBeenCalled();
    });

    // Safari ignores `autocomplete="off"` for contacts AutoFill unless the name contains "search",
    // so the input always takes that name and stays out of any surrounding form.
    it('names the input "search" and leaves it out of a surrounding form', async () => {
      const { user } = await render(<FormTest />);
      await user.click(screen.getByTestId('trigger'));
      const input = (await findFocusedInput()) as HTMLInputElement;
      const form = input.closest('form');
      expect(form).not.toBe(null);
      await user.keyboard('zz');
      expect(input).toHaveValue('zz');

      expect(input).toHaveAttribute('name', 'search');
      expect(input.form).toBe(null);
      expect([...new FormData(form!).values()]).not.toContain('zz');
    });

    it('keeps a manually highlighted item when an earlier result is replaced', async () => {
      function Test({ hideAlpha }: { hideAlpha: boolean }) {
        return createComponent({
          hideAlpha,
          rootProps: { open: true },
          providerProps: { autoHighlight: 'always' },
        });
      }

      const { user, setProps } = await render(<Test hideAlpha />);
      await findFocusedInput();
      const beta = screen.getByRole(itemRole, { name: 'Beta' });
      expect(beta).toHaveAttribute('data-highlighted');

      await user.keyboard('[End]');
      expect(screen.getByText('Gamma')).toHaveAttribute('data-highlighted');
      await user.keyboard('[ArrowUp]');
      expect(beta).toHaveAttribute('data-highlighted');

      await setProps({ hideAlpha: false });
      expect(screen.getByText('Alpha')).toBeVisible();
      expect(beta).toHaveAttribute('data-highlighted');
    });

    it('does not activate an item hidden after it was highlighted', async () => {
      const onAlphaClick = vi.fn();
      const { user } = await render(
        createComponent({ providerProps: { autoHighlight: true }, onAlphaClick }),
      );
      await user.click(screen.getByTestId('trigger'));
      const input = await findFocusedInput();
      await user.keyboard('a');
      const alpha = screen.getByRole(itemRole, { name: 'Alpha' });
      expect(input).toHaveAttribute('aria-activedescendant', alpha.id);
      alpha.style.display = 'none';
      await user.keyboard('[Enter]');
      expect(onAlphaClick).not.toHaveBeenCalled();
      expect(input).toHaveFocus();
    });

    it('keeps the automatic highlight when typing moves it out from under the pointer', async () => {
      const { user } = await render(createComponent({ providerProps: { autoHighlight: true } }));
      await user.click(screen.getByTestId('trigger'));
      const input = await findFocusedInput();
      await user.keyboard('a');
      const gamma = screen.getByRole(itemRole, { name: 'Gamma' });
      await hoverItem(user, gamma);
      await waitFor(() => {
        expect(input).toHaveAttribute('aria-activedescendant', gamma.id);
      });

      // Only Gamma matches, so it moves to the top of the list, away from the resting pointer.
      await user.keyboard('m');
      await waitFor(() => {
        expect(screen.queryByRole(itemRole, { name: 'Alpha' })).toBe(null);
      });
      fireEvent.pointerLeave(gamma, { pointerType: 'mouse' });

      expect(input).toHaveAttribute('aria-activedescendant', gamma.id);
    });

    describe('Space in the input', () => {
      async function openAndHighlightAlpha(
        user: Awaited<ReturnType<typeof render>>['user'],
        query = '',
      ) {
        await user.click(screen.getByTestId('trigger'));
        const input = await findFocusedInput();
        await user.keyboard(`${query}[ArrowDown]`);
        expect(input).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole(itemRole, { name: 'Alpha' }).id,
        );
        return input;
      }

      it('activates the highlighted item while the input is empty', async () => {
        const onAlphaClick = vi.fn();
        const { user } = await render(createComponent({ onAlphaClick }));
        const input = await openAndHighlightAlpha(user);

        await user.keyboard(' ');

        expect(onAlphaClick).toHaveBeenCalledTimes(1);
        expect(input).toHaveValue('');
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
      });

      it('does nothing while the input is empty and no item is highlighted', async () => {
        const onAlphaClick = vi.fn();
        const { user } = await render(createComponent({ onAlphaClick }));
        await user.click(screen.getByTestId('trigger'));
        const input = await findFocusedInput();
        expect(input).not.toHaveAttribute('aria-activedescendant');

        await user.keyboard(' ');

        expect(input).toHaveValue('');
        expect(onAlphaClick).not.toHaveBeenCalled();
        expect(screen.getByRole('dialog')).toBeVisible();
      });

      it('types into a non-empty input with a highlighted item', async () => {
        const onAlphaClick = vi.fn();
        const { user } = await render(createComponent({ onAlphaClick }));
        const input = await openAndHighlightAlpha(user, 'al');

        await user.keyboard(' ');

        expect(input).toHaveValue('al ');
        expect(onAlphaClick).not.toHaveBeenCalled();
      });
    });

    it('does not highlight an item when a controlled open follows an ignored keyboard open', async () => {
      const { user, setProps } = await render(<ControlledTest open={false} />);
      await act(async () => screen.getByTestId('trigger').focus());
      await user.keyboard('[ArrowDown]');
      expect(screen.queryByRole('dialog')).toBe(null);

      await setProps({ open: true });

      const input = await screen.findByRole('searchbox', { name: 'Filter' });
      await act(() => waitSingleFrame());
      expect(input).not.toHaveAttribute('aria-activedescendant');
    });

    describe('list focus', () => {
      it('returns focus to the input when a press focuses the list', async () => {
        const { user } = await render(createComponent({}));
        await user.click(screen.getByTestId('trigger'));
        const input = await findFocusedInput();
        const list = screen.getByRole(listRole);
        // A press on non-item content, such as a group label, focuses the list.
        expect(list).toHaveAttribute('tabindex');

        fireEvent.pointerDown(list);
        await act(async () => list.focus());

        expect(input).toHaveFocus();
      });

      it('returns focus to the input when a touch press focuses the list after the touch ends', async () => {
        const { user } = await render(createComponent({}));
        await user.click(screen.getByTestId('trigger'));
        const input = await findFocusedInput();
        const list = screen.getByRole(listRole);

        fireEvent.pointerDown(list, { pointerType: 'touch' });
        fireEvent.pointerUp(list, { pointerType: 'touch' });
        // Touch fires the compatibility mousedown, which focuses the list, after the touch ends.
        await act(
          () =>
            new Promise((resolve) => {
              setTimeout(resolve, 20);
            }),
        );
        await act(async () => list.focus());

        expect(input).toHaveFocus();
      });

      it('keeps focus on the list when a screen reader moves it there from the input', async () => {
        const { user } = await render(createComponent({}));
        await user.click(screen.getByTestId('trigger'));
        await findFocusedInput();
        const list = screen.getByRole(listRole);

        // Safari VoiceOver focuses the list as its cursor moves onto it, without pointer events.
        await act(async () => list.focus());

        expect(list).toHaveFocus();
      });

      it('leaves focus on the list when the input did not have it', async () => {
        const { user } = await render(createComponent({}));
        await user.click(screen.getByTestId('trigger'));
        const input = await findFocusedInput();
        const list = screen.getByRole(listRole);
        // A touch open leaves the input unfocused so the on-screen keyboard stays closed.
        await act(async () => input.blur());

        await act(async () => list.focus());

        expect(list).toHaveFocus();
      });
    });

    describe('while the popup animates out', () => {
      async function openWithKeyboardAndClose(user: Awaited<ReturnType<typeof render>>['user']) {
        const trigger = screen.getByTestId('trigger');
        await act(async () => trigger.focus());
        await user.keyboard('[ArrowDown]');
        const input = await findFocusedInput();
        await waitFor(() => {
          expect(input).toHaveAttribute('aria-activedescendant');
        });
        await user.keyboard('[Escape]');
        expect(screen.getByRole('dialog')).toHaveAttribute('data-ending-style');
        if (platform.engine.webkit) {
          // The closing popup blurs its input in WebKit, but the user can still press it again.
          await act(async () => input.focus());
        }
        expect(input).toHaveFocus();
        return { trigger, input };
      }

      it.skipIf(isJSDOM).each(['ArrowDown', 'ArrowUp', 'Enter', 'End'])(
        'ignores %s in the input',
        async (key) => {
          slowExitAnimation();
          const onOpenChange = vi.fn();
          const onAlphaClick = vi.fn();
          const { user } = await render(
            createComponent({ rootProps: { onOpenChange }, onAlphaClick }),
          );
          const { trigger, input } = await openWithKeyboardAndClose(user);
          const activeItemId = input.getAttribute('aria-activedescendant');

          await user.keyboard(`[${key}]`);

          expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false]);
          expect(onAlphaClick).not.toHaveBeenCalled();
          expect(trigger).toHaveAttribute('aria-expanded', 'false');
          expect(input.getAttribute('aria-activedescendant')).toBe(activeItemId);
        },
      );

      it.skipIf(isJSDOM).each([
        { name: 'an empty query', query: '', matches: 3 },
        { name: 'a query', query: 'al', matches: 1 },
      ])('ignores text typed in the input with $name', async ({ query, matches }) => {
        slowExitAnimation();
        const onValueChange = vi.fn();
        const { user } = await render(
          createComponent({ providerProps: { defaultValue: query, onValueChange } }),
        );
        const { input } = await openWithKeyboardAndClose(user);
        // The closing popup keeps showing the query it closed with.
        expect(input).toHaveValue(query);
        expect(screen.getAllByRole(itemRole)).toHaveLength(matches);
        const changesBeforeTyping = onValueChange.mock.calls.map(([value, details]) => [
          value,
          details.reason,
        ]);

        await user.keyboard('m');

        expect(onValueChange.mock.calls.map(([value, details]) => [value, details.reason])).toEqual(
          changesBeforeTyping,
        );
        expect(input).toHaveValue(query);
        expect(screen.getAllByRole(itemRole)).toHaveLength(matches);
      });
    });

    describe('trigger relay', () => {
      it('moves focus to the input and highlights once for an arrow key on the trigger', async () => {
        const { user } = await render(createComponent({ rootProps: { modal: false } }));
        const input = await openAndRefocusTrigger(user);

        await user.keyboard('[ArrowDown]');

        expect(input).toHaveFocus();
        expect(input).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole(itemRole, { name: 'Alpha' }).id,
        );
      });

      it('moves typing on the trigger into the input', async () => {
        const { user } = await render(createComponent({ rootProps: { modal: false } }));
        const input = await openAndRefocusTrigger(user);

        await user.keyboard('b');

        expect(input).toHaveFocus();
        expect(input).toHaveValue('b');
        expect(screen.getAllByRole(itemRole).map((item) => item.textContent)).toEqual(['Beta']);
      });
    });

    describe.skipIf(!platformMocked)('Ctrl+N and Ctrl+P', () => {
      afterEach(() => {
        setApplePlatform(undefined);
      });

      async function openWithKeyboard(user: Awaited<ReturnType<typeof render>>['user']) {
        await act(async () => screen.getByTestId('trigger').focus());
        await user.keyboard('[ArrowDown]');
        const input = await findFocusedInput();
        await waitFor(() => {
          expect(input).toHaveAttribute(
            'aria-activedescendant',
            screen.getByRole(itemRole, { name: 'Alpha' }).id,
          );
        });
        return input;
      }

      it('moves the highlight one item at a time from the input on Apple platforms', async () => {
        setApplePlatform(true);
        const { user } = await render(createComponent({}));
        const input = await openWithKeyboard(user);

        await user.keyboard('{Control>}n{/Control}');
        await waitFor(() => {
          expect(input).toHaveAttribute(
            'aria-activedescendant',
            screen.getByRole(itemRole, { name: 'Beta' }).id,
          );
        });

        await user.keyboard('{Control>}p{/Control}');
        await waitFor(() => {
          expect(input).toHaveAttribute(
            'aria-activedescendant',
            screen.getByRole(itemRole, { name: 'Alpha' }).id,
          );
        });
        expect(input).toHaveFocus();
        expect(input).toHaveValue('');
      });

      it('moves focus to the input and highlights once for Ctrl+N on the trigger on Apple platforms', async () => {
        setApplePlatform(true);
        const { user } = await render(createComponent({ rootProps: { modal: false } }));
        const input = await openAndRefocusTrigger(user);

        await user.keyboard('{Control>}n{/Control}');

        expect(input).toHaveFocus();
        expect(input).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole(itemRole, { name: 'Alpha' }).id,
        );
      });

      it('ignores Ctrl+N in the input on other platforms', async () => {
        setApplePlatform(false);
        const { user } = await render(createComponent({}));
        const input = await openWithKeyboard(user);

        await user.keyboard('{Control>}n{/Control}');
        await waitSingleFrame();

        expect(input).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole(itemRole, { name: 'Alpha' }).id,
        );
      });
    });
  });
}

export interface FilterablePopupTestProps {
  rootProps?: {
    open?: boolean | undefined;
    onOpenChange?: ((open: boolean) => void) | undefined;
    modal?: boolean | undefined;
  };
  popupProps?: { 'aria-label'?: string; render?: React.ReactElement };
  listProps?: { 'aria-label'?: string; render?: React.ReactElement };
  providerProps?: {
    autoHighlight?: boolean | 'always' | undefined;
    defaultValue?: string | undefined;
    onValueChange?: ((value: string, eventDetails: { reason: string }) => void) | undefined;
  };
  onInputFocus?: () => void;
  onAlphaClick?: () => void;
  hideAlpha?: boolean;
  portalContainer?: HTMLElement;
}

export interface FilterablePopupConformanceTestsConfig {
  render: ReturnType<typeof createRenderer>['render'];
  createComponent: (props: FilterablePopupTestProps) => React.JSX.Element;
  itemRole: 'menuitem' | 'option';
  /**
   * Whether the test file mocks `@base-ui/utils/platform` with `mockPlatform`, which lets the
   * suite test Ctrl+N and Ctrl+P on Apple platforms.
   * @default false
   */
  platformMocked?: boolean | undefined;
}
