import { describe, it, expect, afterEach } from 'vitest';
import { isJSDOM } from '#test-utils';
import { findScrollContainer } from './findScrollContainer';

const created: HTMLElement[] = [];

function makeEl(overflow?: { overflowY?: string; overflowX?: string }): HTMLDivElement {
  const el = document.createElement('div');
  if (overflow?.overflowY != null) {
    el.style.overflowY = overflow.overflowY;
  }
  if (overflow?.overflowX != null) {
    el.style.overflowX = overflow.overflowX;
  }
  created.push(el);
  return el;
}

afterEach(() => {
  for (const el of created) {
    el.remove();
  }
  created.length = 0;
});

describe('findScrollContainer', () => {
  it('returns the nearest scrollable ancestor', () => {
    const outer = makeEl({ overflowY: 'auto' });
    const middle = makeEl();
    const inner = makeEl();
    outer.appendChild(middle);
    middle.appendChild(inner);
    document.body.appendChild(outer);

    expect(findScrollContainer(inner, 'vertical')).toBe(outer);
  });

  it('picks the nearest scrollable when multiple ancestors are scrollable', () => {
    const outer = makeEl({ overflowY: 'auto' });
    const inner = makeEl({ overflowY: 'scroll' });
    const leaf = makeEl();
    outer.appendChild(inner);
    inner.appendChild(leaf);
    document.body.appendChild(outer);

    expect(findScrollContainer(leaf, 'vertical')).toBe(inner);
  });

  it('returns the start element itself when it is scrollable', () => {
    // The walk must include `start`, not skip to its parent.
    const outer = makeEl();
    const scrollable = makeEl({ overflowY: 'auto' });
    outer.appendChild(scrollable);
    document.body.appendChild(outer);

    expect(findScrollContainer(scrollable, 'vertical')).toBe(scrollable);
  });

  it('falls back to documentElement when no ancestor is scrollable', () => {
    const el = makeEl();
    document.body.appendChild(el);

    const result = findScrollContainer(el, 'vertical');
    // jsdom uses documentElement as the scrollingElement fallback.
    expect(result === document.scrollingElement || result === document.documentElement).toBe(true);
  });

  it('treats overflow-x: auto as horizontally scrollable', () => {
    const outer = makeEl({ overflowX: 'auto' });
    const leaf = makeEl();
    outer.appendChild(leaf);
    document.body.appendChild(outer);

    expect(findScrollContainer(leaf, 'horizontal')).toBe(outer);
  });

  it('treats overflow-x: scroll as horizontally scrollable', () => {
    const outer = makeEl({ overflowX: 'scroll' });
    const leaf = makeEl();
    outer.appendChild(leaf);
    document.body.appendChild(outer);

    expect(findScrollContainer(leaf, 'horizontal')).toBe(outer);
  });

  it('checks each axis on its own', () => {
    const outer = makeEl({ overflowY: 'auto' });
    const inner = makeEl({ overflowX: 'auto', overflowY: 'hidden' });
    const leaf = makeEl();
    outer.appendChild(inner);
    inner.appendChild(leaf);
    document.body.appendChild(outer);

    expect(findScrollContainer(leaf, 'horizontal')).toBe(inner);
    expect(findScrollContainer(leaf, 'vertical')).toBe(outer);
  });

  it('does not treat overflow: hidden as scrollable', () => {
    const outer = makeEl({ overflowY: 'hidden' });
    const leaf = makeEl();
    outer.appendChild(leaf);
    document.body.appendChild(outer);

    const result = findScrollContainer(leaf, 'vertical');
    expect(result).not.toBe(outer);
    expect(result === document.scrollingElement || result === document.documentElement).toBe(true);
  });

  it('crosses shadow-root boundaries to find a scrollable host', () => {
    const host = makeEl({ overflowY: 'auto' });
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const inner = document.createElement('div');
    shadow.appendChild(inner);

    expect(findScrollContainer(inner, 'vertical')).toBe(host);
  });

  // jsdom doesn't propagate the body's overflow to the viewport.
  describe.skipIf(isJSDOM)('with an overflow on the body', () => {
    afterEach(() => {
      document.documentElement.style.overflowY = '';
      document.body.style.overflowX = '';
      document.body.style.overflowY = '';
    });

    it.each([
      { name: 'overflow-y: scroll', overflowX: '', overflowY: 'scroll' },
      // The other axis then computes to `auto`.
      { name: 'overflow-x: hidden', overflowX: 'hidden', overflowY: '' },
    ])(
      'falls back to the scrolling element when the page scrolls through $name on the body',
      ({ overflowX, overflowY }) => {
        document.body.style.overflowX = overflowX;
        document.body.style.overflowY = overflowY;
        const el = makeEl();
        document.body.appendChild(el);

        expect(findScrollContainer(el, 'vertical')).toBe(document.scrollingElement);
      },
    );

    it('returns the body when the root element has an overflow of its own', () => {
      document.documentElement.style.overflowY = 'auto';
      document.body.style.overflowY = 'scroll';
      const el = makeEl();
      document.body.appendChild(el);

      expect(findScrollContainer(el, 'vertical')).toBe(document.body);
    });
  });
});
