import { afterEach, describe, expect, it } from 'vitest';
import { isJSDOM } from '@base-ui/utils/testUtils';
import { pageNavigation } from './pageNavigation';

describe.skipIf(isJSDOM)('pageNavigation', () => {
  let scroller: HTMLElement | undefined;

  afterEach(() => {
    scroller?.remove();
  });

  function createItems(heights: number[]) {
    scroller = document.createElement('div');
    Object.assign(scroller.style, { height: '100px', overflowY: 'auto' });
    const items = heights.map((height) => {
      const item = document.createElement('div');
      item.style.height = `${height}px`;
      return item;
    });
    scroller.append(...items);
    document.body.append(scroller);
    return items;
  }

  it('measures items of different heights', () => {
    const items = createItems([20, 50, 20, 20, 60, 30]);

    expect(pageNavigation(items, 0, false, [], 0, 5)).toBe(2);
    expect(pageNavigation(items, 5, true, [], 0, 5)).toBe(4);
  });

  it('moves by one item when the items are taller than the page', () => {
    const items = createItems([150, 150, 150]);

    expect(pageNavigation(items, 0, false, [], 0, 2)).toBe(1);
    expect(pageNavigation(items, 2, true, [], 0, 2)).toBe(1);
  });

  it('does not land on a disabled index', () => {
    const items = createItems(Array(10).fill(20));

    expect(pageNavigation(items, 0, false, [], 0, 9)).toBe(4);
    expect(pageNavigation(items, 0, false, [4], 0, 9)).toBe(3);
  });

  it('assumes the height of virtualized items that are not rendered', () => {
    const items = [...createItems(Array(10).fill(20)), ...Array(20).fill(null)];

    expect(pageNavigation(items, 8, false, [], 0, 29)).toBe(12);
  });

  it('enters the list from the same end as the arrow keys without a highlight', () => {
    const items = createItems(Array(10).fill(20));

    expect(pageNavigation(items, -1, false, [], 0, 9)).toBe(0);
    expect(pageNavigation(items, -1, true, [], 0, 9)).toBe(9);
  });
});
