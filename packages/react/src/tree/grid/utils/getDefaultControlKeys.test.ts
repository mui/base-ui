import { describe, expect, it } from 'vitest';
import {
  ACTION_CONTROL_KEYS,
  WIDGET_CONTROL_KEYS,
  getDefaultControlKeys,
} from './getDefaultControlKeys';

/** Parses `html` into a container, and returns the element marked `data-target`. */
function target(html: string) {
  const container = document.createElement('div');
  container.innerHTML = html;
  return { container, element: container.querySelector('[data-target]')! };
}

const TEXT_FIELD_KEYS = {
  horizontal: 'tree',
  vertical: 'tree',
  homeEnd: 'control',
  escape: 'tree',
} as const;

describe('getDefaultControlKeys', () => {
  it.each([
    { name: 'a button', html: '<button data-target>Edit</button>', keys: ACTION_CONTROL_KEYS },
    { name: 'a link', html: '<a href="#" data-target>Open</a>', keys: ACTION_CONTROL_KEYS },
    {
      name: 'a switch',
      html: '<span role="switch" tabindex="0" data-target></span>',
      keys: ACTION_CONTROL_KEYS,
    },
    {
      name: 'a checkbox input',
      html: '<input type="checkbox" data-target />',
      keys: ACTION_CONTROL_KEYS,
    },
    {
      name: 'a submit input',
      html: '<input type="submit" data-target />',
      keys: ACTION_CONTROL_KEYS,
    },
    { name: 'a text input', html: '<input data-target />', keys: TEXT_FIELD_KEYS },
    {
      name: 'a search input with a value',
      html: '<input type="search" value="query" data-target />',
      keys: { ...TEXT_FIELD_KEYS, escape: 'control' },
    },
    {
      name: 'an empty search input',
      html: '<input type="search" data-target />',
      keys: TEXT_FIELD_KEYS,
    },
    {
      name: 'an email input, whose caret is hidden',
      html: '<input type="email" data-target />',
      keys: { ...TEXT_FIELD_KEYS, horizontal: 'control' },
    },
    {
      name: 'a number input',
      html: '<input type="number" data-target />',
      keys: { ...TEXT_FIELD_KEYS, horizontal: 'control', vertical: 'control' },
    },
    {
      name: 'a text input with suggestions',
      html: '<input list="options" data-target />',
      keys: { ...TEXT_FIELD_KEYS, vertical: 'control' },
    },
    {
      name: 'a combobox input',
      html: '<input role="combobox" aria-haspopup="listbox" data-target />',
      keys: { ...TEXT_FIELD_KEYS, vertical: 'control' },
    },
    {
      name: 'a textarea',
      html: '<textarea data-target></textarea>',
      keys: { ...TEXT_FIELD_KEYS, vertical: 'control' },
    },
    {
      name: 'a radio input',
      html: '<input type="radio" data-target />',
      keys: { ...TEXT_FIELD_KEYS, horizontal: 'control', vertical: 'control' },
    },
    { name: 'a select', html: '<select data-target></select>', keys: WIDGET_CONTROL_KEYS },
    {
      name: 'an editable element',
      html: '<div contenteditable="true" data-target></div>',
      keys: WIDGET_CONTROL_KEYS,
    },
    {
      name: 'a select trigger',
      html: '<div role="combobox" aria-haspopup="listbox" tabindex="0" data-target></div>',
      keys: { ...ACTION_CONTROL_KEYS, vertical: 'control' },
    },
    {
      name: 'a menu trigger',
      html: '<button aria-haspopup="menu" data-target>More</button>',
      keys: { ...ACTION_CONTROL_KEYS, vertical: 'control' },
    },
    {
      name: 'a dialog trigger',
      html: '<button aria-haspopup="dialog" data-target>Share</button>',
      keys: ACTION_CONTROL_KEYS,
    },
    {
      name: 'a slider',
      html: '<div role="slider" tabindex="0" data-target></div>',
      keys: WIDGET_CONTROL_KEYS,
    },
    {
      name: 'a radio in a radio group',
      html: '<div role="radiogroup"><button role="radio" data-target>A</button></div>',
      keys: WIDGET_CONTROL_KEYS,
    },
  ] as const)('$name', ({ html, keys }) => {
    const { container, element } = target(html);
    expect(getDefaultControlKeys(element, container)).toEqual(keys);
  });

  it('looks for a composite widget around the control only inside the container', () => {
    const { element } = target(
      '<div role="toolbar"><div data-cell><button data-target>Bold</button></div></div>',
    );
    const cell = element.parentElement!;
    expect(getDefaultControlKeys(element, cell)).toEqual(ACTION_CONTROL_KEYS);
    expect(getDefaultControlKeys(element, cell.parentElement!.parentElement!)).toEqual(
      WIDGET_CONTROL_KEYS,
    );
  });
});
