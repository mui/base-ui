import { expect, describe, it } from 'vitest';
import { RenderedItems } from './renderedItems';

describe('RenderedItems', () => {
  it('has no item at a position that is still registering', () => {
    const rendered = new RenderedItems();
    rendered.replaceAll([{ index: 1, value: undefined, disabled: false, label: undefined }]);

    expect(rendered.has(0)).toBe(false);
    expect(rendered.has(1)).toBe(true);
    expect(rendered.isDisabled(0)).toBe(false);
    expect(rendered.indexOf(undefined)).toBe(1);
  });
});
