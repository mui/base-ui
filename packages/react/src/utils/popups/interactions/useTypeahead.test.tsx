import { afterEach, expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer, setApplePlatform } from '#test-utils';
import { useTypeahead } from './useTypeahead';
import type { UseTypeaheadProps, UseTypeaheadReturnValue } from './useTypeahead';

vi.mock('@base-ui/utils/platform', async (importOriginal) =>
  (await import('../../../../test/platformMock')).mockPlatform(importOriginal),
);

const LABELS = ['ab', 'b', 'c'];

function List(
  props: Pick<UseTypeaheadProps, 'onMatch' | 'stopTypingKeys'> &
    Partial<Pick<UseTypeaheadProps, 'getLabel'>> & {
      actionsRef: React.RefObject<UseTypeaheadReturnValue | null>;
    },
) {
  const { actionsRef, getLabel = (index) => LABELS[index] ?? null, ...typeaheadProps } = props;
  const typeahead = useTypeahead({
    getLabel,
    getCount: () => LABELS.length,
    getActiveIndex: () => null,
    ...typeaheadProps,
  });
  React.useImperativeHandle(actionsRef, () => typeahead, [typeahead]);

  return <div role="listbox" tabIndex={0} onKeyDown={typeahead.onKeyDown} />;
}

describe('useTypeahead', () => {
  const { render } = createRenderer();

  afterEach(() => {
    setApplePlatform(undefined);
  });

  function renderList(props: Partial<Pick<UseTypeaheadProps, 'stopTypingKeys' | 'getLabel'>> = {}) {
    const onMatch = vi.fn();
    const actionsRef = React.createRef<UseTypeaheadReturnValue>();
    return render(<List actionsRef={actionsRef} onMatch={onMatch} {...props} />).then(() => ({
      onMatch,
      actions: actionsRef.current!,
    }));
  }

  function type(key: string) {
    const list = screen.getByRole('listbox');
    list.focus();
    return fireEvent.keyDown(list, { key });
  }

  describe('prop: stopTypingKeys', () => {
    it.each([
      { name: 'stops', stopTypingKeys: true, reachesDocument: 0 },
      { name: 'does not stop', stopTypingKeys: false, reachesDocument: 1 },
    ])(
      '$name a typed key from reaching other handlers: $stopTypingKeys',
      async ({ stopTypingKeys, reachesDocument }) => {
        const handleDocumentKeyDown = vi.fn();
        document.addEventListener('keydown', handleDocumentKeyDown);

        try {
          await renderList({ stopTypingKeys });

          type('c');

          expect(handleDocumentKeyDown).toHaveBeenCalledTimes(reachesDocument);
        } finally {
          document.removeEventListener('keydown', handleDocumentKeyDown);
        }
      },
    );
  });

  describe('prop: getLabel', () => {
    it('stops reading labels at the first match', async () => {
      const getLabel = vi.fn((index: number) => LABELS[index] ?? null);
      await renderList({ getLabel });

      type('a');

      expect(getLabel).toHaveBeenCalledTimes(1);
    });
  });

  it.each([
    { name: 'Control', event: { key: 'a', ctrlKey: true } },
    { name: 'Command', event: { key: 'a', metaKey: true } },
    { name: 'Alt', event: { key: 'a', altKey: true } },
    { name: 'a function key', event: { key: 'F2' } },
  ])('ignores $name without consuming the next letter', async ({ event }) => {
    const { onMatch } = await renderList({ stopTypingKeys: true });
    const list = screen.getByRole('listbox');
    list.focus();
    expect(fireEvent.keyDown(list, event)).toBe(true);
    expect(onMatch).not.toHaveBeenCalled();

    type('b');
    expect(onMatch).toHaveBeenCalledWith(1, expect.anything());
  });

  it('keeps the original item index when searching past an unlabeled item', async () => {
    const { onMatch } = await renderList({
      getLabel: (index) => (index === 0 ? null : LABELS[index]),
    });

    type('b');

    expect(onMatch).toHaveBeenCalledWith(1, expect.anything());
  });

  it('adds keys typed in quick succession to one search', async () => {
    const { onMatch } = await renderList();

    type('a');
    type('b');

    expect(onMatch.mock.calls.map(([index]) => index)).toEqual([0, 0]);
  });

  it('starts a new search with the next key after endSession', async () => {
    const { onMatch, actions } = await renderList();

    type('a');
    actions.endSession();
    type('b');

    expect(onMatch.mock.calls.map(([index]) => index)).toEqual([0, 1]);
  });

  describe('search timeout', () => {
    const { clock, render: renderWithClock } = createRenderer();
    clock.withFakeTimers();

    it.each([
      { name: 'continues the search just before', delay: 999, expected: 0 },
      { name: 'starts a new search after', delay: 1000, expected: 1 },
    ])('$name the timeout', async ({ delay, expected }) => {
      const onMatch = vi.fn();
      await renderWithClock(<List actionsRef={React.createRef()} onMatch={onMatch} />);

      type('a');
      clock.tick(delay);
      type('b');

      // "ab" still matches the first label, whereas "b" alone matches the second.
      expect(onMatch.mock.calls.map(([index]) => index)).toEqual([0, expected]);
    });
  });

  describe('Space', () => {
    const labels = ['New file', 'New folder', 'folder'];
    const getLabel = (index: number) => labels[index];

    it('continues the search when an item matches with it', async () => {
      const { onMatch } = await renderList({ getLabel });

      for (const key of 'new') {
        type(key);
      }
      expect(type(' ')).toBe(false);
      type('f');
      type('o');

      // "new f" matches both files, and "new fo" only the folder.
      expect(onMatch.mock.lastCall?.[0]).toBe(1);
    });

    it('matches a non-breaking space in a label', async () => {
      const { onMatch } = await renderList({
        getLabel: (index) => labels[index].replace(' ', '\u00a0'),
      });

      for (const key of 'new') {
        type(key);
      }
      expect(type(' ')).toBe(false);
      type('f');
      type('o');

      expect(onMatch.mock.lastCall?.[0]).toBe(1);
    });

    it.each([
      { name: 'ArrowDown', event: { key: 'ArrowDown' } },
      { name: 'ArrowUp', event: { key: 'ArrowUp' } },
      { name: 'Home', event: { key: 'Home' } },
      { name: 'End', event: { key: 'End' } },
      { name: 'Ctrl+N', event: { key: 'n', ctrlKey: true } },
      { name: 'Ctrl+P', event: { key: 'p', ctrlKey: true } },
    ])('lets Space activate instead of continuing the search after $name', async ({ event }) => {
      setApplePlatform(true);
      await renderList({ getLabel });

      for (const letter of 'new') {
        type(letter);
      }
      fireEvent.keyDown(screen.getByRole('listbox'), event);

      expect(type(' ')).toBe(true);
    });

    it('ends the search and keeps its default action when no item matches with it', async () => {
      const { onMatch } = await renderList({ getLabel });

      type('n');
      expect(onMatch).toHaveBeenCalledTimes(1);
      expect(type(' ')).toBe(true);
      expect(onMatch).toHaveBeenCalledTimes(1);

      // Neither "n f" nor " f" would match.
      type('f');
      expect(onMatch.mock.lastCall?.[0]).toBe(2);
    });
  });
});
