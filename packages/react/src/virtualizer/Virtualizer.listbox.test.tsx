import * as React from 'react';
import { expect, vi, describe, it } from 'vitest';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';
import type { ListboxItemGroup } from '@base-ui/react/listbox';
import { Virtualizer } from '@base-ui/react/virtualizer';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, describeConformance, isJSDOM } from '#test-utils';

interface Track {
  id: number;
  title: string;
  albumId: string;
}

const ITEM_HEIGHT = 20;
const VIEWPORT_HEIGHT = 110;
const TRACKS: Track[] = Array.from({ length: 1000 }, (_, id) => ({
  id,
  title: `Track ${id}`,
  albumId: `album ${Math.floor(id / 10)}`,
}));

function getTrackKey(track: Track) {
  return track.id;
}

function createTracks(tracks: readonly Track[] = TRACKS) {
  return Listbox.createItems(tracks, {
    getValue: (track) => track.id,
    getLabel: (track) => track.title,
  });
}

const FLAT_ITEMS = createTracks();
const GROUPED_ITEMS = FLAT_ITEMS.groupBy((track) => track.albumId);

function TrackList(
  props: Omit<Listbox.Root.Props<number, boolean | 'opt-in'>, 'items' | 'children'> & {
    items?: Listbox.Root.Props<number>['items'];
    virtualizerProps?: Partial<Virtualizer.Props<Track>>;
    getHeight?: (track: Track) => number;
    renderGroupHeader?: (group: ListboxItemGroup<Track, string>) => React.ReactElement;
  },
) {
  const {
    items = FLAT_ITEMS,
    virtualizerProps,
    getHeight = () => ITEM_HEIGHT,
    renderGroupHeader,
    ...rootProps
  } = props;

  return (
    <div>
      <input aria-label="Before" />
      <Listbox.Root {...rootProps} items={items as any}>
        <Listbox.List aria-label="Tracks">
          <Virtualizer<Track>
            data-testid="scroller"
            estimatedItemHeight={ITEM_HEIGHT}
            getItemKey={getTrackKey}
            getGroupKey={(group: ListboxItemGroup<Track, string>) => group.key}
            renderGroupHeader={renderGroupHeader}
            style={{ height: VIEWPORT_HEIGHT, width: 200 }}
            {...virtualizerProps}
          >
            {(track) => (
              <Listbox.Item value={track.id} style={{ height: getHeight(track) }}>
                {track.title}
              </Listbox.Item>
            )}
          </Virtualizer>
        </Listbox.List>
      </Listbox.Root>
      <input aria-label="After" />
    </div>
  );
}

function renderAlbumHeader(group: ListboxItemGroup<Track, string>) {
  return <Listbox.GroupLabel style={{ height: ITEM_HEIGHT }}>{group.key}</Listbox.GroupLabel>;
}

function getOption(id: number) {
  return screen.getByRole('option', { name: `Track ${id}` });
}

function queryOption(id: number) {
  return screen.queryByRole('option', { name: `Track ${id}` });
}

function getScroller() {
  return screen.getByTestId('scroller');
}

/** Whether the whole item is inside the scroll container, rather than only rendered. */
function isInView(element: HTMLElement) {
  const viewport = getScroller().getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  return (
    rect.top >= viewport.top - 1 && rect.bottom <= viewport.bottom + 1 && rect.left >= viewport.left
  );
}

async function expectFocusedInView(id: number) {
  await waitFor(() => expect(getOption(id)).toHaveFocus());
  await waitFor(() => expect(isInView(getOption(id))).toBe(true));
}

/** Waits until the virtualizer has finished with a scroll and the list rests where it is. */
async function settle() {
  await act(
    () =>
      new Promise((resolve) => {
        setTimeout(resolve, 200);
      }),
  );
}

async function scrollAwayTo(scrollTop: number) {
  // A scroll that the virtualizer hasn't finished would move the list back.
  await settle();
  fireEvent.wheel(getScroller());
  await act(async () => {
    getScroller().scrollTop = scrollTop;
  });
  await settle();
  expect(getScroller().scrollTop).toBe(scrollTop);
}

describe('<Virtualizer /> in Listbox', () => {
  const { render } = createRenderer();

  describeConformance(
    <Virtualizer<string>>{(item) => <Listbox.Item value={item}>{item}</Listbox.Item>}</Virtualizer>,
    () => ({
      refInstanceof: window.HTMLDivElement,
      render(node) {
        return render(
          <Listbox.Root items={['one']}>
            <Listbox.List>{node}</Listbox.List>
          </Listbox.Root>,
        );
      },
    }),
  );

  describe('warnings', () => {
    async function collectWarnings(node: React.ReactElement<any>) {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await render(node);
      return warnSpy.mock.calls.map(([message]) => String(message)).join('\n');
    }

    it('does not warn about a supported list', async () => {
      const warnings = await collectWarnings(
        <TrackList items={GROUPED_ITEMS as any} renderGroupHeader={renderAlbumHeader} />,
      );

      expect(warnings).toBe('');
    });

    it('warns when the root has no `items`', async () => {
      const warnings = await collectWarnings(
        <Listbox.Root>
          <Listbox.List>
            <Virtualizer<string>>
              {(item) => <Listbox.Item value={item}>{item}</Listbox.Item>}
            </Virtualizer>
          </Listbox.List>
        </Listbox.Root>,
      );

      expect(warnings).toContain('requires the `items` prop on <Listbox.Root>');
    });

    it('warns about a horizontal listbox', async () => {
      const warnings = await collectWarnings(<TrackList orientation="horizontal" />);

      expect(warnings).toContain(
        'does not support a <Listbox.Root> with `orientation="horizontal"`',
      );
    });

    it('warns about an `activeIndex`, which the list ignores', async () => {
      const warnings = await collectWarnings(<TrackList virtualizerProps={{ activeIndex: 0 }} />);

      expect(warnings).toContain('ignores the `activeIndex` prop inside <Listbox.List>');
    });

    it('warns about items rendered alongside the virtualizer', async () => {
      const warnings = await collectWarnings(
        <Listbox.Root items={['a', 'b']}>
          <Listbox.List>
            <Listbox.Item value="a">a</Listbox.Item>
            <Virtualizer<string>>
              {(item) => <Listbox.Item value={item}>{item}</Listbox.Item>}
            </Virtualizer>
          </Listbox.List>
        </Listbox.Root>,
      );

      expect(warnings).toContain('<Listbox.List> must not render static <Listbox.Item> elements');
    });

    it('warns about a group part rendered as a group header', async () => {
      const warnings = await collectWarnings(
        <TrackList
          items={GROUPED_ITEMS as any}
          renderGroupHeader={(group) => (
            <Listbox.Group>
              <Listbox.GroupLabel>{group.key}</Listbox.GroupLabel>
            </Listbox.Group>
          )}
        />,
      );

      expect(warnings).toContain('<Listbox.Group> was rendered inside <Virtualizer>');
    });

    it('warns about a group label with its own `id`', async () => {
      const warnings = await collectWarnings(
        <TrackList
          items={GROUPED_ITEMS as any}
          renderGroupHeader={(group) => (
            <Listbox.GroupLabel id="custom">{group.key}</Listbox.GroupLabel>
          )}
        />,
      );

      expect(warnings).toContain('<Listbox.GroupLabel> received an `id` prop that conflicts');
    });
  });

  it('keeps the items of a listbox nested in an item out of the outer collection', async () => {
    await render(
      <Listbox.Root items={['outer']}>
        <Listbox.List>
          <Virtualizer<string>>
            {(item) => (
              <Listbox.Item value={item}>
                <Listbox.Root>
                  <Listbox.List>
                    <Listbox.Item value="inner" data-testid="inner" />
                  </Listbox.List>
                </Listbox.Root>
              </Listbox.Item>
            )}
          </Virtualizer>
        </Listbox.List>
      </Listbox.Root>,
    );

    expect(screen.getAllByRole('option')[0]).toHaveAttribute('data-index', '0');
    expect(screen.getByTestId('inner')).not.toHaveAttribute('data-index');
  });

  describe.skipIf(isJSDOM)('in a browser', () => {
    it('renders only some of the items, with their position among all of them', async () => {
      await render(<TrackList />);

      expect(screen.getAllByRole('option').length).toBeLessThan(50);
      expect(getOption(3)).toHaveAttribute('aria-posinset', '4');
      expect(getOption(3)).toHaveAttribute('aria-setsize', '1000');
    });

    it('moves focus one item at a time past the rendered ones, keeping it in view', async () => {
      const { user } = await render(<TrackList />);
      expect(queryOption(40)).toBe(null);
      await act(async () => getOption(0).focus());

      for (let id = 1; id <= 40; id += 1) {
        // eslint-disable-next-line no-await-in-loop
        await user.keyboard('{ArrowDown}');
        // eslint-disable-next-line no-await-in-loop
        await expectFocusedInView(id);
      }
    });

    it('moves focus to the last item with End and back to the first with Home', async () => {
      const { user } = await render(<TrackList />);
      await act(async () => getOption(0).focus());

      await user.keyboard('{End}');
      await expectFocusedInView(999);
      await user.keyboard('{Home}');
      await expectFocusedInView(0);
    });

    it('moves focus by 10 items with PageDown and PageUp past the rendered ones', async () => {
      const { user } = await render(<TrackList />);
      expect(queryOption(40)).toBe(null);
      await act(async () => getOption(0).focus());

      for (const id of [10, 20, 30, 40]) {
        // eslint-disable-next-line no-await-in-loop
        await user.keyboard('{PageDown}');
        // eslint-disable-next-line no-await-in-loop
        await expectFocusedInView(id);
      }
      await user.keyboard('{PageUp}');
      await expectFocusedInView(30);
    });

    it('moves focus to an item far away whose height and the ones before it differ from the estimate', async () => {
      const { user } = await render(
        <TrackList getHeight={(track) => (track.id % 3 === 0 ? 70 : 35)} />,
      );
      await act(async () => getOption(0).focus());

      await user.keyboard('track 500');
      await expectFocusedInView(500);
      await settle();

      expect(isInView(getOption(500))).toBe(true);
    });

    it('does not scroll through the item element', async () => {
      const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView');
      const { user } = await render(<TrackList />);
      await act(async () => getOption(0).focus());

      await user.keyboard('{End}');
      await expectFocusedInView(999);
      await user.keyboard('{ArrowUp}');
      await expectFocusedInView(998);

      expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('scrolls to the item element when the virtualizer is disabled', async () => {
      const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView');
      const items = createTracks(TRACKS.slice(0, 50));
      const { user } = await render(
        <TrackList items={items as any} virtualizerProps={{ enabled: false }} />,
      );
      await act(async () => getOption(0).focus());

      await user.keyboard('{End}');
      await expectFocusedInView(49);

      expect(scrollIntoView).toHaveBeenCalled();
    });

    describe('when the user scrolls away from the focused item', () => {
      it('keeps focus on the item and leaves the list where it is', async () => {
        await render(<TrackList />);
        const item = getOption(2);
        await act(async () => item.focus());

        await scrollAwayTo(5000);

        expect(getOption(2)).toBe(item);
        expect(item).toHaveFocus();
        expect(item).toHaveAttribute('tabindex', '0');
        expect(screen.getByRole('listbox')).toHaveAttribute('tabindex', '-1');
        expect(isInView(item)).toBe(false);
      });

      it('continues from the item with the arrow keys', async () => {
        const { user } = await render(<TrackList />);
        await act(async () => getOption(2).focus());
        await scrollAwayTo(5000);

        await user.keyboard('{ArrowDown}');

        await expectFocusedInView(3);
      });

      it('returns to the item when navigation stays on it', async () => {
        const { user } = await render(<TrackList />);
        await act(async () => getOption(0).focus());
        await scrollAwayTo(5000);

        await user.keyboard('{Home}');

        await expectFocusedInView(0);
      });

      it('returns to the item that Space presses', async () => {
        const handleValueChange = vi.fn();
        const { user } = await render(<TrackList onValueChange={handleValueChange} />);
        await act(async () => getOption(2).focus());
        await scrollAwayTo(5000);

        await user.keyboard(' ');

        await expectFocusedInView(2);
        expect(handleValueChange).toHaveBeenCalledTimes(1);
        expect(handleValueChange.mock.calls[0][0]).toBe(2);
      });

      it('stays where it is when the window loses focus and gets it back', async () => {
        await render(<TrackList />);
        const item = getOption(2);
        await act(async () => item.focus());
        await scrollAwayTo(5000);

        // The document keeps its focused element while the window doesn't have focus.
        fireEvent.blur(item);
        await settle();
        expect(item).not.toHaveAttribute('data-highlighted');
        expect(getOption(2)).toBe(item);

        fireEvent.focus(item);
        await settle();

        expect(item).toHaveFocus();
        expect(item).toHaveAttribute('data-highlighted');
        expect(getScroller().scrollTop).toBe(5000);
      });

      it('stops rendering the item once focus leaves the list', async () => {
        await render(<TrackList />);
        await act(async () => getOption(2).focus());
        await scrollAwayTo(5000);
        expect(queryOption(2)).not.toBe(null);

        await act(async () => screen.getByRole('textbox', { name: 'After' }).focus());

        await waitFor(() => expect(queryOption(2)).toBe(null));
        // The tab stop is back on the first item, which isn't rendered either.
        expect(queryOption(0)).toBe(null);
        expect(screen.getByRole('listbox')).toHaveAttribute('tabindex', '0');
        expect(getScroller().scrollTop).toBe(5000);
      });

      it('moves focus to the next item when the item is removed', async () => {
        const { setProps } = await render(<TrackList />);
        await act(async () => getOption(2).focus());
        await scrollAwayTo(5000);

        await setProps({ items: createTracks(TRACKS.filter((track) => track.id !== 2)) });

        await expectFocusedInView(3);
      });
    });

    it('moves focus from outside to the selected item, wherever the list is scrolled to', async () => {
      const { user } = await render(<TrackList defaultValue={500} />);
      expect(queryOption(500)).toBe(null);
      expect(getScroller().scrollTop).toBe(0);

      screen.getByRole('textbox', { name: 'Before' }).focus();
      await user.tab();
      await expectFocusedInView(500);

      await user.tab();
      expect(screen.getByRole('textbox', { name: 'After' })).toHaveFocus();
      await scrollAwayTo(0);
      await user.tab({ shift: true });

      await expectFocusedInView(500);
    });

    it('moves focus to the selected item when Shift+Tab reaches the list after it', async () => {
      const { userEvent: browserUser } = await import('vitest/browser');
      await render(<TrackList defaultValue={500} />);
      expect(queryOption(500)).toBe(null);

      await act(async () => screen.getByRole('textbox', { name: 'After' }).focus());
      await act(() => browserUser.keyboard('{Shift>}{Tab}{/Shift}'));
      await expectFocusedInView(500);
      await act(() => browserUser.keyboard('{Shift>}{Tab}{/Shift}'));

      expect(screen.getByRole('textbox', { name: 'Before' })).toHaveFocus();
    });

    it('lets Tab move past a disabled list', async () => {
      const { userEvent: browserUser } = await import('vitest/browser');
      await render(<TrackList disabled />);
      expect(getScroller().scrollHeight).toBeGreaterThan(getScroller().clientHeight);

      await act(async () => screen.getByRole('textbox', { name: 'Before' }).focus());
      await act(() => browserUser.keyboard('{Tab}'));

      expect(screen.getByRole('textbox', { name: 'After' })).toHaveFocus();
    });

    it('does not scroll when a press focuses an item at the edge of the list', async () => {
      const { userEvent: browserUser } = await import('vitest/browser');
      await render(<TrackList />);
      // The list shows five and a half items.
      const item = getOption(5);
      expect(isInView(item)).toBe(false);

      await act(() => browserUser.click(item, { position: { x: 10, y: 3 } }));
      expect(item).toHaveAttribute('aria-selected', 'true');
      expect(item).toHaveFocus();
      await settle();

      expect(getScroller().scrollTop).toBe(0);
    });

    it('passes focus from a press on a group label to an item without scrolling', async () => {
      const { userEvent: browserUser } = await import('vitest/browser');
      const { user } = await render(
        <TrackList items={GROUPED_ITEMS as any} renderGroupHeader={renderAlbumHeader} />,
      );
      await act(async () => getOption(0).focus());
      await scrollAwayTo(ITEM_HEIGHT * 11);

      const label = screen.getByText('album 1');
      expect(isInView(label)).toBe(true);
      await act(() => browserUser.click(label, { position: { x: 10, y: 5 } }));
      await settle();

      expect(getOption(0)).toHaveFocus();
      expect(getScroller().scrollTop).toBe(ITEM_HEIGHT * 11);

      await user.keyboard('{ArrowDown}');
      await expectFocusedInView(1);
    });

    it('selects a range that ends at an item that was not rendered', async () => {
      const handleValueChange = vi.fn();
      const { user } = await render(<TrackList multiple onValueChange={handleValueChange} />);
      await act(async () => getOption(0).focus());

      await user.keyboard('{Control>}{Shift>}{End}{/Shift}{/Control}');

      await expectFocusedInView(999);
      expect(handleValueChange).toHaveBeenCalledTimes(1);
      expect(handleValueChange.mock.calls[0][0]).toHaveLength(1000);
    });

    it('moves the selection to items that were not rendered with `activateOnFocus`', async () => {
      const { user } = await render(<TrackList activateOnFocus />);
      await act(async () => getOption(0).focus());

      await user.keyboard('{End}');

      await expectFocusedInView(999);
      expect(getOption(999)).toHaveAttribute('aria-selected', 'true');
    });

    describe('grouped items', () => {
      it('names each group by its label', async () => {
        await render(
          <TrackList items={GROUPED_ITEMS as any} renderGroupHeader={renderAlbumHeader} />,
        );

        const group = screen.getByRole('group', { name: 'album 0' });
        expect(group).toContainElement(getOption(3));
        expect(group).toContainElement(screen.getByText('album 0'));
        expect(getOption(3)).toHaveAttribute('aria-posinset', '4');
        expect(getOption(3)).toHaveAttribute('aria-setsize', '1000');
      });

      it('moves focus from the last item of a group to the first item of the next', async () => {
        const { user } = await render(
          <TrackList
            items={GROUPED_ITEMS as any}
            defaultValue={499}
            renderGroupHeader={renderAlbumHeader}
          />,
        );
        screen.getByRole('textbox', { name: 'Before' }).focus();
        await user.tab();
        await expectFocusedInView(499);

        await user.keyboard('{ArrowDown}');

        await expectFocusedInView(500);
        expect(screen.getByRole('group', { name: 'album 50' })).toContainElement(getOption(500));
      });

      it('renders the items in the order of the groups', async () => {
        const tracks = [
          { id: 0, title: 'Track 0', albumId: 'a' },
          { id: 1, title: 'Track 1', albumId: 'b' },
          { id: 2, title: 'Track 2', albumId: 'a' },
        ];
        await render(
          <TrackList
            items={createTracks(tracks).groupBy((track) => track.albumId) as any}
            renderGroupHeader={renderAlbumHeader}
          />,
        );

        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
          'Track 0',
          'Track 2',
          'Track 1',
        ]);
        expect(getOption(2)).toHaveAttribute('aria-posinset', '2');
      });
    });
  });
});
