import { expect, describe, it } from 'vitest';
import { RenderedItems } from './renderedItems';

function item(index: number, value: unknown, disabled = false, label?: string) {
  return { index, value, disabled, label };
}

describe('RenderedItems', () => {
  it('reads the items by position', () => {
    const rendered = new RenderedItems();
    rendered.replaceAll([item(1, 'b', true, 'Bee'), item(0, 'a')]);

    expect(rendered.size).toBe(2);
    expect(rendered.valueAt(1)).toBe('b');
    expect(rendered.indexOf('b')).toBe(1);
    expect(rendered.isDisabled(1)).toBe(true);
    expect(rendered.getLabel(1)).toBe('Bee');
    expect(rendered.getLabel(0)).toBe(undefined);
  });

  it('forgets the items that are no longer rendered', () => {
    const rendered = new RenderedItems();
    rendered.replaceAll([item(0, 'a'), item(1, 'b')]);

    rendered.replaceAll([item(0, 'b')]);

    expect(rendered.size).toBe(1);
    expect(rendered.indexOf('a')).toBe(-1);
    expect(rendered.has(1)).toBe(false);
  });

  it('is empty once no item is rendered', () => {
    const rendered = new RenderedItems();
    rendered.replaceAll([item(0, 'a')]);

    rendered.replaceAll([]);

    expect(rendered.size).toBe(0);
    expect(rendered.has(0)).toBe(false);
  });

  it('has no item at a position that is still registering', () => {
    const rendered = new RenderedItems();
    rendered.replaceAll([item(1, undefined)]);

    expect(rendered.has(0)).toBe(false);
    expect(rendered.has(1)).toBe(true);
    expect(rendered.isDisabled(0)).toBe(false);
    expect(rendered.indexOf(undefined)).toBe(1);
  });

  it('records the changed props of an item', () => {
    const rendered = new RenderedItems();
    rendered.replaceAll([item(0, 'a')]);

    rendered.set(0, { value: 'z', disabled: true, label: 'Zed' });

    expect(rendered.valueAt(0)).toBe('z');
    expect(rendered.isDisabled(0)).toBe(true);
    expect(rendered.getLabel(0)).toBe('Zed');
  });

  it('finds the first item whose value passes a test', () => {
    const rendered = new RenderedItems();
    rendered.replaceAll([item(0, 'a'), item(1, 'b'), item(2, 'c')]);

    expect(rendered.findIndex((value) => value !== 'a')).toBe(1);
    expect(rendered.findIndex((value) => value === 'z')).toBe(-1);
  });
});
