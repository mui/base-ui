import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import { fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { TYPEAHEAD_RESET_MS } from '../../../internals/constants';
import { useTypeahead } from './useTypeahead';
import type { UseTypeaheadProps, UseTypeaheadReturnValue } from './useTypeahead';

const LABELS = ['ab', 'b', 'c'];

function List(
  props: Pick<UseTypeaheadProps, 'onMatch' | 'onTyping' | 'stopTypingKeys'> &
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

  function renderList(props: Partial<Pick<UseTypeaheadProps, 'stopTypingKeys' | 'getLabel'>> = {}) {
    const onMatch = vi.fn();
    const onTyping = vi.fn();
    const actionsRef = React.createRef<UseTypeaheadReturnValue>();
    return render(
      <List actionsRef={actionsRef} onMatch={onMatch} onTyping={onTyping} {...props} />,
    ).then(() => ({ onMatch, onTyping, actions: actionsRef.current! }));
  }

  function type(key: string) {
    const list = screen.getByRole('listbox');
    list.focus();
    fireEvent.keyDown(list, { key });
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
    const { onMatch, onTyping } = await renderList({ stopTypingKeys: true });
    const list = screen.getByRole('listbox');
    list.focus();
    expect(fireEvent.keyDown(list, event)).toBe(true);
    expect(onTyping).not.toHaveBeenCalled();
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

  it.each([{ name: 'endSession' as const }, { name: 'reset' as const }])(
    '$name starts a new search with the next key',
    async ({ name }) => {
      const { onMatch, actions } = await renderList();

      type('a');
      actions[name]();
      type('b');

      expect(onMatch.mock.calls.map(([index]) => index)).toEqual([0, 1]);
    },
  );

  it('continues an unmatched search after a navigation key', async () => {
    const { onTyping, actions } = await renderList({ stopTypingKeys: true });

    type('b');
    type(' ');
    expect(actions.isTyping()).toBe(true);
    expect(onTyping).toHaveBeenLastCalledWith(true);

    type('ArrowDown');
    expect(onTyping).toHaveBeenLastCalledWith(false);
    expect(actions.isTyping()).toBe(true);
  });

  describe('endSession', () => {
    it('reports that typing stopped', async () => {
      const { onTyping, actions } = await renderList({ stopTypingKeys: true });
      type('a');
      expect(onTyping).toHaveBeenLastCalledWith(true);

      actions.endSession();

      expect(onTyping).toHaveBeenLastCalledWith(false);
    });
  });

  describe('search timeout', () => {
    const { clock, render: renderWithClock } = createRenderer();
    clock.withFakeTimers();

    it.each([
      { name: 'continues the search', delay: 999, expectedIndex: 0 },
      { name: 'starts a new search', delay: 1000, expectedIndex: 1 },
    ])('$name after $delay ms', async ({ delay, expectedIndex }) => {
      const onMatch = vi.fn();
      await renderWithClock(<List actionsRef={React.createRef()} onMatch={onMatch} />);

      type('a');
      expect(onMatch).toHaveBeenCalledWith(0, expect.anything());
      clock.tick(delay);
      type('b');

      // "ab" still matches the first label, whereas "b" alone matches the second.
      expect(onMatch.mock.calls.map(([index]) => index)).toEqual([0, expectedIndex]);
    });

    it('cancels the pending end of a search that matched nothing', async () => {
      const onTyping = vi.fn();
      const actionsRef = React.createRef<UseTypeaheadReturnValue>();
      await renderWithClock(<List actionsRef={actionsRef} onTyping={onTyping} onMatch={vi.fn()} />);

      type('x');
      expect(onTyping).toHaveBeenCalledTimes(1);
      clock.tick(TYPEAHEAD_RESET_MS);
      expect(onTyping).toHaveBeenCalledTimes(2);

      type('x');
      expect(onTyping).toHaveBeenCalledTimes(3);
      actionsRef.current!.reset();
      clock.tick(TYPEAHEAD_RESET_MS);
      expect(onTyping).toHaveBeenCalledTimes(3);
    });
  });
});
