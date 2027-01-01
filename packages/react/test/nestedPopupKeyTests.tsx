import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import { Menu } from '@base-ui/react/menu';
import { Menubar } from '@base-ui/react/menubar';
import { Select } from '@base-ui/react/select';
import type { createRenderer } from '#test-utils';

interface ParentProps {
  children: React.ReactNode;
  onItemHighlighted: () => void;
}

interface NestedPopupProps {
  children: React.ReactNode;
  open: boolean;
  container: React.RefObject<HTMLElement | null> | ShadowRoot | undefined;
}

function MenuContent({ children, filterable }: { children: React.ReactNode; filterable: boolean }) {
  const items = (
    <React.Fragment>
      <Menu.Item>Alpha</Menu.Item>
      <Menu.Item>Beta</Menu.Item>
      {children}
    </React.Fragment>
  );
  return (
    <Menu.Portal>
      <Menu.Positioner>
        <Menu.Popup data-testid="parent">
          {filterable && <Menu.Input />}
          {filterable ? <Menu.List>{items}</Menu.List> : items}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

function MenuParent({ children, onItemHighlighted }: ParentProps) {
  return (
    <Menu.Root defaultOpen onItemHighlighted={onItemHighlighted}>
      <MenuContent filterable={false}>{children}</MenuContent>
    </Menu.Root>
  );
}

function FilterableMenuParent({ children, onItemHighlighted }: ParentProps) {
  return (
    <Menu.FilterProvider>
      <Menu.Root defaultOpen onItemHighlighted={onItemHighlighted}>
        <MenuContent filterable>{children}</MenuContent>
      </Menu.Root>
    </Menu.FilterProvider>
  );
}

function renderSubmenu({ children, onItemHighlighted }: ParentProps, filterable: boolean) {
  const submenu = (
    <Menu.SubmenuRoot defaultOpen onItemHighlighted={onItemHighlighted}>
      <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
      <MenuContent filterable={filterable}>{children}</MenuContent>
    </Menu.SubmenuRoot>
  );
  return (
    <Menu.Root defaultOpen onItemHighlighted={onItemHighlighted}>
      <Menu.Portal>
        <Menu.Positioner>
          <Menu.Popup data-testid="outer">
            {filterable ? <Menu.FilterProvider>{submenu}</Menu.FilterProvider> : submenu}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function SubmenuParent(props: ParentProps) {
  return renderSubmenu(props, false);
}

function FilterableSubmenuParent(props: ParentProps) {
  return renderSubmenu(props, true);
}

function MenubarParent({ children, onItemHighlighted }: ParentProps) {
  return (
    <Menubar>
      <Menu.Root defaultOpen onItemHighlighted={onItemHighlighted}>
        <Menu.Trigger>File</Menu.Trigger>
        <MenuContent filterable={false}>{children}</MenuContent>
      </Menu.Root>
      <Menu.Root>
        <Menu.Trigger>Edit</Menu.Trigger>
      </Menu.Root>
    </Menubar>
  );
}

function renderSelect({ children, onItemHighlighted }: ParentProps, filterable: boolean) {
  const items = (
    <React.Fragment>
      <Select.Item value="alpha">Alpha</Select.Item>
      <Select.Item value="beta">Beta</Select.Item>
      {children}
    </React.Fragment>
  );
  return (
    <Select.Root defaultOpen onItemHighlighted={onItemHighlighted}>
      <Select.Trigger>Letter</Select.Trigger>
      <Select.Portal>
        <Select.Positioner>
          <Select.Popup data-testid="parent">
            {filterable && <Select.Input />}
            {filterable ? <Select.List>{items}</Select.List> : items}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

function SelectParent(props: ParentProps) {
  return renderSelect(props, false);
}

function FilterableSelectParent(props: ParentProps) {
  return <Select.FilterProvider>{renderSelect(props, true)}</Select.FilterProvider>;
}

const parents = [
  { parent: 'Menu', Parent: MenuParent },
  { parent: 'filterable Menu', Parent: FilterableMenuParent },
  { parent: 'submenu', Parent: SubmenuParent },
  { parent: 'filterable submenu', Parent: FilterableSubmenuParent },
  { parent: 'Menubar menu', Parent: MenubarParent },
  { parent: 'Select', Parent: SelectParent },
  { parent: 'filterable Select', Parent: FilterableSelectParent },
];

const placements = ['the body', 'the parent popup', 'a shadow root'];

const cases = parents
  .flatMap((parent) => placements.map((placement) => ({ ...parent, placement })))
  // A submenu closes when focus moves from it into a shadow root.
  .filter(({ parent, placement }) => !parent.includes('submenu') || placement !== 'a shadow root');

/**
 * Checks that keys pressed in an open popup aren't handled by the Menu or Select it's nested in.
 * `NestedPopup` renders the popup with `children` in it.
 */
export function nestedPopupKeyTests(
  NestedPopup: React.ComponentType<NestedPopupProps>,
  render: ReturnType<typeof createRenderer>['render'],
) {
  describe('nested popup keys', () => {
    it('allows repeated spaces in an input portaled from a menu item', async () => {
      function App({ open }: { open: boolean }) {
        return (
          <Menu.Root defaultOpen>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item closeOnClick={false}>
                    Edit
                    <NestedPopup open={open} container={undefined}>
                      <input data-testid="nested-input" />
                    </NestedPopup>
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      const { user, setProps } = await render(<App open={false} />);
      await waitFor(() => expect(screen.getByRole('menu')).toHaveFocus());
      await user.keyboard('[ArrowDown]');
      await waitFor(() => expect(screen.getByRole('menuitem')).toHaveFocus());
      await setProps({ open: true });
      const input = screen.getByTestId('nested-input');
      await waitFor(() =>
        expect(contains(input.parentElement, activeElement(document))).toBe(true),
      );
      await act(async () => input.focus());
      expect(input).toHaveFocus();
      expect(fireEvent.keyDown(input, { key: ' ', code: 'Space', repeat: true })).toBe(true);
    });

    it('keeps the virtual highlight when typing in a popup inside an option', async () => {
      function App({ open }: { open: boolean }) {
        return (
          <Select.FilterProvider>
            <Select.Root defaultOpen>
              <Select.Trigger>Fruit</Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Input />
                    <Select.List>
                      <Select.Item value="apple">
                        Apple
                        <NestedPopup open={open} container={undefined}>
                          <input data-testid="nested-input" />
                        </NestedPopup>
                      </Select.Item>
                      <Select.Item value="berry">Berry</Select.Item>
                    </Select.List>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Select.FilterProvider>
        );
      }

      const { user, setProps } = await render(<App open={false} />);
      await waitFor(() => expect(screen.getByRole('searchbox')).toHaveFocus());
      await setProps({ open: true });
      const input = screen.getByTestId('nested-input');
      await act(async () => input.focus());
      const berry = screen.getByText('Berry');
      fireEvent.mouseMove(berry, { clientX: 48, clientY: 55, movementX: 20 });
      expect(berry).toHaveAttribute('data-highlighted');
      expect(input).toHaveFocus();
      await user.keyboard('x');
      expect(input).toHaveValue('x');
      expect(berry).toHaveAttribute('data-highlighted');
    });

    it.each(cases)(
      'are not handled by a parent $parent when portaled into $placement',
      async ({ Parent, placement }) => {
        const onItemHighlighted = vi.fn();
        const inside = React.createRef<HTMLDivElement>();
        const host = document.createElement('div');
        document.body.append(host);
        const shadowRoot = host.attachShadow({ mode: 'open' });
        const field = React.createRef<HTMLInputElement>();
        const button = React.createRef<HTMLButtonElement>();
        let container: NestedPopupProps['container'];
        if (placement === 'the parent popup') {
          container = inside;
        } else if (placement === 'a shadow root') {
          container = shadowRoot;
        }

        let openNestedPopup = () => {};
        function App() {
          const [open, setOpen] = React.useState(false);
          openNestedPopup = () => setOpen(true);
          return (
            <Parent onItemHighlighted={onItemHighlighted}>
              <div ref={inside} />
              <NestedPopup open={open} container={container}>
                <input ref={field} />
                <button ref={button}>Button</button>
              </NestedPopup>
            </Parent>
          );
        }

        try {
          const { user } = await render(<App />);
          await waitFor(() => {
            // A menu and its submenu both start open, so either can end up with focus.
            const focused = activeElement(document);
            expect(
              contains(screen.queryByTestId('outer'), focused) ||
                contains(screen.getByTestId('parent'), focused),
            ).toBe(true);
          });
          await act(async () => openNestedPopup());
          await waitFor(() => {
            expect(contains(field.current!.parentElement, activeElement(document))).toBe(true);
          });

          for (const element of [field.current!, button.current!]) {
            // eslint-disable-next-line no-await-in-loop
            await act(async () => element.focus());
            expect(activeElement(document)).toBe(element);
            onItemHighlighted.mockClear();

            for (const key of [
              'b',
              '[ArrowDown]',
              '[ArrowUp]',
              '[Home]',
              '[End]',
              '[ArrowLeft]',
              '[ArrowRight]',
            ]) {
              const onKeyDown = vi.fn<(event: KeyboardEvent) => void>();
              window.addEventListener('keydown', onKeyDown, { capture: true, once: true });
              // eslint-disable-next-line no-await-in-loop
              await user.keyboard(key);
              // eslint-disable-next-line no-await-in-loop
              await flushMicrotasks();

              expect(onKeyDown.mock.lastCall?.[0].defaultPrevented, key).toBe(false);
              expect(onItemHighlighted, key).not.toHaveBeenCalled();
              expect(activeElement(document), key).toBe(element);
              expect(screen.getByTestId('parent'), key).toHaveAttribute('data-open');
            }
          }

          expect(field.current).toHaveValue('b');
        } finally {
          host.remove();
        }
      },
    );
  });
}
