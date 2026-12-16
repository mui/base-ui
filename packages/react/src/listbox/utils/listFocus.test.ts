import { expect, vi, describe, it, afterEach } from 'vitest';
import { ListFocus } from './listFocus';
import type { ListFocusStore } from './listFocus';

const EVENT = 'event';

/** Records the calls that scroll an item into view. JSDOM has no `scrollIntoView` of its own. */
function mockScrollIntoView() {
  const original = Element.prototype.scrollIntoView;
  const scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
  return {
    scrollIntoView,
    restore() {
      Element.prototype.scrollIntoView = original;
    },
  };
}

function createFocusable(parent: HTMLElement) {
  const element = document.createElement('div');
  element.tabIndex = -1;
  parent.appendChild(element);
  return element;
}

/**
 * A list over `values`, of which only the positions in `rendered` have an element, like a
 * virtualized list.
 */
function setup(options: { values?: string[]; rendered?: number[] } = {}) {
  let values = options.values ?? Array.from({ length: 30 }, (_, index) => `item ${index}`);
  const list = createFocusable(document.body);
  let elements = new Map<string, HTMLElement>();
  const elementsRef: { current: Array<HTMLElement | null> } = { current: [] };

  function syncElementsRef() {
    elementsRef.current = [];
    elements.forEach((el, value) => {
      const index = values.indexOf(value);
      if (index !== -1) {
        elementsRef.current[index] = el;
      }
    });
  }

  let activeValue: string | undefined;
  const state: {
    itemFocused: boolean;
    listElement: HTMLElement | null;
    items: { readonly size: number } | undefined;
  } = {
    itemFocused: false,
    listElement: list,
    items: {
      get size() {
        return values.length;
      },
    },
  };

  function getActiveIndex() {
    const index = activeValue === undefined ? -1 : values.indexOf(activeValue);
    return index === -1 ? null : index;
  }

  const highlight = vi.fn((index: number) => {
    activeValue = values[index];
    state.itemFocused = true;
  });
  const onNavigate = vi.fn();

  const store: ListFocusStore<string> = {
    state,
    context: { elementsRef },
    getValueAt: (index) => values[index],
    indexOfValue: (value) => values.indexOf(value),
    getActiveIndex,
    highlightItem: highlight,
    itemNavigated: onNavigate,
    setActiveIndex: (index) => {
      activeValue = values[index];
    },
    getTabStopIndex: () => 0,
  };

  const focus = new ListFocus<string>(store);

  function getIndex(element: Element) {
    const entry = [...elements].find(([, itemElement]) => itemElement === element);
    return entry ? values.indexOf(entry[0]) : undefined;
  }

  /** Renders the item at a position, the way a virtualizer does after scrolling to it. */
  function mountItem(index: number) {
    const value = values[index];
    const element = createFocusable(list);
    elements.set(value, element);
    syncElementsRef();
    // The item reports that it has focus, like `Listbox.Item` does from its focus handler.
    element.addEventListener('focus', () => {
      highlight(values.indexOf(value));
      focus.itemFocused(value);
    });
    focus.itemMounted(index, element);
    return element;
  }

  /** Stops rendering the item at a position. */
  function unmountItem(index: number) {
    const value = values[index];
    const element = elements.get(value)!;
    focus.itemUnmounting(element, value);
    elements.delete(value);
    syncElementsRef();
    element.remove();
  }

  /** Replaces the data, keeping the elements of the items that are still in it. */
  function setValues(nextValues: string[]) {
    values = nextValues;
    elements = new Map([...elements].filter(([value]) => nextValues.includes(value)));
    syncElementsRef();
    focus.itemsChanged(getIndex);
  }

  for (const index of options.rendered ?? [0, 1, 2]) {
    mountItem(index);
  }

  return {
    list,
    element: (index: number) => elements.get(values[index])!,
    getActiveIndex,
    onNavigate,
    focus,
    mountItem,
    unmountItem,
    setValues,
  };
}

describe('ListFocus', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  describe('moving focus to an item that is not rendered', () => {
    it('scrolls to the item it gives focus to', () => {
      const { focus, mountItem } = setup();
      focus.moveTo(10, EVENT);
      const { scrollIntoView, restore } = mockScrollIntoView();

      try {
        const item = mountItem(10);

        expect(scrollIntoView.mock.contexts).toEqual([item]);
      } finally {
        restore();
      }
    });

    it('does not report a plain move once the item has focus', () => {
      const { focus, mountItem, onNavigate } = setup();
      focus.moveTo(10, EVENT);

      mountItem(10);

      expect(onNavigate).not.toHaveBeenCalled();
    });

    it('does not take focus from a control inside the list', () => {
      const { list, focus, mountItem } = setup();
      // Focus leaving the list stops the wait, but focus on a control inside it doesn't.
      const control = createFocusable(list);
      focus.moveTo(10, EVENT);
      control.focus();

      mountItem(10);

      expect(control).toHaveFocus();
      expect(focus.isPending()).toBe(true);
    });

    it('waits for the latest item when focus moves again', () => {
      const { list, focus, mountItem, onNavigate } = setup();
      focus.navigateTo(10, EVENT);
      focus.moveTo(20, EVENT);

      mountItem(10);
      expect(list).toHaveFocus();
      const item = mountItem(20);

      expect(item).toHaveFocus();
      expect(onNavigate).not.toHaveBeenCalled();
    });

    it('stops waiting when another item receives focus', () => {
      const { element, focus, onNavigate } = setup();
      focus.navigateTo(10, EVENT);

      element(1).focus();

      expect(focus.isPending()).toBe(false);
      expect(onNavigate).not.toHaveBeenCalled();
    });

    it('follows the item when items are added before it while the list waits', () => {
      const { focus, mountItem, setValues, getActiveIndex, onNavigate } = setup({
        values: ['a', 'b', 'c', 'd', 'e'],
        rendered: [0],
      });
      focus.navigateTo(3, EVENT);

      setValues(['new', 'a', 'b', 'c', 'd', 'e']);
      expect(getActiveIndex()).toBe(4);

      // The item that took the old position doesn't take focus.
      mountItem(3);
      expect(focus.isPending()).toBe(true);

      const item = mountItem(4);
      expect(item).toHaveFocus();
      expect(onNavigate.mock.calls).toEqual([[4, EVENT]]);
    });
  });

  describe('removing an item that is not rendered while the list waits for it', () => {
    it('moves to the item that took its position, after items were added before it', () => {
      const { focus, setValues, getActiveIndex } = setup({
        values: ['a', 'b', 'c', 'd', 'e'],
        rendered: [0],
      });
      focus.navigateTo(3, EVENT);
      setValues(['new', 'a', 'b', 'c', 'd', 'e']);
      expect(getActiveIndex()).toBe(4);

      setValues(['new', 'a', 'b', 'c', 'e']);

      expect(getActiveIndex()).toBe(4);
    });
  });

  describe('an item that stops rendering', () => {
    it('holds nothing when the item did not have focus', () => {
      const { element, focus, unmountItem } = setup();
      element(0).focus();

      unmountItem(1);

      expect(element(0)).toHaveFocus();
      expect(focus.isPending()).toBe(false);
    });
  });

  describe('when the items change', () => {
    it('gives focus to the item the list waits for when it rendered while a control inside the list had focus', () => {
      const { list, focus, mountItem, setValues } = setup({
        values: ['a', 'b', 'c', 'd', 'e'],
        rendered: [0],
      });
      const control = createFocusable(list);
      focus.moveTo(3, EVENT);
      control.focus();
      const item = mountItem(3);
      expect(control).toHaveFocus();
      list.focus();
      expect(list).toHaveFocus();

      setValues(['a', 'b', 'c', 'd', 'e']);

      expect(item).toHaveFocus();
    });
  });
});
