import { afterEach, expect, vi, describe, it } from 'vitest';
import { isJSDOM } from '#test-utils';
import { scrollIntoViewIfNeeded } from './composite';

describe('Composite', () => {
  describe('scrollIntoViewIfNeeded', () => {
    it('uses the left scroll margin when checking left overflow in RTL', () => {
      const scrollContainer = document.createElement('div');
      const element = document.createElement('div');
      const scrollTo = vi.fn();

      element.style.scrollMarginLeft = '20px';
      scrollContainer.appendChild(element);
      // `getComputedStyle` only resolves styles for elements attached to the document.
      document.body.appendChild(scrollContainer);

      Object.defineProperties(scrollContainer, {
        clientWidth: { value: 100 },
        scrollWidth: { value: 200 },
        scrollLeft: { value: 0 },
        scrollTop: { value: 0 },
        scrollTo: { value: scrollTo },
      });
      Object.defineProperties(element, {
        offsetLeft: { value: 10 },
        offsetWidth: { value: 10 },
        offsetParent: { value: scrollContainer },
        scrollTo: { value: vi.fn() },
      });

      scrollIntoViewIfNeeded(scrollContainer, element, 'rtl', 'horizontal');

      expect(scrollTo).toHaveBeenCalledWith({
        left: -10,
        top: 0,
        behavior: 'auto',
      });

      scrollContainer.remove();
    });

    describe.skipIf(isJSDOM)('layout', () => {
      const scrollContainers: HTMLElement[] = [];

      function createList(style: string, itemStyles: string[], dir: 'ltr' | 'rtl' = 'ltr') {
        const scrollContainer = document.createElement('div');
        scrollContainer.dir = dir;
        scrollContainer.style.cssText = `overflow: auto; scrollbar-width: none; ${style}`;

        const items = itemStyles.map((itemStyle) => {
          const item = document.createElement('div');
          item.style.cssText = `flex: none; ${itemStyle}`;
          scrollContainer.appendChild(item);
          return item;
        });

        document.body.appendChild(scrollContainer);
        scrollContainers.push(scrollContainer);
        return { scrollContainer, items };
      }

      afterEach(() => {
        scrollContainers.forEach((scrollContainer) => scrollContainer.remove());
        scrollContainers.length = 0;
      });

      const positions = [
        { name: 'statically positioned', position: 'static' },
        { name: 'relatively positioned', position: 'relative' },
      ];

      function createOffsetList(position: string) {
        return createList(
          `position: ${position}; display: flex; width: 300px; margin-left: 310px; border-left: 5px solid;`,
          Array.from({ length: 6 }, () => 'width: 100px; height: 20px;'),
        );
      }

      it.each(positions)(
        'does not scroll a $name container whose item is already visible',
        ({ position }) => {
          const { scrollContainer, items } = createOffsetList(position);

          scrollIntoViewIfNeeded(scrollContainer, items[0], 'ltr', 'horizontal');

          expect(scrollContainer.scrollLeft).toBe(0);
        },
      );

      it.each(positions)(
        'aligns an overflowing item to the end edge of a $name container',
        ({ position }) => {
          const { scrollContainer, items } = createOffsetList(position);

          scrollIntoViewIfNeeded(scrollContainer, items[4], 'ltr', 'horizontal');

          expect(scrollContainer.scrollLeft).toBe(200);

          // The offset does not depend on the scroll position.
          scrollIntoViewIfNeeded(scrollContainer, items[4], 'ltr', 'horizontal');

          expect(scrollContainer.scrollLeft).toBe(200);
        },
      );

      it.each([
        {
          name: 'a percentage of the width on the horizontal axis',
          orientation: 'horizontal' as const,
          style: 'display: flex; width: 300px; height: 20px; scroll-padding-right: 20%;',
        },
        {
          name: 'pixels on the horizontal axis',
          orientation: 'horizontal' as const,
          style: 'display: flex; width: 300px; height: 20px; scroll-padding-right: 60px;',
        },
        {
          name: 'a percentage of the height on the vertical axis',
          orientation: 'vertical' as const,
          style: 'width: 200px; height: 300px; scroll-padding-bottom: 20%;',
        },
        {
          name: 'pixels on the vertical axis',
          orientation: 'vertical' as const,
          style: 'width: 200px; height: 300px; scroll-padding-bottom: 60px;',
        },
      ])('leaves scroll padding set as $name after the item', ({ orientation, style }) => {
        const { scrollContainer, items } = createList(
          `position: relative; ${style}`,
          Array.from({ length: 6 }, () => 'width: 100px; height: 100px;'),
        );

        scrollIntoViewIfNeeded(scrollContainer, items[4], 'ltr', orientation);

        expect(
          orientation === 'horizontal' ? scrollContainer.scrollLeft : scrollContainer.scrollTop,
        ).toBe(260);
      });

      it.each([
        {
          name: 'right edge in a horizontal LTR list',
          direction: 'ltr' as const,
          orientation: 'horizontal' as const,
          start: 200,
          expected: 300,
        },
        {
          name: 'left edge in a horizontal RTL list',
          direction: 'rtl' as const,
          orientation: 'horizontal' as const,
          start: -200,
          expected: -300,
        },
        {
          name: 'top edge in a vertical list',
          direction: 'ltr' as const,
          orientation: 'vertical' as const,
          start: 200,
          expected: 100,
        },
      ])(
        'aligns the $name when an item overflows both edges',
        ({ direction, orientation, start, expected }) => {
          const isHorizontal = orientation === 'horizontal';
          const { scrollContainer, items } = createList(
            isHorizontal
              ? 'position: relative; display: flex; width: 300px; height: 20px;'
              : 'position: relative; width: 200px; height: 300px;',
            [100, 500, 100].map((size) =>
              isHorizontal ? `width: ${size}px; height: 20px;` : `height: ${size}px;`,
            ),
            direction,
          );
          const scrollProp = isHorizontal ? 'scrollLeft' : 'scrollTop';

          scrollContainer[scrollProp] = start;

          expect(scrollContainer[scrollProp]).toBe(start);

          scrollIntoViewIfNeeded(scrollContainer, items[1], direction, orientation);

          expect(scrollContainer[scrollProp]).toBe(expected);
        },
      );
    });
  });
});
