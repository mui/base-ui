import { expect, vi, describe, it, afterEach } from 'vitest';
import { scrollIntoViewIfNeeded } from './composite';

describe('Composite', () => {
  describe('scrollIntoViewIfNeeded', () => {
    let scrollContainer: HTMLElement;

    afterEach(() => {
      scrollContainer.remove();
    });

    // A 100x100 container scrolled to (100, 100) of 300x300, so it shows 100 to 200 on both axes.
    // The item is fully visible unless a row moves or resizes it.
    interface Fixture {
      container?: Record<string, number> | undefined;
      containerStyle?: Partial<CSSStyleDeclaration> | undefined;
      item?: Record<string, number> | undefined;
      itemStyle?: Partial<CSSStyleDeclaration> | undefined;
    }

    interface Case extends Fixture {
      name: string;
      direction?: 'ltr' | 'rtl' | undefined;
      orientation?: 'horizontal' | 'vertical' | 'both' | undefined;
      expected: { left: number; top: number };
    }

    function setup(options: Fixture) {
      scrollContainer = document.createElement('div');
      const item = document.createElement('div');
      const scrollTo = vi.fn();

      Object.assign(scrollContainer.style, options.containerStyle);
      Object.assign(item.style, options.itemStyle);
      scrollContainer.appendChild(item);
      // `getComputedStyle` only resolves styles for elements attached to the document.
      document.body.appendChild(scrollContainer);

      const define = (target: HTMLElement, values: Record<string, unknown>) =>
        Object.defineProperties(
          target,
          Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value }])),
        );

      define(scrollContainer, {
        clientWidth: 100,
        clientHeight: 100,
        scrollWidth: 300,
        scrollHeight: 300,
        scrollLeft: 100,
        scrollTop: 100,
        ...options.container,
        scrollTo,
      });
      define(item, {
        offsetLeft: 140,
        offsetTop: 140,
        offsetWidth: 20,
        offsetHeight: 20,
        ...options.item,
        offsetParent: scrollContainer,
        scrollTo: vi.fn(),
      });

      return { item, scrollTo };
    }

    it.each<Case>([
      {
        name: 'keeps the scroll position when the item is visible',
        expected: { left: 100, top: 100 },
      },
      {
        name: 'aligns the right edge with the right scroll margin and padding',
        item: { offsetLeft: 190 },
        itemStyle: { scrollMarginRight: '5px' },
        containerStyle: { scrollPaddingRight: '10px' },
        orientation: 'horizontal',
        expected: { left: 125, top: 100 },
      },
      {
        name: 'aligns the left edge with the left scroll margin and padding',
        item: { offsetLeft: 90 },
        itemStyle: { scrollMarginLeft: '5px' },
        containerStyle: { scrollPaddingLeft: '10px' },
        orientation: 'horizontal',
        expected: { left: 75, top: 100 },
      },
      {
        name: 'aligns the left edge when only the left scroll margin overflows in RTL',
        item: { offsetLeft: 105 },
        itemStyle: { scrollMarginLeft: '20px' },
        direction: 'rtl',
        orientation: 'horizontal',
        expected: { left: 85, top: 100 },
      },
      {
        name: 'aligns the right edge when only the right edge overflows in RTL',
        item: { offsetLeft: 190 },
        direction: 'rtl',
        orientation: 'horizontal',
        expected: { left: 110, top: 100 },
      },
      {
        name: 'aligns the right edge of an item wider than the container in LTR',
        item: { offsetLeft: 90, offsetWidth: 150 },
        orientation: 'horizontal',
        expected: { left: 140, top: 100 },
      },
      {
        name: 'aligns the left edge of an item wider than the container in RTL',
        item: { offsetLeft: 90, offsetWidth: 150 },
        direction: 'rtl',
        orientation: 'horizontal',
        expected: { left: 90, top: 100 },
      },
      {
        name: 'aligns the top edge with the top scroll margin and padding',
        item: { offsetTop: 90 },
        itemStyle: { scrollMarginTop: '5px' },
        containerStyle: { scrollPaddingTop: '10px' },
        orientation: 'vertical',
        expected: { left: 100, top: 75 },
      },
      {
        name: 'aligns the bottom edge with the bottom scroll margin and padding',
        item: { offsetTop: 190 },
        itemStyle: { scrollMarginBottom: '5px' },
        containerStyle: { scrollPaddingBottom: '10px' },
        orientation: 'vertical',
        expected: { left: 100, top: 125 },
      },
      {
        name: 'aligns the top edge of an item taller than the container',
        item: { offsetTop: 90, offsetHeight: 150 },
        orientation: 'vertical',
        expected: { left: 100, top: 90 },
      },
      {
        name: 'scrolls both axes when the orientation is both',
        item: { offsetLeft: 190, offsetTop: 190 },
        expected: { left: 110, top: 110 },
      },
      {
        name: 'does not scroll horizontally when the orientation is vertical',
        item: { offsetLeft: 190, offsetTop: 190 },
        orientation: 'vertical',
        expected: { left: 100, top: 110 },
      },
      {
        name: 'does not scroll vertically when the orientation is horizontal',
        item: { offsetLeft: 190, offsetTop: 190 },
        orientation: 'horizontal',
        expected: { left: 110, top: 100 },
      },
      {
        name: 'does not scroll an axis that does not overflow',
        container: { scrollWidth: 100, scrollHeight: 100 },
        item: { offsetLeft: 190, offsetTop: 190 },
        expected: { left: 100, top: 100 },
      },
    ])('$name', ({ direction = 'ltr', orientation = 'both', expected, ...options }) => {
      const { item, scrollTo } = setup(options);

      scrollIntoViewIfNeeded(scrollContainer, item, direction, orientation);

      expect(scrollTo).toHaveBeenCalledWith({ ...expected, behavior: 'auto' });
    });
  });
});
