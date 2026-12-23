import { vi, expect, beforeEach, describe, it } from 'vitest';
import * as React from 'react';
import { act, render, screen } from '@testing-library/react';
import { userEvent as baseUserEvent } from '@testing-library/user-event';

import { useTestInteractions } from '#test-utils';
import { TYPEAHEAD_RESET_MS } from '../../../internals/constants';
import { useClick } from './useClick';
import { usePopupTypeahead } from './usePopupTypeahead';
import { useFloating } from '../../../../test/floating-ui-tests/useFloating';
import type { UsePopupTypeaheadProps } from './usePopupTypeahead';

let userEvent: ReturnType<typeof baseUserEvent.setup>;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  // Without this, every action waits for the fake clock to advance in real time.
  // eslint-disable-next-line base-ui-test/no-standalone-user-event-setup -- these tests don't use the shared renderer
  userEvent = baseUserEvent.setup({ advanceTimers: vi.advanceTimersByTime });
});

interface MatchSpyProps {
  onMatch?: ((index: number) => void) | undefined;
}

const useImpl = ({
  addUseClick = false,
  ...props
}: MatchSpyProps &
  Pick<UsePopupTypeaheadProps, 'onTyping'> & {
    list?: Array<string>;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    addUseClick?: boolean;
  }) => {
  const [open, setOpen] = React.useState(true);
  const [activeIndex, setActiveIndex] = React.useState<null | number>(null);
  const { refs, context } = useFloating({
    open: props.open ?? open,
    onOpenChange: props.onOpenChange ?? setOpen,
  });
  const listRef = React.useRef(props.list ?? ['one', 'two', 'three']);
  const typeahead = usePopupTypeahead(context.rootStore, {
    listRef,
    activeIndex,
    onMatch(index) {
      setActiveIndex(index);
      props.onMatch?.(index);
    },
    onTyping: props.onTyping,
  });
  const click = useClick(context.rootStore, {
    enabled: addUseClick,
  });

  const { getReferenceProps, getFloatingProps } = useTestInteractions([typeahead, click]);

  return {
    activeIndex,
    open,
    getReferenceProps: (userProps?: React.HTMLProps<Element>) =>
      getReferenceProps({
        role: 'combobox',
        ...userProps,
        ref: refs.setReference,
      }),
    getFloatingProps: () =>
      getFloatingProps({
        role: 'listbox',
        ref: refs.setFloating,
      }),
  };
};

function Combobox(
  props: MatchSpyProps &
    Pick<UsePopupTypeaheadProps, 'onTyping'> & {
      list?: Array<string>;
      open?: boolean;
    },
) {
  const { getReferenceProps, getFloatingProps } = useImpl(props);
  return (
    <React.Fragment>
      <input {...getReferenceProps()} />
      <div {...getFloatingProps()} />
    </React.Fragment>
  );
}

function ComboboxWithElementsRef(
  props: MatchSpyProps & {
    list?: Array<string>;
    hiddenIndices?: Array<number>;
  },
) {
  const [activeIndex, setActiveIndex] = React.useState<null | number>(null);
  const [open, setOpen] = React.useState(true);
  const { refs, context } = useFloating({
    open,
    onOpenChange: setOpen,
  });
  const listRef = React.useRef(props.list ?? ['apple', 'apricot', 'banana']);
  const elementsRef = React.useRef<Array<HTMLElement | null>>([]);
  const typeahead = usePopupTypeahead(context.rootStore, {
    listRef,
    elementsRef,
    activeIndex,
    onMatch(index) {
      setActiveIndex(index);
      props.onMatch?.(index);
    },
  });

  const { getReferenceProps, getFloatingProps, getItemProps } = useTestInteractions([typeahead]);

  return (
    <React.Fragment>
      <input {...getReferenceProps({ role: 'combobox', ref: refs.setReference })} />
      {open && (
        <div {...getFloatingProps({ role: 'listbox', ref: refs.setFloating })}>
          {listRef.current.map((value, index) => (
            <div
              key={value}
              role="option"
              aria-selected={activeIndex === index}
              style={props.hiddenIndices?.includes(index) ? { display: 'none' } : undefined}
              {...getItemProps({
                ref(node) {
                  elementsRef.current[index] = node;
                },
              })}
            >
              {value}
            </div>
          ))}
        </div>
      )}
    </React.Fragment>
  );
}

describe('usePopupTypeahead', () => {
  it.each([
    { name: 'active', selectedIndex: null, expectedIndex: 2 },
    { name: 'selected', selectedIndex: 0, expectedIndex: 1 },
  ])(
    'passes the first match after the $name item and its keydown event to onMatch',
    async ({ selectedIndex, expectedIndex }) => {
      const onMatch = vi.fn();

      function App() {
        const { refs, context } = useFloating({ open: true });
        const listRef = React.useRef(['one', 'two', 'three']);
        const typeahead = usePopupTypeahead(context.rootStore, {
          listRef,
          activeIndex: 1,
          selectedIndex,
          onMatch,
        });
        const { getReferenceProps } = useTestInteractions([typeahead]);
        return <input {...getReferenceProps({ role: 'combobox', ref: refs.setReference })} />;
      }

      render(<App />);

      await userEvent.click(screen.getByRole('combobox'));
      await userEvent.keyboard('t');

      expect(onMatch).toHaveBeenCalledTimes(1);
      expect(onMatch.mock.lastCall?.[0]).toBe(expectedIndex);
      expect(onMatch.mock.lastCall?.[1].type).toBe('keydown');
      expect(onMatch.mock.lastCall?.[1].key).toBe('t');
    },
  );

  it('cycles through matching items and wraps when a letter is repeated', async () => {
    const onMatch = vi.fn();
    render(<Combobox onMatch={onMatch} />);

    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.keyboard('ttt');

    expect(onMatch.mock.calls).toEqual([[1], [2], [1]]);
  });

  it('matches a double-letter prefix when the same letter is typed twice', async () => {
    const onMatch = vi.fn();
    render(<Combobox onMatch={onMatch} list={['apple', 'apricot', 'aaron']} />);

    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.keyboard('aa');

    expect(onMatch.mock.calls).toEqual([[0], [2]]);
  });

  it.each([false, true])(
    'starts from the current activeIndex and correctly loops (strict: %s)',
    async (strict) => {
      const spy = vi.fn();
      const combobox = (
        <Combobox onMatch={spy} list={['Toy Story 2', 'Toy Story 3', 'Toy Story 4']} />
      );
      render(strict ? <React.StrictMode>{combobox}</React.StrictMode> : combobox);

      await userEvent.click(screen.getByRole('combobox'));

      await userEvent.keyboard('t');
      await userEvent.keyboard('o');
      await userEvent.keyboard('y');
      expect(spy).toHaveBeenCalledWith(0);

      spy.mockReset();

      await userEvent.keyboard('t');
      await userEvent.keyboard('o');
      await userEvent.keyboard('y');
      expect(spy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(TYPEAHEAD_RESET_MS);

      await userEvent.keyboard('t');
      await userEvent.keyboard('o');
      await userEvent.keyboard('y');
      expect(spy).toHaveBeenCalledWith(1);

      vi.advanceTimersByTime(TYPEAHEAD_RESET_MS);

      await userEvent.keyboard('t');
      await userEvent.keyboard('o');
      await userEvent.keyboard('y');
      expect(spy).toHaveBeenCalledWith(2);

      vi.advanceTimersByTime(TYPEAHEAD_RESET_MS);

      await userEvent.keyboard('t');
      await userEvent.keyboard('o');
      await userEvent.keyboard('y');
      expect(spy).toHaveBeenCalledWith(0);
    },
  );

  it('matches a lowercase label when Caps Lock produces an uppercase key', async () => {
    const spy = vi.fn();
    render(<Combobox onMatch={spy} />);

    await userEvent.click(screen.getByRole('combobox'));

    await userEvent.keyboard('{CapsLock}T');
    expect(spy).toHaveBeenCalledWith(1);
  });

  it('does not depend on locale-sensitive lowercasing', async () => {
    const toLocaleLowerCase = String.prototype.toLocaleLowerCase;
    const toLocaleLowerCaseSpy = vi
      .spyOn(String.prototype, 'toLocaleLowerCase')
      .mockImplementation(function lowerWithTurkishLocale(this: string) {
        return toLocaleLowerCase.call(this, 'tr');
      });

    try {
      const spy = vi.fn();
      render(<Combobox onMatch={spy} list={['Istanbul']} />);

      await userEvent.click(screen.getByRole('combobox'));

      await userEvent.keyboard('i');
      expect(spy).toHaveBeenCalledWith(0);
    } finally {
      toLocaleLowerCaseSpy.mockRestore();
    }
  });

  function App1(props: MatchSpyProps & { list: Array<string> }) {
    const { getReferenceProps, getFloatingProps, activeIndex, open } = useImpl(props);
    const inputRef = React.useRef<HTMLInputElement | null>(null);

    return (
      <React.Fragment>
        <div
          {...getReferenceProps({
            onClick: () => inputRef.current?.focus(),
          })}
        >
          <input ref={inputRef} readOnly />
        </div>
        {open && (
          <div {...getFloatingProps()}>
            {props.list.map((value, i) => (
              <div
                key={value}
                role="option"
                tabIndex={i === activeIndex ? 0 : -1}
                aria-selected={i === activeIndex}
              >
                {value}
              </div>
            ))}
          </div>
        )}
      </React.Fragment>
    );
  }

  it('matches when focus is within reference', async () => {
    const spy = vi.fn();
    render(<App1 onMatch={spy} list={['one', 'two', 'three']} />);

    await userEvent.click(screen.getByRole('combobox'));

    await userEvent.keyboard('t');
    expect(spy).toHaveBeenCalledWith(1);
  });

  it('matches when focus is within floating', async () => {
    const spy = vi.fn();
    render(<App1 onMatch={spy} list={['one', 'two', 'three']} />);

    await userEvent.click(screen.getByRole('combobox'));

    await userEvent.keyboard('t');
    const option = await screen.findByRole('option', { selected: true });
    expect(option.textContent).toBe('two');
    option.focus();
    expect(option).toHaveFocus();

    await userEvent.keyboard('h');
    expect((await screen.findByRole('option', { selected: true })).textContent).toBe('three');
  });

  it('onTyping is called with typing activity', async () => {
    const spy = vi.fn();
    render(<Combobox onTyping={spy} list={['one', 'two', 'three']} />);

    act(() => screen.getByRole('combobox').focus());

    await userEvent.keyboard('t');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(true);

    vi.advanceTimersByTime(TYPEAHEAD_RESET_MS);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy).toHaveBeenCalledWith(false);
  });

  it('onTyping is called when the popup closes without moving focus', async () => {
    const spy = vi.fn();
    const { rerender } = render(<Combobox open onTyping={spy} />);

    expect(spy).not.toHaveBeenCalled();

    act(() => screen.getByRole('combobox').focus());
    await userEvent.keyboard('t');
    expect(spy.mock.calls).toEqual([[true]]);

    rerender(<Combobox open={false} onTyping={spy} />);
    expect(spy.mock.calls).toEqual([[true], [false]]);

    vi.advanceTimersByTime(TYPEAHEAD_RESET_MS);
    expect(spy.mock.calls).toEqual([[true], [false]]);

    rerender(<Combobox open onTyping={spy} />);
    expect(spy.mock.calls).toEqual([[true], [false]]);
  });

  it('skips hidden items when matching with elementsRef', async () => {
    const spy = vi.fn();
    render(<ComboboxWithElementsRef onMatch={spy} hiddenIndices={[0]} />);

    await userEvent.click(screen.getByRole('combobox'));

    await userEvent.keyboard('a');
    expect(spy).toHaveBeenCalledWith(1);
  });

  it('does not let hidden double-letter items block rapid cycling with elementsRef', async () => {
    const spy = vi.fn();
    render(
      <ComboboxWithElementsRef
        onMatch={spy}
        list={['aaron', 'apple', 'avocado']}
        hiddenIndices={[0]}
      />,
    );

    await userEvent.click(screen.getByRole('combobox'));

    await userEvent.keyboard('a');
    expect(spy).toHaveBeenLastCalledWith(1);

    await userEvent.keyboard('a');
    expect(spy).toHaveBeenLastCalledWith(2);
  });

  it('skips visibility:hidden items when matching with elementsRef', async () => {
    const spy = vi.fn();
    render(<ComboboxWithElementsRef onMatch={spy} />);

    const apple = screen.getByRole('option', { name: 'apple' });

    apple.style.visibility = 'hidden';

    await userEvent.click(screen.getByRole('combobox'));

    await userEvent.keyboard('a');
    expect(spy).toHaveBeenCalledWith(1);
  });
});
