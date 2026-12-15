import { expect, vi, describe, it, afterEach } from 'vitest';
import { ListFocus } from './listFocus';
import type { ListFocusStore } from './listFocus';

const EVENT = 'event';

function createFocusable(parent: HTMLElement) {
  const element = document.createElement('div');
  element.tabIndex = -1;
  parent.appendChild(element);
  return element;
}

/** A list that renders an item for each of `values`. */
function setup(options: { values?: string[] } = {}) {
  const values = options.values ?? ['a', 'b', 'c'];
  const list = createFocusable(document.body);
  const elements = new Map<string, HTMLElement>();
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

  const state: {
    itemFocused: boolean;
    activeIndex: number | null;
    listElement: HTMLElement | null;
  } = {
    itemFocused: false,
    activeIndex: null,
    listElement: list,
  };

  const highlight = vi.fn((index: number) => {
    state.activeIndex = index;
    state.itemFocused = true;
  });
  const onNavigate = vi.fn();

  const store: ListFocusStore<string> = {
    state,
    context: { elementsRef },
    getValueAt: (index) => values[index],
    indexOfValue: (value) => values.indexOf(value),
    highlightItem: highlight,
    itemNavigated: onNavigate,
    setActiveIndex: (index) => {
      state.activeIndex = index;
    },
    getTabStopIndex: () => 0,
  };

  const focus = new ListFocus<string>(store);

  /** Renders the item at a position. */
  function mountItem(index: number) {
    const value = values[index];
    const element = createFocusable(list);
    elements.set(value, element);
    syncElementsRef();
    // The item reports that it has focus, like `Listbox.Item` does from its focus handler.
    element.addEventListener('focus', () => {
      highlight(values.indexOf(value));
      focus.itemFocused();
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

  values.forEach((_, index) => mountItem(index));

  return {
    list,
    element: (index: number) => elements.get(values[index])!,
    focus,
    unmountItem,
  };
}

describe('ListFocus', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  describe('the position of an item that receives focus', () => {
    it('is the position focus moves to, which the item may not have rendered with yet', () => {
      const { element, focus } = setup();
      let focusedIndex: number | undefined;
      // The item still reports the position it rendered with.
      element(1).addEventListener('focus', () => {
        focusedIndex = focus.getFocusedIndex(0);
      });

      focus.moveTo(1, EVENT);

      expect(focusedIndex).toBe(1);
      // Once the move has ended, the item's own position counts again.
      expect(focus.getFocusedIndex(0)).toBe(0);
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
});
