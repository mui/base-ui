import { afterEach, describe, expect, it } from 'vitest';
import { findScrollableAncestor } from './scrollable';

describe('findScrollableAncestor', () => {
  function container(parent: HTMLElement, height: number, scrollHeight = height) {
    const element = parent.appendChild(document.createElement('div'));
    element.style.overflowY = 'auto';
    Object.defineProperties(element, {
      clientHeight: { value: height },
      scrollHeight: { value: scrollHeight },
    });
    return element;
  }

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('prefers a scrolling drawer root over a closer container that only has room for slack', () => {
    const root = container(document.body, 100, 200);
    const inner = container(root, 80);

    expect(findScrollableAncestor(inner, root, 'keyboard')).toBe(root);
    expect(findScrollableAncestor(inner, root, 'vertical')).toBeNull();
  });

  it('uses the closest sized container for keyboard slack when none scroll yet', () => {
    const root = container(document.body, 100);
    const inner = container(root, 80);
    const empty = container(inner, 0);

    expect(findScrollableAncestor(empty, root, 'keyboard')).toBe(inner);
    expect(findScrollableAncestor(empty, root, 'vertical')).toBeNull();
  });
});
