import { expect, describe, it, afterEach, beforeEach, onTestFinished, vi } from 'vitest';
import * as React from 'react';
import { platform } from '@base-ui/utils/platform';
import { Select } from '@base-ui/react/select';
import { Toolbar } from '@base-ui/react/toolbar';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { act, fireEvent, ignoreActWarnings, screen, waitFor } from '@mui/internal-test-utils';
import {
  createRenderer,
  describeConformance,
  isJSDOM,
  popupFocusConformanceTests,
  wait,
} from '#test-utils';

function getCenterY(element: HTMLElement) {
  const rect = element.getBoundingClientRect();
  return rect.top + rect.height / 2;
}

function hideCurrentCSSZoom(node: HTMLElement | null) {
  if (node) {
    Object.defineProperty(node, 'currentCSSZoom', { value: undefined, configurable: true });
  }
}

describe('<Select.Popup />', () => {
  const { render } = createRenderer();

  describeConformance(<Select.Popup />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(
        <Select.Root open>
          <Select.Portal>
            <Select.Positioner>{node}</Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );
    },
  }));

  it('throws a descriptive error when rendered outside <Select.Positioner>', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(
        render(
          <Select.Root open>
            <Select.Popup />
          </Select.Root>,
        ),
      ).rejects.toThrow(
        'SelectPositionerContext is missing. SelectPositioner parts must be placed within <Select.Positioner>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('keeps arrow keys inside the popup when the trigger lives in a toolbar', async () => {
    // Clicking the trigger starts its deferred `forceMount` timer, which settles after the
    // assertions below.
    ignoreActWarnings();
    const onToolbarKeyDown = vi.fn();
    const { user } = await render(
      <Toolbar.Root onKeyDown={onToolbarKeyDown}>
        <Select.Root defaultValue="a">
          <Toolbar.Button render={<Select.Trigger data-testid="trigger" />}>
            <Select.Value />
          </Toolbar.Button>
          {/* Rendered inline rather than portaled, so the popup sits inside the toolbar's own
              DOM subtree and its composite key handling actually sees these events. */}
          <Select.Positioner>
            <Select.Popup>
              <Select.Item value="a">a</Select.Item>
              <Select.Item value="b">b</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>
        <Toolbar.Button data-testid="next">Next</Toolbar.Button>
      </Toolbar.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    await act(async () => {
      trigger.focus();
    });

    // Opening with the keyboard moves focus onto the selected item inside the popup.
    await user.keyboard('{Enter}');
    await screen.findByRole('listbox');
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'a' })).toHaveFocus();
    });

    // Enter isn't a composite key, so opening legitimately reaches the toolbar.
    onToolbarKeyDown.mockClear();

    // A horizontal toolbar navigates with ArrowRight. While the select popup owns focus that key
    // belongs to the popup, so it must not bubble out and move focus off the toolbar button.
    await user.keyboard('{ArrowRight}');

    expect(onToolbarKeyDown).not.toHaveBeenCalled();
    expect(screen.getByTestId('next')).not.toHaveFocus();
  });

  it('moves focus into the items when the boundary item is already highlighted', async () => {
    const { user } = await render(
      <Select.Root defaultValue="a">
        <Select.Trigger data-testid="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              <button type="button">Select all</button>
              <Select.List>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
                <Select.Item value="c">c</Select.Item>
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    await act(async () => screen.getByTestId('trigger').focus());
    await user.keyboard('[Enter]');

    const a = await screen.findByRole('option', { name: 'a' });
    await waitFor(() => expect(a).toHaveAttribute('data-highlighted'));
    await act(async () => screen.getByRole('button', { name: 'Select all' }).focus());
    expect(a).toHaveAttribute('data-highlighted');

    await user.keyboard('[ArrowDown]');
    await waitFor(() => expect(a).toHaveFocus());

    await user.keyboard('[ArrowDown]');
    await waitFor(() => expect(screen.getByRole('option', { name: 'b' })).toHaveFocus());
  });

  it('has aria attributes when no Select.List is present', async () => {
    const { user } = await render(
      <Select.Root multiple>
        <Select.Trigger>Trigger</Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup data-testid="popup">Popup</Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    const trigger = screen.getByRole('combobox');

    expect(trigger).not.toHaveAttribute('aria-controls');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(trigger);

    const popup = await screen.findByTestId('popup');
    const listbox = await screen.findByRole('listbox');

    expect(popup).toBe(listbox);
    expect(popup.id).not.toBe('');
    expect(popup).toHaveAttribute('aria-multiselectable', 'true');
    expect(trigger).toHaveAttribute('aria-controls', popup.id);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');
  });

  it('places aria attributes on Select.List instead if it is present', async () => {
    const { user } = await render(
      <Select.Root multiple>
        <Select.Trigger>Trigger</Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup data-testid="popup">
              <Select.List data-testid="list">
                <Select.Item value="1">Item 1</Select.Item>
                <Select.Item value="2">Item 2</Select.Item>
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    const trigger = screen.getByRole('combobox');

    expect(trigger).not.toHaveAttribute('aria-controls');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');

    await user.click(trigger);

    const popup = await screen.findByTestId('popup');
    const list = await screen.findByTestId('list');
    const listbox = await screen.findByRole('listbox');

    expect(list).toBe(listbox);
    expect(list).toHaveAttribute('aria-multiselectable');
    expect(popup).toHaveAttribute('role', 'presentation');
    expect(popup).not.toHaveAttribute('aria-multiselectable');
    expect(list.id).not.toBe('');
    expect(trigger).toHaveAttribute('aria-controls', list.id);
    expect(trigger).not.toHaveAttribute('aria-controls', popup.id);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');
  });

  it.skipIf(isJSDOM)(
    'restores inline transforms and their priority after measurement',
    async () => {
      function setTransforms(node: HTMLDivElement | null) {
        if (node) {
          node.style.setProperty('transform', 'translateX(10px)', 'important');
          node.style.setProperty('scale', '0.8');
          node.style.setProperty('translate', '1px 2px');
        }
      }

      await render(
        <Select.Root open>
          <Select.Trigger style={{ position: 'fixed', top: 100 }}>Trigger</Select.Trigger>
          <Select.Portal>
            <Select.Positioner data-testid="positioner" ref={setTransforms}>
              <Select.Popup data-testid="popup" ref={setTransforms}>
                <Select.Item value="1">
                  <Select.ItemText>Item 1</Select.ItemText>
                </Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const positioner = screen.getByTestId('positioner');
      await waitFor(() => {
        expect(parseFloat(positioner.style.height)).toBeGreaterThan(0);
      });

      for (const { style } of [positioner, screen.getByTestId('popup')]) {
        expect(style.getPropertyValue('transform')).toBe('translateX(10px)');
        expect(style.getPropertyPriority('transform')).toBe('important');
        expect(style.getPropertyValue('scale')).toBe('0.8');
        expect(style.getPropertyValue('translate')).toBe('1px 2px');
      }
    },
  );

  it.skipIf(isJSDOM)('aligns the selected item near the right edge at 80% CSS zoom', async () => {
    const docEl = document.documentElement;
    const previousZoom = docEl.style.zoom;

    try {
      docEl.style.zoom = '0.8';

      await render(
        <div style={{ position: 'fixed', top: 100, right: 40 }}>
          <Select.Root open defaultValue="css-modules">
            <Select.Trigger style={{ display: 'flex', width: 160, height: 30 }}>
              <Select.Value data-testid="value" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner data-testid="positioner">
                <Select.Popup style={{ minWidth: 'var(--anchor-width)' }}>
                  <Select.Item value="css-modules">
                    <Select.ItemText data-testid="item-text">CSS Modules</Select.ItemText>
                  </Select.Item>
                  <Select.Item value="tailwind-v4">
                    <Select.ItemText>Tailwind v4</Select.ItemText>
                  </Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </div>,
      );

      const value = screen.getByTestId('value');
      const itemText = screen.getByTestId('item-text');
      await waitFor(() => {
        expect(
          Math.abs(value.getBoundingClientRect().left - itemText.getBoundingClientRect().left),
        ).toBeLessThan(1);
      });
      expect(screen.getByTestId('positioner')).toHaveAttribute('data-side', 'none');
    } finally {
      docEl.style.zoom = previousZoom;
    }
  });

  it.skipIf(isJSDOM)(
    'aligns the selected item when the popup just fits at 150% CSS zoom',
    async () => {
      const docEl = document.documentElement;
      const previousZoom = docEl.style.zoom;

      try {
        docEl.style.zoom = '1.5';
        // The list fits with 12px to spare after both 10px positioner margins.
        const margin = 10;
        const extraSpace = 12;
        const rowHeight = (docEl.clientHeight / 1.5 - 2 * margin - extraSpace) / 15;
        const rowStyle = { display: 'flex', alignItems: 'center', height: rowHeight };

        await render(
          <Select.Root open defaultValue={5}>
            <Select.Trigger
              style={{
                ...rowStyle,
                position: 'fixed',
                top: 5 * rowHeight + margin + extraSpace,
                left: 40,
              }}
            >
              <Select.Value data-testid="value" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner data-testid="positioner">
                <Select.Popup>
                  {Array.from({ length: 15 }, (_, index) => (
                    <Select.Item key={index} value={index} style={rowStyle}>
                      <Select.ItemText data-testid={`item-text-${index}`}>
                        Item {index}
                      </Select.ItemText>
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>,
        );

        const value = screen.getByTestId('value');
        const itemText = screen.getByTestId('item-text-5');
        await waitFor(() => {
          expect(Math.abs(getCenterY(value) - getCenterY(itemText))).toBeLessThan(1);
        });
        expect(screen.getByTestId('positioner')).toHaveAttribute('data-side', 'none');
      } finally {
        docEl.style.zoom = previousZoom;
      }
    },
  );

  describe.skipIf(isJSDOM)('anchored fallback at high CSS zoom', () => {
    const docEl = document.documentElement;
    const previousZoom = docEl.style.zoom;

    afterEach(() => {
      docEl.style.zoom = previousZoom;
    });

    async function openSelect({ defaultValue = 'last', overflow = 'visible' } = {}) {
      const { user } = await render(
        <Select.Root defaultValue={defaultValue}>
          <div
            data-testid="viewport"
            style={{ position: 'fixed', inset: 0, pointerEvents: 'none' }}
          />
          <Select.Trigger
            style={{ position: 'fixed', bottom: 24, right: 12, width: 90, height: 32 }}
          >
            <Select.Value />
          </Select.Trigger>
          <Select.Portal data-testid="portal" style={{ overflow }}>
            <Select.Positioner data-testid="positioner">
              <Select.Popup style={{ width: 180 }}>
                <Select.Item value="first" style={{ height: 32 }}>
                  <Select.ItemText>First</Select.ItemText>
                </Select.Item>
                <Select.Item value="last" style={{ height: 32 }}>
                  <Select.ItemText>Last</Select.ItemText>
                </Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const trigger = screen.getByRole('combobox');
      await user.click(trigger);
      const selected = await screen.findByRole('option', { selected: true });
      const positioner = screen.getByTestId('positioner');
      await waitFor(() => {
        expect(positioner).toHaveAttribute('data-side', 'top');
      });

      async function waitForAboveTrigger(item = selected) {
        const { top } = trigger.getBoundingClientRect();
        await waitFor(() => {
          expect(Math.abs(item.getBoundingClientRect().bottom - top)).toBeLessThan(1);
        });
      }

      return { user, trigger, selected, positioner, waitForAboveTrigger };
    }

    it('keeps the last item above the trigger after selecting it and reopening at 150% zoom', async () => {
      docEl.style.zoom = '1.5';
      const {
        user,
        trigger,
        selected: first,
        waitForAboveTrigger,
      } = await openSelect({ defaultValue: 'first' });
      expect(first).toHaveTextContent('First');
      await user.click(screen.getByRole('option', { name: 'Last' }));
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expect(trigger).toHaveTextContent('last');

      await user.click(trigger);
      const selected = await screen.findByRole('option', { selected: true });
      expect(selected).toHaveTextContent('Last');
      await waitForAboveTrigger(selected);
    });

    it.each([
      { name: 'increases', from: '1', to: '1.5' },
      { name: 'resets', from: '1.5', to: '1' },
    ])(
      'keeps the selected item above the bottom-right trigger when zoom $name',
      async ({ from, to }) => {
        docEl.style.zoom = from;
        const { trigger, selected, waitForAboveTrigger } = await openSelect();
        const viewport = screen.getByTestId('viewport');

        async function checkPlacement() {
          const triggerRect = trigger.getBoundingClientRect();
          await waitForAboveTrigger();
          const rect = selected.getBoundingClientRect();
          expect(rect.top).toBeGreaterThanOrEqual(0);
          expect(rect.right).toBeGreaterThan(triggerRect.left + triggerRect.width / 2);
          expect(rect.right).toBeLessThanOrEqual(viewport.getBoundingClientRect().right);
        }

        await checkPlacement();
        docEl.style.zoom = to;
        fireEvent(window, new UIEvent('resize'));
        await checkPlacement();
      },
    );

    it.skipIf(!platform.engine.webkit)(
      'uses unzoomed client rects when zoom increases without currentCSSZoom',
      async () => {
        const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'currentCSSZoom');
        if (descriptor) {
          Reflect.deleteProperty(Element.prototype, 'currentCSSZoom');
          onTestFinished(() => {
            Object.defineProperty(Element.prototype, 'currentCSSZoom', descriptor);
          });
        }
        const { trigger, selected, positioner, waitForAboveTrigger } = await openSelect();
        const zoom = 1.5;
        const width = docEl.clientWidth / zoom;
        const height = docEl.clientHeight / zoom;
        // Older WebKit exposes zoom in computed styles but leaves client rects unscaled.
        const getComputedStyle = window.getComputedStyle;
        vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
          const style = getComputedStyle(element, pseudo);
          if (element === docEl) {
            Object.defineProperty(style, 'zoom', { value: String(zoom), configurable: true });
          }
          return style;
        });
        trigger.style.right = `${docEl.clientWidth - width + 12}px`;
        trigger.style.bottom = `${docEl.clientHeight - height + 24}px`;
        fireEvent(window, new UIEvent('resize'));

        await waitForAboveTrigger();
        expect(selected.getBoundingClientRect().right).toBeLessThanOrEqual(width);
        // The default collision padding reserves 5px on each side.
        expect(parseFloat(positioner.style.getPropertyValue('--available-width'))).toBeCloseTo(
          width - 10,
        );
      },
    );

    it('keeps the selected item in view when the positioner escapes a static overflow ancestor', async () => {
      docEl.style.zoom = '1.5';
      const { selected, waitForAboveTrigger } = await openSelect({ overflow: 'hidden' });
      await waitForAboveTrigger();
      expect(selected.getBoundingClientRect().right).toBeLessThanOrEqual(
        screen.getByTestId('viewport').getBoundingClientRect().right,
      );
    });

    it('respects a portal that starts clipping while open', async () => {
      docEl.style.zoom = '1.5';
      const { trigger, selected, waitForAboveTrigger } = await openSelect();
      const portal = screen.getByTestId('portal');
      Object.assign(portal.style, {
        position: 'fixed',
        inset: 0,
        height: '200px',
        overflow: 'hidden',
      });
      trigger.style.top = '144px';
      fireEvent(window, new UIEvent('resize'));

      await waitForAboveTrigger();
      expect(selected.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        portal.getBoundingClientRect().bottom,
      );
    });
  });

  it.skipIf(isJSDOM)(
    'keeps the popup above the right-edge trigger when only the positioner is zoomed',
    async () => {
      await render(
        <Select.Root open>
          <Select.Trigger style={{ position: 'fixed', bottom: 10, right: 12, width: 90 }}>
            Trigger
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner data-testid="positioner" style={{ zoom: 1.5 }}>
              <Select.Popup style={{ width: 180 }}>
                <Select.Item value="first">First</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const positioner = screen.getByTestId('positioner');
      await waitFor(() => {
        expect(positioner).toHaveAttribute('data-side', 'top');
      });
      const trigger = screen.getByRole('combobox').getBoundingClientRect();
      expect(positioner.getBoundingClientRect().right).toBeGreaterThan(
        trigger.left + trigger.width / 2,
      );
    },
  );

  describe.skipIf(isJSDOM)('scaled select', () => {
    const scale = 0.8;

    async function renderScaledSelect(
      itemCount: number,
      { hideZoom = false, scalePositioner = false } = {},
    ) {
      const container = React.createRef<HTMLDivElement>();
      const rowStyle = { display: 'flex', alignItems: 'center', height: 32, width: 160 };

      await render(
        <div
          ref={container}
          style={{
            position: 'fixed',
            inset: 0,
            transform: scalePositioner ? undefined : `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          <Select.Root open defaultValue={2}>
            <Select.Trigger style={{ ...rowStyle, position: 'fixed', top: 160, left: 100 }}>
              <Select.Value data-testid="value" />
            </Select.Trigger>
            <Select.Portal container={container}>
              <Select.Positioner
                data-testid="positioner"
                style={
                  scalePositioner
                    ? { transform: 'scale(0.9)', transformOrigin: 'top left' }
                    : undefined
                }
                ref={hideZoom ? hideCurrentCSSZoom : undefined}
              >
                <Select.Popup data-testid="popup">
                  {Array.from({ length: itemCount }, (_, index) => (
                    <Select.Item key={index} value={index} style={rowStyle}>
                      <Select.ItemText data-testid={`item-text-${index}`}>
                        Item {index}
                      </Select.ItemText>
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </div>,
      );

      return {
        positioner: screen.getByTestId('positioner'),
        popup: screen.getByTestId('popup'),
      };
    }

    it.each([
      { name: 'container', scalePositioner: false },
      { name: 'positioner', scalePositioner: true },
    ])(
      'aligns the selected text without scrolling a short list when the $name is scaled',
      async ({ scalePositioner }) => {
        const { positioner, popup } = await renderScaledSelect(6, { scalePositioner });
        const value = screen.getByTestId('value');
        const itemText = screen.getByTestId('item-text-2');

        await waitFor(() => {
          expect(
            Math.abs(value.getBoundingClientRect().left - itemText.getBoundingClientRect().left),
          ).toBeLessThan(1);
        });
        expect(positioner).toHaveAttribute('data-side', 'none');
        expect(Math.abs(getCenterY(value) - getCenterY(itemText))).toBeLessThan(1);
        expect(popup.scrollTop).toBe(0);
      },
    );

    it.each([
      { name: 'with currentCSSZoom', hideZoom: false },
      { name: 'without currentCSSZoom', hideZoom: true },
    ])('grows the popup within its container while scrolling $name', async ({ hideZoom }) => {
      const { positioner, popup } = await renderScaledSelect(50, { hideZoom });
      await waitFor(() => {
        expect(positioner.style.bottom).toBe('0px');
      });
      expect(popup.scrollTop).toBe(0);
      const before = positioner.getBoundingClientRect();

      popup.scrollTop = 48;
      fireEvent.scroll(popup);

      const after = positioner.getBoundingClientRect();
      expect(Math.abs(after.height - before.height - 48 * scale)).toBeLessThan(1);
      expect(after.bottom).toBeCloseTo(before.bottom, 0);
      expect(popup.scrollTop).toBe(0);

      popup.scrollTop = popup.scrollHeight;
      fireEvent.scroll(popup);
      expect(positioner.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
    });
  });

  it.skipIf(isJSDOM).each([
    { name: 'at 150% CSS zoom', zoom: '1.5', transform: 'none' },
    {
      name: 'at 150% CSS zoom without currentCSSZoom',
      zoom: '1.5',
      transform: 'none',
      hideZoom: true,
    },
    { name: 'with a transformed trigger', zoom: '1', transform: 'scale(0.9)' },
    {
      name: 'with a scaled trigger and no currentCSSZoom',
      zoom: '1',
      transform: 'scale(0.8)',
      hideZoom: true,
    },
  ])(
    'aligns a tall popup and keeps it within the viewport while scrolling $name',
    async ({ zoom, transform, hideZoom }) => {
      const docEl = document.documentElement;
      const previousZoom = docEl.style.zoom;

      try {
        docEl.style.zoom = zoom;
        await render(
          <Select.Root open defaultValue="first">
            <Select.Trigger
              style={{
                position: 'fixed',
                top: 120,
                right: 40,
                width: 160,
                height: 32,
                transform,
                transformOrigin: 'top left',
              }}
            >
              First
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner
                data-testid="positioner"
                ref={hideZoom ? hideCurrentCSSZoom : undefined}
              >
                <Select.Popup data-testid="popup" style={{ width: 160 }}>
                  <Select.Item value="first">First</Select.Item>
                  <Select.Item value="second" style={{ height: '200vh' }}>
                    Second
                  </Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>,
        );

        const trigger = screen.getByRole('combobox');
        const positioner = screen.getByTestId('positioner');
        const popup = screen.getByTestId('popup');
        const triggerRect = trigger.getBoundingClientRect();
        await waitFor(() => {
          expect(Math.abs(positioner.getBoundingClientRect().left - triggerRect.left)).toBeLessThan(
            1,
          );
        });
        expect(Math.abs(positioner.getBoundingClientRect().top - triggerRect.top)).toBeLessThan(1);
        expect(positioner.getBoundingClientRect().right).toBeLessThanOrEqual(docEl.clientWidth);
        expect(positioner).toHaveAttribute('data-side', 'none');

        const initialHeight = positioner.getBoundingClientRect().height;
        popup.scrollTop = popup.scrollHeight;
        fireEvent.scroll(popup);

        await waitFor(() => {
          expect(positioner.getBoundingClientRect().height).toBeGreaterThan(initialHeight);
        });
        expect(positioner.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
      } finally {
        docEl.style.zoom = previousZoom;
      }
    },
  );

  it.skipIf(isJSDOM)(
    'paints the popup aligned with the trigger from its first frame when nothing is selected',
    async () => {
      const { user } = await render(
        <div style={{ paddingTop: 200 }}>
          <Select.Root>
            <Select.Trigger data-testid="trigger">
              <Select.Value placeholder="Pick one" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner data-testid="positioner">
                <Select.Popup>
                  <Select.Item value="a">
                    <Select.ItemText>a</Select.ItemText>
                  </Select.Item>
                  <Select.Item value="b">
                    <Select.ItemText>b</Select.ItemText>
                  </Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </div>,
      );

      const sides: Array<string | null> = [];
      let frames = 0;
      function sample() {
        const positioner = screen.queryByTestId('positioner');
        if (positioner) {
          sides.push(positioner.getAttribute('data-side'));
        }
        frames += 1;
        if (frames < 10) {
          requestAnimationFrame(sample);
        }
      }
      await user.click(screen.getByTestId('trigger'));
      requestAnimationFrame(sample);

      await waitFor(() => {
        expect(frames).toBe(10);
      });
      expect(sides.length).toBeGreaterThan(0);
      expect(sides.filter((side) => side !== 'none')).toEqual([]);
    },
  );

  it.skipIf(isJSDOM).each([{ name: 'popup' }, { name: 'positioner' }])(
    'aligns the selected item after a scale animation on the $name',
    async ({ name }) => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
      await render(
        <div style={{ paddingTop: 200, paddingLeft: 10 }}>
          <style>
            {`@keyframes select-popup-scale { from, to { transform: scale(0.5); } }
              [data-testid="${name}"] { animation: select-popup-scale 10s; }`}
          </style>
          <Select.Root open defaultValue="c">
            <Select.Trigger style={{ width: 120, height: 30 }}>
              <Select.Value data-testid="value" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner data-testid="positioner">
                <Select.Popup data-testid="popup" style={{ maxHeight: 'none' }}>
                  {['a', 'b', 'c', 'd'].map((value) => (
                    <Select.Item key={value} value={value} style={{ height: 40 }}>
                      <Select.ItemText data-testid={`item-text-${value}`}>{value}</Select.ItemText>
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </div>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('positioner')).toHaveAttribute('data-side', 'none');
      });
      const animations = screen.getByTestId(name).getAnimations();
      expect(animations).toHaveLength(1);
      animations[0].finish();

      const value = screen.getByTestId('value');
      const itemText = screen.getByTestId('item-text-c');
      expect(
        Math.abs(value.getBoundingClientRect().left - itemText.getBoundingClientRect().left),
      ).toBeLessThan(1);
      expect(Math.abs(getCenterY(value) - getCenterY(itemText))).toBeLessThan(1);
    },
  );

  it.skipIf(isJSDOM)('aligns the selected item with the trigger inline start in ltr', async () => {
    await render(
      <div
        dir="ltr"
        style={{
          marginLeft: 100,
          minHeight: 600,
          paddingTop: 96,
        }}
      >
        <DirectionProvider direction="ltr">
          <Select.Root open defaultValue="with-longer-label">
            <Select.Trigger
              style={{
                width: 160,
                display: 'flex',
                justifyContent: 'flex-start',
                paddingInlineStart: 12,
                paddingInlineEnd: 28,
              }}
            >
              <Select.Value data-testid="value">With longer label</Select.Value>
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner data-testid="positioner">
                <Select.Popup style={{ width: 180, maxHeight: 'none' }}>
                  <Select.Item value="with-longer-label">
                    <Select.ItemText
                      data-testid="item-text"
                      style={{
                        paddingInlineStart: 24,
                        paddingInlineEnd: 8,
                      }}
                    >
                      With longer label
                    </Select.ItemText>
                  </Select.Item>
                  <Select.Item value="other">
                    <Select.ItemText>Other option</Select.ItemText>
                  </Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </DirectionProvider>
      </div>,
    );

    const positioner = screen.getByTestId('positioner');
    const value = screen.getByTestId('value');
    const itemText = screen.getByTestId('item-text');

    await waitFor(() => {
      expect(positioner).toHaveAttribute('data-side', 'none');
    });
    await waitFor(() => {
      expect(
        Math.abs(value.getBoundingClientRect().left - itemText.getBoundingClientRect().left),
      ).toBeLessThan(1);
    });
  });

  it.skipIf(isJSDOM)(
    'aligns the selected item with the trigger inline start in ltr when popup padding shifts the item text',
    async () => {
      await render(
        <div
          dir="ltr"
          style={{
            marginLeft: 100,
            minHeight: 600,
            paddingTop: 96,
          }}
        >
          <DirectionProvider direction="ltr">
            <Select.Root open defaultValue="with-longer-label">
              <Select.Trigger
                style={{
                  width: 160,
                  display: 'flex',
                  justifyContent: 'flex-start',
                  paddingInlineStart: 12,
                  paddingInlineEnd: 28,
                }}
              >
                <Select.Value data-testid="value">With longer label</Select.Value>
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner data-testid="positioner">
                  <Select.Popup
                    style={{
                      width: 220,
                      maxHeight: 'none',
                      boxSizing: 'border-box',
                      border: '4px solid transparent',
                      paddingInlineStart: 20,
                      paddingInlineEnd: 12,
                    }}
                  >
                    <Select.Item value="with-longer-label">
                      <Select.ItemText
                        data-testid="item-text"
                        style={{
                          paddingInlineStart: 24,
                          paddingInlineEnd: 8,
                        }}
                      >
                        With longer label
                      </Select.ItemText>
                    </Select.Item>
                    <Select.Item value="other">
                      <Select.ItemText>Other option</Select.ItemText>
                    </Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </DirectionProvider>
        </div>,
      );

      const positioner = screen.getByTestId('positioner');
      const value = screen.getByTestId('value');
      const itemText = screen.getByTestId('item-text');

      await waitFor(() => {
        expect(positioner).toHaveAttribute('data-side', 'none');
      });
      await waitFor(() => {
        expect(
          Math.abs(value.getBoundingClientRect().left - itemText.getBoundingClientRect().left),
        ).toBeLessThan(1);
      });
    },
  );

  it.skipIf(isJSDOM)('aligns the selected item with the trigger inline end in rtl', async () => {
    await render(
      <div
        dir="rtl"
        style={{
          marginLeft: 100,
          minHeight: 600,
          paddingTop: 96,
        }}
      >
        <DirectionProvider direction="rtl">
          <Select.Root open defaultValue="with-longer-label">
            <Select.Trigger
              style={{
                width: 160,
                display: 'flex',
                justifyContent: 'flex-end',
                paddingInlineStart: 28,
                paddingInlineEnd: 12,
              }}
            >
              <Select.Value data-testid="value">With longer label</Select.Value>
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner data-testid="positioner">
                <Select.Popup style={{ width: 180, maxHeight: 'none' }}>
                  <Select.Item value="with-longer-label">
                    <Select.ItemText
                      data-testid="item-text"
                      style={{
                        paddingInlineStart: 8,
                        paddingInlineEnd: 24,
                      }}
                    >
                      With longer label
                    </Select.ItemText>
                  </Select.Item>
                  <Select.Item value="other">
                    <Select.ItemText>Other option</Select.ItemText>
                  </Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </DirectionProvider>
      </div>,
    );

    const positioner = screen.getByTestId('positioner');
    const value = screen.getByTestId('value');
    const itemText = screen.getByTestId('item-text');

    await waitFor(() => {
      expect(positioner).toHaveAttribute('data-side', 'none');
    });
    await waitFor(() => {
      expect(
        Math.abs(value.getBoundingClientRect().right - itemText.getBoundingClientRect().right),
      ).toBeLessThan(1);
    });
  });

  it.skipIf(isJSDOM)(
    'aligns the popup with the trigger inline end in rtl when no selected item text is available',
    async () => {
      await render(
        <div
          dir="rtl"
          style={{
            width: 280,
            marginLeft: 100,
            minHeight: 600,
            paddingTop: 96,
          }}
        >
          <DirectionProvider direction="rtl">
            <Select.Root open>
              <Select.Trigger
                data-testid="trigger"
                style={{
                  width: 160,
                  display: 'flex',
                  justifyContent: 'flex-end',
                  paddingInlineStart: 28,
                  paddingInlineEnd: 12,
                }}
              >
                <Select.Value placeholder="اختر لهجة" />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner data-testid="positioner">
                  <Select.Popup style={{ width: 180, maxHeight: 'none' }}>
                    <Select.Item value="with-longer-label">With longer label</Select.Item>
                    <Select.Item value="other">Other option</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </DirectionProvider>
        </div>,
      );

      const trigger = screen.getByTestId('trigger');
      const positioner = screen.getByTestId('positioner');

      await waitFor(() => {
        expect(positioner).toHaveAttribute('data-side', 'none');
      });
      await waitFor(() => {
        expect(
          Math.abs(
            trigger.getBoundingClientRect().right - positioner.getBoundingClientRect().right,
          ),
        ).toBeLessThan(1);
      });
    },
  );

  it.skipIf(isJSDOM).each([
    { name: 'undefined', top: undefined },
    { name: '0', top: 0 },
  ])('grows from the bottom after reopening with top: $name on the positioner', async ({ top }) => {
    const rowStyle = { display: 'flex', alignItems: 'center', height: 32 };
    const { user } = await render(
      <Select.Root defaultValue="first">
        <Select.Trigger style={{ ...rowStyle, position: 'fixed', top: 100, left: 40 }}>
          <Select.Value data-testid="value" />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner data-testid="positioner" style={{ top }}>
            <Select.Popup>
              <Select.List>
                <Select.Item value="first" style={rowStyle}>
                  <Select.ItemText data-testid="text">First</Select.ItemText>
                </Select.Item>
                <Select.Item value="second" style={{ height: '200vh' }}>
                  Second
                </Select.Item>
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    await user.tab();
    await user.keyboard('{Enter}');
    const positioner = screen.getByTestId('positioner');
    const value = screen.getByTestId('value');
    const text = screen.getByTestId('text');
    await waitFor(() => expect(positioner.style.bottom).toBe('0px'));
    expect(Math.abs(getCenterY(value) - getCenterY(text))).toBeLessThan(1);

    await user.keyboard('{Escape}');
    await waitFor(() => expect(positioner).toHaveAttribute('hidden'));
    await user.keyboard('{Enter}');
    await waitFor(() => expect(positioner.style.bottom).toBe('0px'));
    expect(Math.abs(getCenterY(value) - getCenterY(text))).toBeLessThan(1);

    // The popup grows until it runs out of room, then the list scrolls the remaining distance.
    const list = screen.getByRole('listbox');
    const before = positioner.getBoundingClientRect();
    const distance = 120;
    list.scrollTop = distance;
    fireEvent.scroll(list);
    const after = positioner.getBoundingClientRect();
    const growth = after.height - before.height;
    expect(Math.abs(after.bottom - before.bottom)).toBeLessThan(1);
    expect(growth).toBeGreaterThan(0);
    expect(list.scrollTop).toBeGreaterThan(0);
    expect(Math.abs(list.scrollTop + growth - distance)).toBeLessThan(1);
  });

  it.skipIf(isJSDOM)('keeps item text aligned with the trigger after reopening', async () => {
    const itemStyle: React.CSSProperties = {
      padding: '8px 16px 8px 10px',
      fontSize: 14,
      lineHeight: '16px',
    };

    const { user } = await render(
      <div style={{ marginLeft: 100, minHeight: 600, paddingTop: 96 }}>
        <Select.Root>
          <Select.Trigger
            data-testid="trigger"
            style={{
              boxSizing: 'border-box',
              width: 176,
              height: 40,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-start',
              paddingInlineStart: 14,
            }}
          >
            <Select.Value data-testid="value" placeholder="Select produce" />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner data-testid="positioner">
              <Select.Popup style={{ width: 220, maxHeight: 'none' }}>
                <Select.List style={{ paddingBlock: 4, overflowY: 'auto' }}>
                  <Select.Group>
                    <Select.GroupLabel
                      style={{
                        padding: '8px 16px 4px 30px',
                        fontSize: 11,
                        lineHeight: '16px',
                      }}
                    >
                      Fruits
                    </Select.GroupLabel>
                    <Select.Item value="apple" style={itemStyle}>
                      <Select.ItemText data-testid="first-item-text">Apple</Select.ItemText>
                    </Select.Item>
                    <Select.Item value="banana" style={itemStyle}>
                      <Select.ItemText data-testid="selected-item-text">Banana</Select.ItemText>
                    </Select.Item>
                  </Select.Group>
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </div>,
    );

    const trigger = screen.getByTestId('trigger');

    async function expectItemAligned(testId: string) {
      const value = screen.getByTestId('value');
      const itemText = screen.getByTestId(testId);

      await waitFor(() => {
        expect(screen.getByTestId('positioner')).toHaveAttribute('data-side', 'none');
      });
      await waitFor(() => {
        expect(Math.abs(getCenterY(value) - getCenterY(itemText))).toBeLessThan(1);
      });
    }

    await user.click(trigger);
    await expectItemAligned('first-item-text');

    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'false'));

    await user.click(trigger);
    await expectItemAligned('first-item-text');

    await user.click(screen.getByTestId('selected-item-text'));
    await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'false'));

    await user.click(trigger);
    await expectItemAligned('selected-item-text');
  });

  it.skipIf(isJSDOM)(
    'keeps the aligned layout when a re-render recreates the item values',
    async () => {
      const options = Array.from({ length: 60 }, (_, index) => `opt-${index}`);

      // The controlled value re-renders the items, which recreates their values.
      function Test() {
        const [value, setValue] = React.useState([{ id: 'opt-30' }]);
        return (
          <div style={{ paddingTop: 120, paddingLeft: 32 }}>
            <Select.Root
              multiple
              value={value}
              onValueChange={setValue}
              isItemEqualToValue={(item, selected) => item.id === selected.id}
              itemToStringLabel={(item: { id: string }) => item.id}
            >
              <Select.Trigger data-testid="trigger" style={{ width: 160, height: 36 }}>
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner data-testid="positioner">
                  <Select.Popup style={{ maxHeight: 'none', minHeight: 100 }}>
                    {options.map((id) => (
                      <Select.Item key={id} value={{ id }}>
                        <Select.ItemText>{id}</Select.ItemText>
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

      await user.click(screen.getByTestId('trigger'));
      const positioner = screen.getByTestId('positioner');
      await waitFor(() => {
        expect(positioner).toHaveAttribute('data-side', 'none');
      });
      await waitFor(() => {
        expect(positioner.style.height).not.toBe('');
      });
      const height = positioner.style.height;
      const option = screen.getByRole('option', { name: 'opt-30' });
      await waitFor(() => {
        expect(option).toHaveFocus();
      });

      await user.keyboard('{Enter}');
      await waitFor(() => {
        expect(option).toHaveAttribute('aria-selected', 'false');
      });

      expect(positioner.style.height).toBe(height);
    },
  );

  describe.skipIf(isJSDOM)('rtl alignment', () => {
    const RTL_FIXTURE_OPTIONS = [
      { value: 'first', label: 'الخيار الأول' },
      { value: 'selected', label: 'الخيار المحدد' },
      { value: 'third', label: 'الخيار الثالث' },
    ];

    const RTL_FIXTURE_CSS = `
      .rtlFixtureRoot {
        width: 240px;
        margin-left: 100px;
        padding-top: 96px;
        direction: rtl;
      }

      .rtlFixtureTrigger {
        box-sizing: border-box;
        display: flex;
        justify-content: flex-end;
        height: 2.5rem;
        width: 160px;
        padding-inline-start: 28px;
        padding-inline-end: 12px;
        font-size: 1rem;
        line-height: 1.5rem;
        direction: rtl;
      }

      .rtlFixturePositioner,
      .rtlFixturePopup,
      .rtlFixtureItem {
        direction: rtl;
      }

      .rtlFixturePopup {
        box-sizing: border-box;
        min-width: var(--anchor-width);
      }

      .rtlFixturePopup[data-side='none'] {
        min-width: calc(var(--anchor-width) + 1rem);
      }

      .rtlFixtureList {
        padding-block: 0.25rem;
        max-height: var(--available-height);
      }

      .rtlFixtureItem {
        box-sizing: border-box;
        padding-block: 0.5rem;
        padding-inline-start: 1rem;
        padding-inline-end: 0.625rem;
        display: grid;
        gap: 0.5rem;
        align-items: center;
        grid-template-columns: 0.75rem 1fr;
      }

      [data-side='none'] .rtlFixtureItem {
        padding-inline-start: 3rem;
      }

      .rtlFixtureIndicator {
        grid-column: 1;
      }

      .rtlFixtureText {
        grid-column: 2;
      }
    `;

    function RtlAlignmentSelect({
      defaultValue,
      anchorRef,
      anchorStyle,
    }: {
      defaultValue: string;
      anchorRef?: React.RefObject<HTMLDivElement | null>;
      anchorStyle?: React.CSSProperties;
    }) {
      const [open, setOpen] = React.useState(false);

      return (
        <div dir="rtl" className="rtlFixtureRoot" ref={anchorRef} style={anchorStyle}>
          <style>{RTL_FIXTURE_CSS}</style>
          <DirectionProvider direction="rtl">
            <Select.Root defaultValue={defaultValue} open={open} onOpenChange={setOpen}>
              <Select.Trigger className="rtlFixtureTrigger">
                <Select.Value data-testid="value">
                  {(value) =>
                    RTL_FIXTURE_OPTIONS.find((option) => option.value === value)?.label ?? 'اختر'
                  }
                </Select.Value>
              </Select.Trigger>

              <Select.Portal>
                <Select.Positioner
                  anchor={anchorRef}
                  className="rtlFixturePositioner"
                  data-testid="positioner"
                  dir="rtl"
                  sideOffset={8}
                >
                  <Select.Popup className="rtlFixturePopup" dir="rtl">
                    <Select.List className="rtlFixtureList">
                      {RTL_FIXTURE_OPTIONS.map(({ label, value }) => (
                        <Select.Item key={value} value={value} className="rtlFixtureItem">
                          <Select.ItemIndicator className="rtlFixtureIndicator">
                            ✓
                          </Select.ItemIndicator>
                          <Select.ItemText
                            className="rtlFixtureText"
                            data-testid={value === defaultValue ? 'item-text' : undefined}
                          >
                            {label}
                          </Select.ItemText>
                        </Select.Item>
                      ))}
                    </Select.List>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </DirectionProvider>
        </div>
      );
    }

    it('aligns the selected item with the trigger inline end on first open in the docs-style rtl layout', async () => {
      const { user } = await render(<RtlAlignmentSelect defaultValue="selected" />);

      await user.click(screen.getByRole('combobox'));

      const positioner = await screen.findByTestId('positioner');
      const value = screen.getByTestId('value');
      const itemText = screen.getByTestId('item-text');

      await waitFor(() => {
        expect(positioner).toHaveAttribute('data-side', 'none');
      });
      await waitFor(() => {
        expect(
          Math.abs(value.getBoundingClientRect().right - itemText.getBoundingClientRect().right),
        ).toBeLessThan(1);
      });
    });

    it('seeds anchor width from the custom anchor on first open', async () => {
      function AnchoredRtlAlignmentSelect() {
        const anchorRef = React.useRef<HTMLDivElement | null>(null);

        return (
          <RtlAlignmentSelect
            defaultValue="selected"
            anchorRef={anchorRef}
            anchorStyle={{ width: 240 }}
          />
        );
      }

      const { user } = await render(<AnchoredRtlAlignmentSelect />);

      await user.click(screen.getByRole('combobox'));

      const positioner = await screen.findByTestId('positioner');

      await waitFor(() => {
        expect(positioner).toHaveAttribute('data-side', 'none');
      });
      await waitFor(() => {
        expect(positioner.style.getPropertyValue('--anchor-width')).toBe('240px');
      });
    });
  });

  it.skipIf(isJSDOM)(
    'keeps scrolling the aligned list at browser zoom after the popup fills the available height',
    async () => {
      const docEl = document.documentElement;
      const previousZoom = docEl.style.zoom;
      const createRect = (left: number, top: number, width: number, height: number) => ({
        x: left,
        y: top,
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        toJSON: () => ({}),
      });

      try {
        docEl.style.zoom = '0.9';

        await render(
          <div style={{ paddingTop: 100, paddingLeft: 10 }}>
            <Select.Root open defaultValue="item-1">
              <Select.Trigger data-testid="trigger" style={{ width: 108, height: 30 }}>
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner data-testid="positioner">
                  <Select.Popup data-testid="popup" style={{ maxHeight: '225.538px' }}>
                    <Select.List data-testid="list">
                      <Select.Item value="item-1">Item 1</Select.Item>
                      <Select.Item value="item-2">Item 2</Select.Item>
                    </Select.List>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </div>,
        );

        const positioner = screen.getByTestId('positioner');
        const list = screen.getByTestId('list');

        await waitFor(() => {
          expect(positioner).toHaveAttribute('data-side', 'none');
        });

        let scrollTop = 0;

        Object.defineProperty(positioner, 'getBoundingClientRect', {
          value: () => createRect(10, 0, 108, 202.984375),
          configurable: true,
        });
        Object.defineProperty(list, 'scrollTop', {
          configurable: true,
          get: () => scrollTop,
          set: (value: number) => {
            scrollTop = value;
          },
        });
        Object.defineProperty(list, 'scrollHeight', {
          value: 598,
          configurable: true,
        });
        Object.defineProperty(list, 'clientHeight', {
          value: 226,
          configurable: true,
        });

        positioner.style.height = '225.538px';
        positioner.style.bottom = '0px';

        list.scrollTop = 14;
        fireEvent.scroll(list);

        await waitFor(() => {
          expect(positioner.style.height).toBe('226px');
        });
        expect(scrollTop).toBe(14);
      } finally {
        docEl.style.zoom = previousZoom;
      }
    },
  );

  it.skipIf(isJSDOM)(
    'treats short popups as top-positioned when maxScrollTop is off by 1px',
    async () => {
      const docEl = document.documentElement;
      const clientHeightDescriptor = Object.getOwnPropertyDescriptor(docEl, 'clientHeight');
      const clientWidthDescriptor = Object.getOwnPropertyDescriptor(docEl, 'clientWidth');

      const restoreDescriptor = (
        target: object,
        property: 'clientHeight' | 'clientWidth',
        descriptor: PropertyDescriptor | undefined,
      ) => {
        if (descriptor) {
          Object.defineProperty(target, property, descriptor);
        } else {
          delete (target as Record<string, unknown>)[property];
        }
      };

      const createRect = (left: number, top: number, width: number, height: number) => ({
        x: left,
        y: top,
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        toJSON: () => ({}),
      });

      try {
        Object.defineProperty(docEl, 'clientHeight', { value: 646, configurable: true });
        Object.defineProperty(docEl, 'clientWidth', { value: 300, configurable: true });

        await render(
          <Select.Root open defaultValue="1">
            <Select.Trigger
              data-testid="trigger"
              ref={(node) => {
                if (!node) {
                  return;
                }

                Object.defineProperty(node, 'offsetWidth', { value: 80, configurable: true });
                Object.defineProperty(node, 'offsetHeight', { value: 30, configurable: true });
                Object.defineProperty(node, 'getBoundingClientRect', {
                  value: () => createRect(10, 170.3793487548828, 80, 30),
                  configurable: true,
                });
              }}
            >
              Trigger
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner
                data-testid="positioner"
                ref={(node) => {
                  if (!node) {
                    return;
                  }

                  Object.defineProperty(node, 'offsetWidth', { value: 108, configurable: true });
                  Object.defineProperty(node, 'offsetHeight', { value: 64, configurable: true });
                  Object.defineProperty(node, 'getBoundingClientRect', {
                    value: () => createRect(10, 0, 108, 63.96739196777344),
                    configurable: true,
                  });
                }}
              >
                <Select.Popup
                  data-testid="popup"
                  ref={(node) => {
                    if (!node) {
                      return;
                    }

                    Object.defineProperty(node, 'scrollHeight', {
                      value: 64,
                      configurable: true,
                    });
                    Object.defineProperty(node, 'clientHeight', {
                      value: 63,
                      configurable: true,
                    });
                  }}
                >
                  <Select.Item value="1">Item 1</Select.Item>
                  <Select.Item value="2">Item 2</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>,
        );

        const positioner = screen.getByTestId('positioner');

        // Check the side and the inset styles together so they come from the same layout pass.
        await waitFor(() => {
          expect({
            side: positioner.getAttribute('data-side'),
            hasTop: positioner.style.top !== '',
            bottom: positioner.style.bottom,
          }).toEqual({ side: 'none', hasTop: true, bottom: '' });
        });
      } finally {
        restoreDescriptor(docEl, 'clientHeight', clientHeightDescriptor);
        restoreDescriptor(docEl, 'clientWidth', clientWidthDescriptor);
      }
    },
  );

  it.skipIf(isJSDOM)(
    'keeps alignItemWithTrigger active when the aligned height is fractionally below minHeight',
    async () => {
      const docEl = document.documentElement;
      const clientHeightDescriptor = Object.getOwnPropertyDescriptor(docEl, 'clientHeight');
      const clientWidthDescriptor = Object.getOwnPropertyDescriptor(docEl, 'clientWidth');

      const restoreDescriptor = (
        target: object,
        property: 'clientHeight' | 'clientWidth',
        descriptor: PropertyDescriptor | undefined,
      ) => {
        if (descriptor) {
          Object.defineProperty(target, property, descriptor);
        } else {
          delete (target as Record<string, unknown>)[property];
        }
      };

      const createRect = (left: number, top: number, width: number, height: number) => ({
        x: left,
        y: top,
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        toJSON: () => ({}),
      });

      try {
        Object.defineProperty(docEl, 'clientHeight', { value: 646, configurable: true });
        Object.defineProperty(docEl, 'clientWidth', { value: 300, configurable: true });

        await render(
          <Select.Root open defaultValue="1">
            <Select.Trigger
              data-testid="trigger"
              ref={(node) => {
                if (!node) {
                  return;
                }

                Object.defineProperty(node, 'offsetWidth', { value: 80, configurable: true });
                Object.defineProperty(node, 'offsetHeight', { value: 30, configurable: true });
                Object.defineProperty(node, 'getBoundingClientRect', {
                  value: () => createRect(10, 170.3793487548828, 80, 30),
                  configurable: true,
                });
              }}
            >
              Trigger
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner
                data-testid="positioner"
                ref={(node) => {
                  if (!node) {
                    return;
                  }

                  Object.defineProperty(node, 'offsetWidth', { value: 108, configurable: true });
                  Object.defineProperty(node, 'offsetHeight', { value: 64, configurable: true });
                  Object.defineProperty(node, 'getBoundingClientRect', {
                    value: () => createRect(10, 0, 108, 63.96739196777344),
                    configurable: true,
                  });
                }}
              >
                <Select.Popup
                  data-testid="popup"
                  style={{ minHeight: 65 }}
                  ref={(node) => {
                    if (!node) {
                      return;
                    }

                    Object.defineProperty(node, 'scrollHeight', {
                      value: 64,
                      configurable: true,
                    });
                    Object.defineProperty(node, 'clientHeight', {
                      value: 63,
                      configurable: true,
                    });
                  }}
                >
                  <Select.Item value="1">Item 1</Select.Item>
                  <Select.Item value="2">Item 2</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>,
        );

        await waitFor(() => {
          expect(screen.getByTestId('positioner')).toHaveAttribute('data-side', 'none');
        });
      } finally {
        restoreDescriptor(docEl, 'clientHeight', clientHeightDescriptor);
        restoreDescriptor(docEl, 'clientWidth', clientWidthDescriptor);
      }
    },
  );

  it('does not resize the positioner when the list scrolls before the popup is placed', async () => {
    await render(
      <Select.Root defaultValue="a">
        <Select.Trigger data-testid="trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Positioner data-testid="positioner">
          <Select.Popup>
            <Select.ScrollUpArrow keepMounted data-testid="up-arrow" />
            <Select.List
              data-testid="list"
              ref={(node) => {
                if (!node) {
                  return;
                }

                Object.defineProperty(node, 'scrollTop', { value: 100, configurable: true });
                Object.defineProperty(node, 'scrollHeight', { value: 400, configurable: true });
                Object.defineProperty(node, 'clientHeight', { value: 200, configurable: true });
              }}
            >
              <Select.Item value="a">a</Select.Item>
              <Select.Item value="b">b</Select.Item>
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Root>,
    );

    const positioner = screen.getByTestId('positioner');
    const geometryBefore = {
      height: positioner.style.height,
      top: positioner.style.top,
      bottom: positioner.style.bottom,
    };

    // A closed popup has never been measured, so a stray scroll must neither rewrite the
    // positioner geometry nor light up the scroll arrows.
    fireEvent.scroll(screen.getByTestId('list'));

    expect({
      height: positioner.style.height,
      top: positioner.style.top,
      bottom: positioner.style.bottom,
    }).toEqual(geometryBefore);
    expect(screen.getByTestId('up-arrow')).not.toHaveAttribute('data-visible');
  });

  describe.skipIf(isJSDOM)('aligned popup scroll resizing', () => {
    const docEl = document.documentElement;
    const restores: Array<() => void> = [];

    function stubProperty(target: object, property: string, value: unknown) {
      const descriptor = Object.getOwnPropertyDescriptor(target, property);
      Object.defineProperty(target, property, { value, configurable: true });
      restores.push(() => {
        if (descriptor) {
          Object.defineProperty(target, property, descriptor);
        } else {
          delete (target as Record<string, unknown>)[property];
        }
      });
    }

    function stubRect(node: HTMLElement, left: number, top: number, width: number, height: number) {
      stubProperty(node, 'getBoundingClientRect', () => ({
        x: left,
        y: top,
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        toJSON: () => ({}),
      }));
      // Floating UI derives the element scale by comparing the rect against the offset box, so
      // both have to agree or the stubbed geometry reads back as if the page were zoomed.
      stubProperty(node, 'offsetWidth', width);
      stubProperty(node, 'offsetHeight', height);
    }

    afterEach(() => {
      while (restores.length > 0) {
        restores.pop()!();
      }
    });

    /**
     * Renders an item-aligned select whose viewport and element geometry are fully stubbed, so
     * the height-on-scroll behavior is reproducible instead of depending on the runner's window.
     */
    async function renderAligned(options: {
      pinchZoomed?: boolean;
      viewportHeight: number;
      triggerTop: number;
      positionerHeight: number;
      listScrollHeight: number;
      listClientHeight: number;
      /** Vertical distance from the positioner top to the selected item's text. */
      selectedTextTop?: number;
      popupMaxHeight?: string;
      /** Use uncontrolled open state so the component can close itself. */
      uncontrolledOpen?: boolean;
    }) {
      const {
        viewportHeight,
        triggerTop,
        positionerHeight,
        listScrollHeight,
        listClientHeight,
        selectedTextTop,
        popupMaxHeight = 'none',
        uncontrolledOpen = false,
      } = options;

      if (options.pinchZoomed) {
        stubProperty(window.visualViewport!, 'scale', 1.5);
      }
      stubProperty(docEl, 'clientHeight', viewportHeight);
      stubProperty(docEl, 'clientWidth', 400);

      let listScrollTop = 0;

      await render(
        <Select.Root
          open={uncontrolledOpen ? undefined : true}
          defaultOpen={uncontrolledOpen}
          defaultValue="selected"
        >
          <Select.Trigger
            data-testid="trigger"
            ref={(node) => {
              if (node) {
                stubRect(node, 10, triggerTop, 80, 30);
              }
            }}
          >
            <Select.Value
              data-testid="value"
              ref={(node) => {
                if (node) {
                  stubRect(node, 10, triggerTop, 60, 30);
                }
              }}
            />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner
              data-testid="positioner"
              ref={(node) => {
                if (node) {
                  stubRect(node, 10, 0, 108, positionerHeight);
                }
              }}
            >
              <Select.Popup data-testid="popup" style={{ maxHeight: popupMaxHeight }}>
                <Select.List
                  data-testid="list"
                  ref={(node) => {
                    if (!node) {
                      return;
                    }

                    Object.defineProperty(node, 'scrollTop', {
                      configurable: true,
                      get: () => listScrollTop,
                      set: (value: number) => {
                        listScrollTop = value;
                      },
                    });
                    stubProperty(node, 'scrollHeight', listScrollHeight);
                    stubProperty(node, 'clientHeight', listClientHeight);
                  }}
                >
                  <Select.Item value="selected">
                    <Select.ItemText
                      data-testid="selected-text"
                      ref={(node) => {
                        if (node && selectedTextTop != null) {
                          stubRect(node, 10, selectedTextTop, 80, 30);
                        }
                      }}
                    >
                      Selected
                    </Select.ItemText>
                  </Select.Item>
                  <Select.Item value="other">
                    <Select.ItemText>Other</Select.ItemText>
                  </Select.Item>
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const positioner = screen.getByTestId('positioner');
      const list = screen.getByTestId('list');

      if (!options.pinchZoomed) {
        await waitFor(() => {
          expect(positioner).toHaveAttribute('data-side', 'none');
        });
      }

      return {
        positioner,
        list,
        getListScrollTop: () => listScrollTop,
        setListScrollTop: (value: number) => {
          listScrollTop = value;
        },
      };
    }

    it('anchors the popup to the viewport bottom when the selection sits near the list top', async () => {
      const { positioner } = await renderAligned({
        viewportHeight: 720,
        triggerTop: 300,
        positionerHeight: 200,
        listScrollHeight: 400,
        listClientHeight: 200,
      });

      await waitFor(() => {
        expect(positioner.style.bottom).toBe('0px');
      });
      expect(positioner.style.top).toBe('');
    });

    it('grows a bottom-anchored popup as the list is scrolled and re-pins it to the top', async () => {
      const { positioner, list, getListScrollTop, setListScrollTop } = await renderAligned({
        viewportHeight: 720,
        triggerTop: 300,
        positionerHeight: 200,
        listScrollHeight: 400,
        listClientHeight: 200,
      });

      await waitFor(() => {
        expect(positioner.style.bottom).toBe('0px');
      });

      setListScrollTop(100);
      fireEvent.scroll(list);

      // The scrolled distance is converted into extra popup height, and the list snaps back so
      // the newly revealed rows appear by growing rather than by scrolling.
      await waitFor(() => {
        expect(positioner.style.height).toBe('300px');
      });
      expect(getListScrollTop()).toBe(0);
    });

    it('consumes a sub-pixel overscroll into the popup height', async () => {
      const { positioner, list, getListScrollTop, setListScrollTop } = await renderAligned({
        viewportHeight: 720,
        triggerTop: 300,
        positionerHeight: 200,
        listScrollHeight: 400,
        listClientHeight: 200,
      });

      await waitFor(() => {
        expect(positioner.style.bottom).toBe('0px');
      });

      setListScrollTop(0.5);
      fireEvent.scroll(list);

      await waitFor(() => {
        expect(positioner.style.height).toBe('200.5px');
      });
      expect(getListScrollTop()).toBe(0);
    });

    it('leaves the popup height alone when the list is already at the anchored edge', async () => {
      const { positioner, list, setListScrollTop } = await renderAligned({
        viewportHeight: 720,
        triggerTop: 300,
        positionerHeight: 200,
        listScrollHeight: 400,
        listClientHeight: 200,
      });

      await waitFor(() => {
        expect(positioner.style.bottom).toBe('0px');
      });

      const heightBefore = positioner.style.height;

      setListScrollTop(0);
      fireEvent.scroll(list);

      await waitFor(() => {
        expect(positioner.style.height).toBe(heightBefore);
      });
    });

    it('grows a top-anchored popup upward and keeps the list pinned to the bottom', async () => {
      const { positioner, list, getListScrollTop, setListScrollTop } = await renderAligned({
        viewportHeight: 400,
        triggerTop: 200,
        positionerHeight: 200,
        listScrollHeight: 400,
        listClientHeight: 300,
        selectedTextTop: 300,
      });

      await waitFor(() => {
        expect(positioner.style.top).toBe('0px');
      });
      expect(positioner.style.bottom).toBe('');

      setListScrollTop(0);
      fireEvent.scroll(list);

      await waitFor(() => {
        expect(positioner.style.height).toBe('300px');
      });
      expect(getListScrollTop()).toBe(100);
    });

    it('stops growing a top-anchored popup once it fills the available height', async () => {
      const { positioner, list, setListScrollTop } = await renderAligned({
        viewportHeight: 400,
        triggerTop: 200,
        positionerHeight: 300,
        listScrollHeight: 400,
        listClientHeight: 300,
        selectedTextTop: 300,
      });

      await waitFor(() => {
        expect(positioner.style.top).toBe('0px');
      });

      setListScrollTop(0);
      fireEvent.scroll(list);

      // 300px of popup plus 100px of remaining scroll saturates the 380px of available height,
      // so it clamps instead of overshooting the viewport.
      await waitFor(() => {
        expect(positioner.style.height).toBe('380px');
      });

      // Once saturated, further scrolling must not keep resizing.
      setListScrollTop(50);
      fireEvent.scroll(list);

      await waitFor(() => {
        expect(positioner.style.height).toBe('380px');
      });
    });

    it('pins a top-anchored popup that already fills the viewport to the end of the list', async () => {
      const { positioner, list, getListScrollTop, setListScrollTop } = await renderAligned({
        viewportHeight: 400,
        triggerTop: 200,
        positionerHeight: 380,
        listScrollHeight: 400,
        listClientHeight: 300,
        selectedTextTop: 300,
      });

      // A popup at least as tall as the usable viewport is flush with its top edge.
      await waitFor(() => {
        expect(positioner.style.top).toBe('0px');
      });

      const heightBefore = positioner.style.height;

      setListScrollTop(100);
      fireEvent.scroll(list);

      await waitFor(() => {
        expect(getListScrollTop()).toBe(100);
      });
      expect(positioner.style.height).toBe(heightBefore);

      // Having reached its maximum, the popup stops taking over scrolling entirely: a later
      // sub-pixel scroll is left to the list instead of being snapped back to the edge.
      setListScrollTop(99.5);
      fireEvent.scroll(list);

      await waitFor(() => {
        expect(positioner.style.height).toBe(heightBefore);
      });
      expect(getListScrollTop()).toBe(99.5);
    });

    it('stops resizing once a max-height constrained popup is fully grown', async () => {
      const { positioner, list, setListScrollTop } = await renderAligned({
        viewportHeight: 720,
        triggerTop: 300,
        positionerHeight: 200,
        listScrollHeight: 400,
        listClientHeight: 200,
        popupMaxHeight: '100px',
      });

      await waitFor(() => {
        expect(positioner.style.bottom).toBe('0px');
      });

      const heightBefore = positioner.style.height;

      setListScrollTop(100);
      fireEvent.scroll(list);

      await waitFor(() => {
        expect(positioner.style.height).toBe(heightBefore);
      });
    });

    it('treats a zero max-height as unconstrained rather than collapsing the popup', async () => {
      const { positioner, list, setListScrollTop } = await renderAligned({
        viewportHeight: 720,
        triggerTop: 300,
        positionerHeight: 200,
        listScrollHeight: 400,
        listClientHeight: 200,
        popupMaxHeight: '0px',
      });

      await waitFor(() => {
        expect(positioner.style.bottom).toBe('0px');
      });

      setListScrollTop(100);
      fireEvent.scroll(list);

      // `max-height: 0` is treated as unset, matching the margin/min-height fallbacks, so the
      // popup still grows by the scrolled distance instead of clamping to nothing.
      await waitFor(() => {
        expect(positioner.style.height).toBe('300px');
      });
    });

    it('centers the transform origin when the positioner has no measurable height', async () => {
      const { positioner } = await renderAligned({
        viewportHeight: 720,
        triggerTop: 300,
        positionerHeight: 0,
        listScrollHeight: 400,
        listClientHeight: 200,
        selectedTextTop: 100,
      });

      await waitFor(() => {
        expect(positioner.style.bottom).toBe('0px');
      });

      expect(screen.getByTestId('popup').style.getPropertyValue('--transform-origin')).toBe(
        '50% 50%',
      );
    });

    it('never applies a non-positive height when the viewport collapses below the margins', async () => {
      const { positioner, list, setListScrollTop } = await renderAligned({
        viewportHeight: 720,
        triggerTop: 300,
        positionerHeight: 200,
        listScrollHeight: 400,
        listClientHeight: 200,
      });

      await waitFor(() => {
        expect(positioner.style.bottom).toBe('0px');
      });

      const heightBefore = positioner.style.height;

      // The viewport shrinks to less than the popup's own margins after placement.
      stubProperty(docEl, 'clientHeight', 20);

      setListScrollTop(100);
      fireEvent.scroll(list);

      await waitFor(() => {
        expect(positioner.style.height).toBe(heightBefore);
      });
    });

    it('falls back to popup alignment only in WebKit when pinch-zoomed', async () => {
      const { positioner } = await renderAligned({
        pinchZoomed: true,
        viewportHeight: 720,
        triggerTop: 300,
        positionerHeight: 200,
        listScrollHeight: 400,
        listClientHeight: 200,
      });

      await waitFor(() => {
        expect(positioner).toHaveAttribute('data-side', platform.engine.webkit ? 'bottom' : 'none');
      });
    });

    it('ignores scroll events bubbling to the popup while a Select.List owns scrolling', async () => {
      const { positioner, list, setListScrollTop } = await renderAligned({
        viewportHeight: 720,
        triggerTop: 300,
        positionerHeight: 200,
        listScrollHeight: 400,
        listClientHeight: 200,
      });

      await waitFor(() => {
        expect(positioner.style.bottom).toBe('0px');
      });

      const heightBefore = positioner.style.height;

      // Give the popup its own (different) scroll geometry so handling it would be detectable.
      const popup = screen.getByTestId('popup');
      Object.defineProperty(popup, 'scrollTop', { value: 50, configurable: true });
      Object.defineProperty(popup, 'scrollHeight', { value: 400, configurable: true });
      Object.defineProperty(popup, 'clientHeight', { value: 200, configurable: true });

      setListScrollTop(100);
      // The list, not the popup, is the scroll container here. Handling the bubbled event on the
      // popup as well would resize using the wrong element's offsets.
      fireEvent.scroll(popup);

      await waitFor(() => {
        expect(positioner.style.height).toBe(heightBefore);
      });

      fireEvent.scroll(list);

      await waitFor(() => {
        expect(positioner.style.height).toBe('300px');
      });
    });

    it('grows the popup when it is itself the scroll container', async () => {
      stubProperty(docEl, 'clientHeight', 720);
      stubProperty(docEl, 'clientWidth', 400);

      let popupScrollTop = 0;

      await render(
        <Select.Root open defaultValue="selected">
          <Select.Trigger
            data-testid="trigger"
            ref={(node) => {
              if (node) {
                stubRect(node, 10, 300, 80, 30);
              }
            }}
          >
            <Select.Value
              ref={(node) => {
                if (node) {
                  stubRect(node, 10, 300, 60, 30);
                }
              }}
            />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner
              data-testid="positioner"
              ref={(node) => {
                if (node) {
                  stubRect(node, 10, 0, 108, 200);
                }
              }}
            >
              <Select.Popup
                data-testid="popup"
                style={{ maxHeight: 'none' }}
                ref={(node) => {
                  if (!node) {
                    return;
                  }

                  Object.defineProperty(node, 'scrollTop', {
                    configurable: true,
                    get: () => popupScrollTop,
                    set: (value: number) => {
                      popupScrollTop = value;
                    },
                  });
                  stubProperty(node, 'scrollHeight', 400);
                  stubProperty(node, 'clientHeight', 200);
                }}
              >
                <Select.Item value="selected">
                  <Select.ItemText>Selected</Select.ItemText>
                </Select.Item>
                <Select.Item value="other">
                  <Select.ItemText>Other</Select.ItemText>
                </Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const positioner = screen.getByTestId('positioner');
      const popup = screen.getByTestId('popup');

      await waitFor(() => {
        expect(positioner.style.bottom).toBe('0px');
      });

      popupScrollTop = 100;
      fireEvent.scroll(popup);

      await waitFor(() => {
        expect(positioner.style.height).toBe('300px');
      });
      expect(popupScrollTop).toBe(0);
    });

    it('closes the aligned popup when the window is resized', async () => {
      const { positioner } = await renderAligned({
        viewportHeight: 720,
        triggerTop: 300,
        positionerHeight: 200,
        listScrollHeight: 400,
        listClientHeight: 200,
        uncontrolledOpen: true,
      });

      await waitFor(() => {
        expect(positioner.style.bottom).toBe('0px');
      });

      // The aligned geometry is measured once, so a resize invalidates it entirely.
      fireEvent(window, new UIEvent('resize'));

      await waitFor(() => {
        expect(screen.queryByRole('listbox')).toBe(null);
      });
    });
  });

  it('passes the keyboard close type of an item press to a finalFocus function', async () => {
    const finalFocus = vi.fn(() => true);

    const { user } = await render(
      <Select.Root>
        <Select.Trigger data-testid="trigger">Open</Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup finalFocus={finalFocus}>
              <Select.Item value="a">a</Select.Item>
              <Select.Item value="b">b</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    const trigger = screen.getByTestId('trigger');
    await act(async () => {
      trigger.focus();
    });
    await user.keyboard('{ArrowDown}');
    await screen.findByRole('listbox');
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'a' })).toHaveFocus();
    });
    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });
    expect(finalFocus).toHaveBeenLastCalledWith('keyboard');
  });

  popupFocusConformanceTests({
    render,
    initialFocus: false,
    restoreFocus: 'tabbable',
    triggerRole: 'combobox',
    alwaysMounted: true,
    createComponent: ({ children, finalFocus, open, onOpenChange, 'data-testid': testId }) => (
      <Select.Root open={open} onOpenChange={onOpenChange}>
        <Select.Trigger>Open</Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup data-testid={testId} finalFocus={finalFocus}>
              {children}
              <Select.Item value="close">Close</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    ),
  });

  describe('data-instant', () => {
    // Records the `instant` state the popup renders with as it closes.
    let closingInstants: Array<string | undefined> = [];
    function recordClosingInstant(state: Select.Popup.State) {
      if (!state.open) {
        closingInstants.push(state.instant);
      }
      return undefined;
    }

    function TestSelect() {
      return (
        <Select.Root>
          <Select.Trigger data-testid="trigger">
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner data-testid="positioner" alignItemWithTrigger={false}>
              <Select.Popup data-testid="popup" className={recordClosingInstant}>
                <Select.Item value="a">a</Select.Item>
                <Select.Item value="b">b</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      );
    }

    async function openWithMouse(user: Awaited<ReturnType<typeof render>>['user']) {
      await user.click(screen.getByTestId('trigger'));
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveFocus();
      });
      expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
      expect(screen.getByTestId('popup')).not.toHaveAttribute('data-instant');
    }

    it('is "dismiss" when Escape closes the popup', async () => {
      const { user } = await render(<TestSelect />);
      await openWithMouse(user);

      closingInstants = [];
      await user.keyboard('{Escape}');

      expect(screen.getByTestId('popup')).not.toHaveAttribute('data-open');
      expect(closingInstants[0]).toBe('dismiss');
    });

    it('is "click" on the popup and the positioner when a keyboard press on the trigger opens the popup', async () => {
      const { user } = await render(<TestSelect />);

      await act(async () => {
        screen.getByTestId('trigger').focus();
      });
      await user.keyboard('{Enter}');

      expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
      expect(screen.getByTestId('popup')).toHaveAttribute('data-instant', 'click');
      expect(screen.getByTestId('positioner')).toHaveAttribute('data-instant', 'click');
    });

    it('is "click" on the popup and the positioner when an arrow key opens the popup', async () => {
      const { user } = await render(<TestSelect />);

      await act(async () => {
        screen.getByTestId('trigger').focus();
      });
      await user.keyboard('{ArrowDown}');

      expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
      expect(screen.getByTestId('popup')).toHaveAttribute('data-instant', 'click');
      expect(screen.getByTestId('positioner')).toHaveAttribute('data-instant', 'click');
    });

    it('is "click" when a keyboard press on an item closes the popup', async () => {
      const { user } = await render(<TestSelect />);
      await openWithMouse(user);
      await user.keyboard('{ArrowDown}');
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'a' })).toHaveFocus();
      });

      closingInstants = [];
      await user.keyboard('{Enter}');

      expect(screen.getByTestId('trigger')).toHaveTextContent('a');
      expect(screen.getByTestId('popup')).not.toHaveAttribute('data-open');
      expect(closingInstants[0]).toBe('click');
    });

    it('is absent when a mouse press on an item closes the popup', async () => {
      const { user } = await render(<TestSelect />);
      await openWithMouse(user);

      closingInstants = [];
      await user.click(screen.getByRole('option', { name: 'a' }));

      expect(screen.getByTestId('trigger')).toHaveTextContent('a');
      expect(screen.getByTestId('popup')).not.toHaveAttribute('data-open');
      expect(closingInstants).not.toHaveLength(0);
      expect(closingInstants[0]).toBe(undefined);
    });

    it('is absent when a drag from the trigger releases on an item', async () => {
      await render(<TestSelect />);

      fireEvent.mouseDown(screen.getByTestId('trigger'));
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
      });

      const option = screen.getByRole('option', { name: 'a' });
      fireEvent.pointerEnter(option, { pointerType: 'mouse' });
      for (let i = 0; i < 4; i += 1) {
        fireEvent.pointerMove(option, { pointerType: 'mouse', buttons: 1, movementY: 2 });
      }
      await act(async () => {
        await wait(100);
      });
      closingInstants = [];
      fireEvent.mouseUp(option);

      await waitFor(() => {
        expect(screen.getByTestId('trigger')).toHaveTextContent('a');
      });
      expect(screen.getByTestId('popup')).not.toHaveAttribute('data-open');
      expect(closingInstants).not.toHaveLength(0);
      expect(closingInstants[0]).toBe(undefined);
    });

    it('is removed when a controlled `open` reopens the popup after a dismissal', async () => {
      function ControlledSelect() {
        const [open, setOpen] = React.useState(false);
        return (
          <React.Fragment>
            <button onClick={() => setOpen(true)}>Open externally</button>
            <Select.Root open={open} onOpenChange={setOpen}>
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner alignItemWithTrigger={false}>
                  <Select.Popup data-testid="popup">
                    <Select.Item value="a">a</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </React.Fragment>
        );
      }
      const { user } = await render(<ControlledSelect />);
      await openWithMouse(user);
      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toBeInaccessible();
      });

      await user.click(screen.getByRole('button', { name: 'Open externally' }));

      expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
      expect(screen.getByTestId('popup')).not.toHaveAttribute('data-instant');
    });

    // With animations disabled the popup unmounts in the commit that receives a closing prop, so
    // these run a long exit animation and read the attribute while the popup animates out.
    describe.skipIf(isJSDOM)('controlled `open` prop', () => {
      const style = `
        @keyframes select-controlled-exit {
          to {
            opacity: 0;
          }
        }

        .select-controlled-exit[data-ending-style] {
          animation: select-controlled-exit 10s linear;
        }
      `;

      function ControlledSelect(props: { setOpenRef: React.Ref<(open: boolean) => void> }) {
        const [open, setOpen] = React.useState(false);
        React.useImperativeHandle(props.setOpenRef, () => setOpen, []);
        return (
          <React.Fragment>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: style }} />
            <Select.Root open={open} onOpenChange={setOpen}>
              <Select.Trigger data-testid="trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner alignItemWithTrigger={false}>
                  <Select.Popup data-testid="popup" className="select-controlled-exit">
                    <Select.Item value="a">a</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </React.Fragment>
        );
      }

      async function renderControlled() {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

        const setOpenRef = React.createRef<(open: boolean) => void>();
        const { user } = await render(<ControlledSelect setOpenRef={setOpenRef} />);
        const setOpen = async (open: boolean) => {
          await act(async () => {
            setOpenRef.current?.(open);
          });
        };
        return { user, setOpen };
      }

      async function openWithKeyboard(user: Awaited<ReturnType<typeof render>>['user']) {
        await act(async () => {
          screen.getByTestId('trigger').focus();
        });
        await user.keyboard('{Enter}');
        await waitFor(() => {
          expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
        });
      }

      it('stays "dismiss" when the parent accepts an Escape close', async () => {
        const { user } = await renderControlled();
        await openWithKeyboard(user);

        await user.keyboard('{Escape}');

        await waitFor(() => {
          expect(screen.getByTestId('popup')).toHaveAttribute('data-ending-style');
        });
        expect(screen.getByTestId('popup')).toHaveAttribute('data-instant', 'dismiss');
      });

      it('is removed when the prop closes a popup that a keyboard press opened', async () => {
        const { user, setOpen } = await renderControlled();
        await openWithKeyboard(user);
        expect(screen.getByTestId('popup')).toHaveAttribute('data-instant', 'click');

        await setOpen(false);

        await waitFor(() => {
          expect(screen.getByTestId('popup')).toHaveAttribute('data-ending-style');
        });
        expect(screen.getByTestId('popup')).not.toHaveAttribute('data-instant');
      });

      it('is removed when the prop reopens the popup during a dismissal', async () => {
        const { user, setOpen } = await renderControlled();
        await openWithKeyboard(user);
        await user.keyboard('{Escape}');
        await waitFor(() => {
          expect(screen.getByTestId('popup')).toHaveAttribute('data-ending-style');
        });

        await setOpen(true);

        await waitFor(() => {
          expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
        });
        expect(screen.getByTestId('popup')).not.toHaveAttribute('data-instant');
      });
    });
  });

  describe.skipIf(isJSDOM)('tabbing during the exit animation', () => {
    beforeEach(() => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
    });

    it('moves focus out of the closing popup when tabbing backward', async () => {
      const style = `
        .popup[data-ending-style] {
          animation: fade-out 200ms forwards;
        }

        @keyframes fade-out {
          to {
            opacity: 0;
          }
        }
      `;

      const { user } = await render(
        <div>
          {/* eslint-disable-next-line react/no-danger */}
          <style dangerouslySetInnerHTML={{ __html: style }} />
          <button type="button" data-testid="before">
            Before
          </button>
          <Select.Root defaultValue="a">
            <Select.Trigger data-testid="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup data-testid="popup" className="popup">
                  <Select.Item value="a">a</Select.Item>
                  <Select.Item value="b">b</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
          <button type="button" data-testid="after">
            After
          </button>
        </div>,
      );

      const trigger = screen.getByTestId('trigger');
      await act(async () => {
        trigger.focus();
      });
      await user.keyboard('{Enter}');
      await waitFor(() => {
        expect(screen.getByRole('option', { name: 'a' })).toHaveFocus();
      });

      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveAttribute('data-ending-style');
      });

      await user.tab({ shift: true });

      expect(trigger).toHaveFocus();
      // The select popup stays mounted (hidden) after closing so closed-trigger typeahead
      // keeps working; assert it becomes inaccessible instead of unmounting.
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toBeInaccessible();
      });
      expect(trigger).toHaveFocus();
    });
  });
});
