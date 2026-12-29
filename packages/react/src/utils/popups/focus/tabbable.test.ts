import { afterEach, it, expect, vi } from 'vitest';
import { isJSDOM } from '#test-utils';
import { visuallyHidden, visuallyHiddenInput } from '@base-ui/utils/visuallyHidden';
import {
  disableFocusInside,
  enableFocusInside,
  getTabbableNearElement,
  isTabbable,
  tabbable,
} from './tabbable';

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

it('includes basic tabbable controls and excludes hidden inputs', () => {
  const button = document.createElement('button');
  const input = document.createElement('input');
  const hiddenInput = document.createElement('input');

  hiddenInput.type = 'hidden';
  document.body.append(button, input, hiddenInput);

  expect(tabbable(document.body)).toEqual([button, input]);
});

it.skipIf(isJSDOM)(
  'finds tabbable controls in a form whose control name shadows a slot method',
  () => {
    const form = document.createElement('form');
    const input = document.createElement('input');
    const button = document.createElement('button');

    // Named controls are exposed as properties of their form.
    input.name = 'assignedElements';
    form.append(input, button);
    document.body.append(form);

    expect(tabbable(document.body)).toEqual([input, button]);
  },
);

// jsdom doesn't let a form's named controls shadow its built-in properties.
it.skipIf(isJSDOM).each([
  { name: 'assignedSlot', type: 'text', container: 'the page' },
  { name: 'assignedSlot', type: 'hidden', container: 'the page' },
  { name: 'parentElement', type: 'text', container: 'the page' },
  { name: 'parentElement', type: 'hidden', container: 'the page' },
  { name: 'parentNode', type: 'text', container: 'the page' },
  { name: 'parentNode', type: 'text', container: 'a shadow root' },
  { name: 'getRootNode', type: 'text', container: 'a shadow root' },
])(
  'walks out of a form inside $container with a $type control named $name',
  ({ name, type, container }) => {
    const form = document.createElement('form');
    const input = document.createElement('input');
    const button = document.createElement('button');
    input.name = name;
    input.type = type;
    form.append(input, button);

    if (container === 'a shadow root') {
      const host = document.createElement('div');
      host.attachShadow({ mode: 'open' }).append(form);
      document.body.append(host);
    } else {
      document.body.append(form);
    }

    expect(Reflect.get(form, name)).toBe(input);

    // An endless walk would hang the browser, so make it throw instead.
    const { matches } = Element.prototype;
    let calls = 0;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function limitedMatches(
      this: Element,
      selector: string,
    ) {
      calls += 1;
      if (calls > 10_000) {
        throw new Error('Endless walk');
      }
      return matches.call(this, selector);
    });

    expect(tabbable(document.body)).toEqual(type === 'hidden' ? [button] : [input, button]);
  },
);

it.skipIf(isJSDOM)(
  'restores the tab order around a form with a control named `hasAttribute`',
  () => {
    const button = document.createElement('button');
    const form = document.createElement('form');
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = 'hasAttribute';
    form.append(input);
    document.body.append(button, form);

    expect(Reflect.get(form, 'hasAttribute')).toBe(input);

    disableFocusInside(document.body);
    expect(button).toHaveAttribute('tabindex', '-1');

    enableFocusInside(document.body);
    expect(button).not.toHaveAttribute('tabindex');
  },
);

it.each([
  { name: 'from inside it', getContainer: (form: HTMLFormElement) => form },
  { name: 'from outside it', getContainer: () => document.body },
])(
  'finds tabbable controls $name in a form whose control name shadows `matches`',
  ({ getContainer }) => {
    const form = document.createElement('form');
    const input = document.createElement('input');
    const button = document.createElement('button');
    input.name = 'matches';
    form.append(input, button);
    document.body.append(form);
    if (isJSDOM) {
      // jsdom doesn't expose named controls as properties of their form.
      Object.defineProperty(form, 'matches', { value: input });
    }

    expect(tabbable(getContainer(form))).toEqual([input, button]);
  },
);

it.skipIf(isJSDOM)(
  'finds and toggles the controls of a form with a control named `children`',
  () => {
    const form = document.createElement('form');
    const input = document.createElement('input');
    const button = document.createElement('button');

    input.name = 'children';
    form.tabIndex = 0;
    form.append(input, button);
    document.body.append(form);

    expect(Reflect.get(form, 'children')).toBe(input);
    expect(tabbable(document.body)).toEqual([form, input, button]);

    disableFocusInside(document.body);
    expect(tabbable(document.body)).toEqual([]);

    enableFocusInside(document.body);
    expect(tabbable(document.body)).toEqual([form, input, button]);
  },
);

it('includes embedded focusable elements in the tab order', () => {
  const iframe = document.createElement('iframe');

  document.body.append(iframe);

  expect(tabbable(document.body)).toContain(iframe);
});

it('excludes disabled controls from the tab order', () => {
  const enabledButton = document.createElement('button');
  const disabledButton = document.createElement('button');

  disabledButton.disabled = true;
  document.body.append(enabledButton, disabledButton);

  expect(tabbable(document.body)).toEqual([enabledButton]);
});

it('includes slotted light DOM elements in the tab order', () => {
  const host = document.createElement('div');
  const shadowRoot = host.attachShadow({ mode: 'open' });
  const slot = document.createElement('slot');
  const button = document.createElement('button');

  shadowRoot.appendChild(slot);
  host.appendChild(button);
  document.body.appendChild(host);

  expect(tabbable(document.body)).toContain(button);
});

it('excludes unslotted light DOM elements from a shadow host tab order', () => {
  const host = document.createElement('div');
  const shadowRoot = host.attachShadow({ mode: 'open' });
  const shadowButton = document.createElement('button');
  const hiddenLightButton = document.createElement('button');

  shadowRoot.appendChild(shadowButton);
  host.appendChild(hiddenLightButton);
  document.body.appendChild(host);

  const tabbableElements = tabbable(document.body);

  expect(tabbableElements).toContain(shadowButton);
  expect(tabbableElements).not.toContain(hiddenLightButton);
});

it('keeps the summary tabbable but excludes closed details content', () => {
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  const button = document.createElement('button');

  summary.textContent = 'Summary';
  button.textContent = 'Hidden';
  details.append(summary, button);
  document.body.append(details);

  expect(tabbable(document.body)).toContain(summary);
  expect(tabbable(document.body)).not.toContain(button);
});

it('keeps only the first summary tabbable and includes details without a summary', () => {
  const closedDetails = document.createElement('details');
  const closedSummary = document.createElement('summary');
  const hiddenButton = document.createElement('button');
  const openDetails = document.createElement('details');
  const openSummary = document.createElement('summary');
  const ignoredSummary = document.createElement('summary');
  const visibleButton = document.createElement('button');
  const summarylessDetails = document.createElement('details');

  openDetails.open = true;

  closedSummary.textContent = 'closed';
  openSummary.textContent = 'open';
  ignoredSummary.textContent = 'ignored';

  closedDetails.append(closedSummary, hiddenButton);
  openDetails.append(openSummary, ignoredSummary, visibleButton);
  summarylessDetails.textContent = 'summaryless';

  document.body.append(closedDetails, openDetails, summarylessDetails);

  expect(tabbable(document.body)).toEqual([
    closedSummary,
    openSummary,
    visibleButton,
    summarylessDetails,
  ]);
});

it('keeps aria-disabled elements in the tab order', () => {
  const element = document.createElement('div');

  element.tabIndex = 0;
  element.setAttribute('aria-disabled', 'true');
  document.body.append(element);

  expect(isTabbable(element)).toBe(true);
  expect(tabbable(document.body)).toContain(element);
});

it('excludes elements hidden with CSS visibility from the tab order', () => {
  const button = document.createElement('button');

  button.style.visibility = 'hidden';
  document.body.append(button);

  expect(isTabbable(button)).toBe(false);
  expect(tabbable(document.body)).not.toContain(button);
});

it('keeps descendants of display: contents ancestors in the tab order', () => {
  const wrapper = document.createElement('div');
  const dialog = document.createElement('div');
  const button = document.createElement('button');

  wrapper.style.display = 'contents';
  Object.defineProperty(wrapper, 'checkVisibility', {
    configurable: true,
    value: () => false,
  });
  dialog.setAttribute('role', 'dialog');
  dialog.append(button);
  wrapper.append(dialog);
  document.body.append(wrapper);

  expect(isTabbable(button)).toBe(true);
  expect(tabbable(document.body)).toContain(button);
});

it.skipIf(isJSDOM)(
  'keeps visible descendants of display: contents ancestors in the tab order in Chromium',
  () => {
    const wrapper = document.createElement('div');
    const button = document.createElement('button');

    wrapper.style.display = 'contents';
    wrapper.tabIndex = 0;
    wrapper.append(button);
    document.body.append(wrapper);

    expect(isTabbable(wrapper)).toBe(false);
    expect(isTabbable(button)).toBe(true);
    expect(tabbable(document.body)).toContain(button);
    expect(tabbable(document.body)).not.toContain(wrapper);
  },
);

it('excludes descendants of hidden display: contents ancestors from the tab order', () => {
  const wrapper = document.createElement('div');
  const button = document.createElement('button');

  wrapper.style.display = 'contents';
  wrapper.style.visibility = 'hidden';
  wrapper.append(button);
  document.body.append(wrapper);

  expect(isTabbable(button)).toBe(false);
  expect(tabbable(document.body)).not.toContain(button);
});

it('keeps descendants that override ancestor visibility in the tab order', () => {
  const wrapper = document.createElement('div');
  const button = document.createElement('button');

  wrapper.style.visibility = 'hidden';
  button.style.visibility = 'visible';
  wrapper.append(button);
  document.body.append(wrapper);

  expect(isTabbable(button)).toBe(true);
  expect(tabbable(document.body)).toContain(button);
});

it('excludes display: contents candidates when checkVisibility reports them hidden', () => {
  const button = document.createElement('button');

  button.style.display = 'contents';
  Object.defineProperty(button, 'checkVisibility', {
    configurable: true,
    value: () => false,
  });
  document.body.append(button);

  expect(isTabbable(button)).toBe(false);
  expect(tabbable(document.body)).not.toContain(button);
});

it('excludes display: contents candidates when checkVisibility is unavailable', () => {
  const button = document.createElement('button');

  button.style.display = 'contents';
  Object.defineProperty(button, 'checkVisibility', {
    configurable: true,
    value: undefined,
  });
  document.body.append(button);

  expect(isTabbable(button)).toBe(false);
  expect(tabbable(document.body)).not.toContain(button);
});

it('excludes descendants of display: none ancestors from the tab order', () => {
  const wrapper = document.createElement('div');
  const button = document.createElement('button');

  wrapper.style.display = 'none';
  wrapper.append(button);
  document.body.append(wrapper);

  expect(isTabbable(button)).toBe(false);
  expect(tabbable(document.body)).not.toContain(button);
});

it.skipIf(isJSDOM)(
  'excludes descendants of block content-visibility:hidden ancestors from the tab order',
  () => {
    const wrapper = document.createElement('div');
    const button = document.createElement('button');

    wrapper.style.setProperty('content-visibility', 'hidden');
    wrapper.append(button);
    document.body.append(wrapper);

    expect(isTabbable(button)).toBe(false);
    expect(tabbable(document.body)).not.toContain(button);
  },
);

it.skipIf(isJSDOM)(
  'keeps descendants of display: contents content-visibility:hidden ancestors in the tab order',
  () => {
    const wrapper = document.createElement('div');
    const button = document.createElement('button');

    wrapper.style.display = 'contents';
    wrapper.style.setProperty('content-visibility', 'hidden');
    wrapper.append(button);
    document.body.append(wrapper);

    expect(isTabbable(button)).toBe(true);
    expect(tabbable(document.body)).toContain(button);
  },
);

it.skipIf(isJSDOM)(
  'keeps descendants of inline content-visibility:hidden ancestors in the tab order',
  () => {
    const wrapper = document.createElement('div');
    const button = document.createElement('button');

    wrapper.style.display = 'inline';
    wrapper.style.setProperty('content-visibility', 'hidden');
    wrapper.append(button);
    document.body.append(wrapper);

    expect(isTabbable(button)).toBe(true);
    expect(tabbable(document.body)).toContain(button);
  },
);

it.skipIf(isJSDOM)('keeps content-visibility:hidden candidates in the tab order', () => {
  const button = document.createElement('button');

  button.style.setProperty('content-visibility', 'hidden');
  document.body.append(button);

  expect(isTabbable(button)).toBe(true);
  expect(tabbable(document.body)).toContain(button);
});

it.skipIf(isJSDOM)('keeps zero-size elements in the tab order', () => {
  const element = document.createElement('div');

  element.tabIndex = 0;
  element.style.width = '0';
  element.style.height = '0';
  element.style.padding = '0';
  element.style.border = '0';
  document.body.append(element);

  expect(isTabbable(element)).toBe(true);
  expect(tabbable(document.body)).toContain(element);
});

it('keeps visuallyHidden elements in the tab order', () => {
  const button = document.createElement('button');

  Object.assign(button.style, visuallyHidden);
  document.body.append(button);

  expect(isTabbable(button)).toBe(true);
  expect(tabbable(document.body)).toContain(button);
});

it('keeps visuallyHiddenInput elements in the tab order', () => {
  const input = document.createElement('input');

  input.type = 'checkbox';
  Object.assign(input.style, visuallyHiddenInput);
  document.body.append(input);

  expect(isTabbable(input)).toBe(true);
  expect(tabbable(document.body)).toContain(input);
});

it('keeps only the checked radio in a named group', () => {
  const firstRadio = document.createElement('input');
  const checkedRadio = document.createElement('input');
  const button = document.createElement('button');

  firstRadio.type = 'radio';
  firstRadio.name = 'group';
  checkedRadio.type = 'radio';
  checkedRadio.name = 'group';
  checkedRadio.checked = true;

  document.body.append(firstRadio, checkedRadio, button);

  const tabbableElements = tabbable(document.body);

  expect(tabbableElements).not.toContain(firstRadio);
  expect(tabbableElements).toContain(checkedRadio);
  expect(tabbableElements).toContain(button);
});

it('keeps only the first radio when a named group has no checked item', () => {
  const firstRadio = document.createElement('input');
  const secondRadio = document.createElement('input');

  firstRadio.type = 'radio';
  firstRadio.name = 'group';
  secondRadio.type = 'radio';
  secondRadio.name = 'group';

  document.body.append(firstRadio, secondRadio);

  const tabbableElements = tabbable(document.body);

  expect(tabbableElements).toContain(firstRadio);
  expect(tabbableElements).not.toContain(secondRadio);
});

it('keeps radios with the same name in different forms in separate groups', () => {
  const radios = [1, 2].map(() => {
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'group';

    const form = document.createElement('form');
    form.append(radio);
    document.body.append(form);

    return radio;
  });

  expect(tabbable(document.body)).toEqual(radios);
});

it('treats slotted elements inside inert shadow content as untabbable', () => {
  const host = document.createElement('div');
  const shadowRoot = host.attachShadow({ mode: 'open' });
  const wrapper = document.createElement('div');
  const slot = document.createElement('slot');
  const button = document.createElement('button');

  wrapper.setAttribute('inert', '');
  wrapper.appendChild(slot);
  shadowRoot.appendChild(wrapper);
  host.appendChild(button);
  document.body.appendChild(host);

  expect(tabbable(document.body)).not.toContain(button);
});

it.each(['shadow', 'slot'] as const)(
  'finds adjacent controls around a non-tabbable anchor in a %s tree',
  (type) => {
    const before = document.createElement('button');
    const after = document.createElement('button');
    const host = document.createElement('div');
    const shadowRoot = host.attachShadow({ mode: 'open' });
    const anchor = document.createElement('button');
    anchor.tabIndex = -1;
    if (type === 'slot') {
      shadowRoot.appendChild(document.createElement('slot'));
      host.appendChild(anchor);
    } else {
      shadowRoot.appendChild(anchor);
    }
    document.body.append(before, host, after);

    expect(getTabbableNearElement(anchor, -1)).toBe(before);
    expect(getTabbableNearElement(anchor, 1)).toBe(after);
    expect(tabbable(document.body)).toEqual([before, after]);
    expect(anchor.tabIndex).toBe(-1);
  },
);

it('finds adjacent controls around a disabled anchor', () => {
  const before = document.createElement('button');
  const anchor = document.createElement('button');
  const after = document.createElement('button');
  anchor.disabled = true;
  document.body.append(before, anchor, after);

  expect(getTabbableNearElement(anchor, -1)).toBe(before);
  expect(getTabbableNearElement(anchor, 1)).toBe(after);
});

it('does not choose a destination when the anchor is absent from the composed tree', () => {
  document.body.appendChild(document.createElement('button'));
  const detachedAnchor = document.createElement('button');

  expect(getTabbableNearElement(detachedAnchor, -1)).toBe(null);
  expect(getTabbableNearElement(detachedAnchor, 1)).toBe(null);
});

it.each([
  [false, 1],
  [false, -1],
  [true, 1],
  [true, -1],
] as const)(
  'does not let a disabled radio anchor suppress its peer when checked=%s and direction=%s',
  (checked, direction) => {
    const anchor = document.createElement('input');
    const peer = document.createElement('input');
    const other = document.createElement('button');
    anchor.type = 'radio';
    peer.type = 'radio';
    anchor.name = 'group';
    peer.name = 'group';
    anchor.disabled = true;
    anchor.checked = checked;
    document.body.append(...(direction === 1 ? [anchor, peer, other] : [other, peer, anchor]));

    expect(tabbable(document.body)).toEqual(direction === 1 ? [peer, other] : [other, peer]);
    expect(getTabbableNearElement(anchor, direction)).toBe(peer);
    expect(getTabbableNearElement(anchor, direction === 1 ? -1 : 1)).toBe(other);
  },
);

it('restores the tab order of SVG links', () => {
  document.body.innerHTML = '<div><svg><a href="#"><text>Link</text></a></svg></div>';
  const container = document.querySelector('div')!;
  const link = document.querySelector('a')!;

  disableFocusInside(container);
  expect(link).toHaveAttribute('tabindex', '-1');

  enableFocusInside(container);
  expect(link).not.toHaveAttribute('tabindex');
});

it('finds the neighbours of a focus guard made untabbable by inert', () => {
  const first = document.createElement('button');
  const before = document.createElement('button');
  const container = document.createElement('div');
  const guard = document.createElement('span');
  const after = document.createElement('button');
  const last = document.createElement('button');
  guard.tabIndex = 0;
  container.setAttribute('inert', '');
  container.append(guard);
  document.body.append(first, before, container, after, last);
  guard.focus();

  // The search starts from the anchor, not from the focused element.
  expect(getTabbableNearElement(guard, 1)).toBe(after);
  expect(getTabbableNearElement(guard, -1)).toBe(before);
});

it.each([1, -1] as const)(
  'wraps around the end of the document only when allowed in direction=%s',
  (direction) => {
    const anchor = document.createElement('span');
    const near = document.createElement('button');
    const far = document.createElement('button');
    anchor.tabIndex = 0;
    document.body.append(...(direction === 1 ? [far, near, anchor] : [anchor, near, far]));

    expect(getTabbableNearElement(anchor, direction)).toBe(far);
    expect(getTabbableNearElement(anchor, direction, [], false)).toBe(null);
  },
);

it('falls back to the anchor only when wrapping finds nothing else tabbable', () => {
  const anchor = document.createElement('span');
  const excluded = document.createElement('div');
  anchor.tabIndex = 0;
  excluded.append(document.createElement('button'));
  document.body.append(excluded, anchor);

  expect(getTabbableNearElement(anchor, 1, [excluded])).toBe(anchor);
  expect(getTabbableNearElement(anchor, -1, [excluded], false)).toBe(null);
});

it('does not measure unrelated controls when searching for a nearby tab stop', () => {
  const anchor = document.createElement('button');
  const next = document.createElement('input');
  const unrelated = document.createElement('input');
  const checkVisibility = vi.fn(() => true);
  unrelated.checkVisibility = checkVisibility;
  document.body.append(anchor, next, unrelated);
  expect(getTabbableNearElement(anchor, 1)).toBe(next);
  expect(checkVisibility).not.toHaveBeenCalled();
});

it('measures a radio group at most once in addition to visiting its members', () => {
  const anchor = document.createElement('button');
  const checkVisibility = vi.fn(() => true);
  const radios = Array.from({ length: 10 }, () => {
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'group';
    radio.checkVisibility = checkVisibility;
    return radio;
  });
  const last = radios[radios.length - 1];
  last.checked = true;
  document.body.append(anchor, ...radios);
  expect(getTabbableNearElement(anchor, 1)).toBe(last);
  expect(checkVisibility.mock.calls.length).toBeLessThanOrEqual(radios.length * 2);
});
