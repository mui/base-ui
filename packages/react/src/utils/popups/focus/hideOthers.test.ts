import { expect, afterEach, test } from 'vitest';
import { hideOthers } from './hideOthers';

afterEach(() => {
  document.body.innerHTML = '';
});

test('single call', () => {
  const other = document.createElement('div');
  document.body.appendChild(other);
  const target = document.createElement('div');
  document.body.appendChild(target);

  const cleanup = hideOthers([target]);

  expect(other.getAttribute('aria-hidden')).toBe('true');

  cleanup();

  expect(other.getAttribute('aria-hidden')).toBe(null);
});

test('multiple calls', () => {
  const other = document.createElement('div');
  document.body.appendChild(other);
  const target = document.createElement('div');
  document.body.appendChild(target);

  const cleanup = hideOthers([target]);

  expect(other.getAttribute('aria-hidden')).toBe('true');

  const nextTarget = document.createElement('div');
  document.body.appendChild(nextTarget);

  const nextCleanup = hideOthers([nextTarget]);

  expect(target.getAttribute('aria-hidden')).toBe('true');
  expect(nextTarget.getAttribute('aria-hidden')).toBe(null);

  document.body.removeChild(nextTarget);

  nextCleanup();

  expect(target.getAttribute('aria-hidden')).toBe(null);
  expect(other.getAttribute('aria-hidden')).toBe('true');

  cleanup();

  expect(other.getAttribute('aria-hidden')).toBe(null);

  document.body.appendChild(nextTarget);
});

test('out of order cleanup', () => {
  const other = document.createElement('div');
  document.body.appendChild(other);
  const target = document.createElement('div');
  target.setAttribute('data-testid', '');
  document.body.appendChild(target);

  const cleanup = hideOthers([target]);

  expect(other.getAttribute('aria-hidden')).toBe('true');

  const nextTarget = document.createElement('div');
  document.body.appendChild(nextTarget);

  const nextCleanup = hideOthers([nextTarget]);

  expect(target.getAttribute('aria-hidden')).toBe('true');
  expect(nextTarget.getAttribute('aria-hidden')).toBe(null);

  cleanup();

  expect(nextTarget.getAttribute('aria-hidden')).toBe(null);
  expect(target.getAttribute('aria-hidden')).toBe('true');
  expect(other.getAttribute('aria-hidden')).toBe('true');

  nextCleanup();

  expect(nextTarget.getAttribute('aria-hidden')).toBe(null);
  expect(other.getAttribute('aria-hidden')).toBe(null);
  expect(target.getAttribute('aria-hidden')).toBe(null);
});

test('preserves externally owned aria-hidden during overlapping aria-hidden locks', () => {
  const keep = document.createElement('div');
  const outside = document.createElement('div');
  outside.setAttribute('aria-hidden', 'true');
  document.body.append(keep, outside);

  let cleanupFirst: (() => void) | undefined;
  let cleanupSecond: (() => void) | undefined;

  try {
    cleanupFirst = hideOthers([keep]);
    cleanupSecond = hideOthers([keep]);

    expect(outside).toHaveAttribute('aria-hidden', 'true');

    cleanupFirst();
    cleanupFirst = undefined;

    expect(outside).toHaveAttribute('aria-hidden', 'true');

    cleanupSecond();
    cleanupSecond = undefined;

    expect(outside).toHaveAttribute('aria-hidden', 'true');
  } finally {
    cleanupSecond?.();
    cleanupFirst?.();
  }
});

test('re-reads externally owned aria-hidden once every lock has released', () => {
  const keep = document.createElement('div');
  const outside = document.createElement('div');
  document.body.append(keep, outside);

  const cleanupFirst = hideOthers([keep]);
  expect(outside).toHaveAttribute('aria-hidden', 'true');
  cleanupFirst();
  expect(outside).not.toHaveAttribute('aria-hidden');

  outside.setAttribute('aria-hidden', 'true');
  const cleanupSecond = hideOthers([keep]);
  cleanupSecond();
  expect(outside).toHaveAttribute('aria-hidden', 'true');

  outside.removeAttribute('aria-hidden');
  const cleanupThird = hideOthers([keep]);
  expect(outside).toHaveAttribute('aria-hidden', 'true');
  cleanupThird();
  expect(outside).not.toHaveAttribute('aria-hidden');
});

test('re-reads externally owned aria-hidden while an unrelated lock stays held', () => {
  const keep = document.createElement('div');
  const outside = document.createElement('div');
  outside.setAttribute('aria-hidden', 'true');
  document.body.append(keep, outside);

  // Keeps the lock count above zero so the bookkeeping is never reset wholesale.
  const cleanupHeld = hideOthers([keep, outside]);

  try {
    const cleanupFirst = hideOthers([keep]);
    cleanupFirst();
    expect(outside).toHaveAttribute('aria-hidden', 'true');

    outside.removeAttribute('aria-hidden');
    const cleanupSecond = hideOthers([keep]);
    expect(outside).toHaveAttribute('aria-hidden', 'true');
    cleanupSecond();
    expect(outside).not.toHaveAttribute('aria-hidden');
  } finally {
    cleanupHeld();
  }
});

test('leaves live regions, their ancestors, and scripts exposed', () => {
  const keep = document.createElement('div');
  const liveRegion = document.createElement('div');
  liveRegion.setAttribute('aria-live', 'polite');
  const liveWrapper = document.createElement('div');
  const nestedLiveRegion = document.createElement('div');
  nestedLiveRegion.setAttribute('aria-live', 'assertive');
  const liveSibling = document.createElement('div');
  liveWrapper.append(nestedLiveRegion, liveSibling);
  const script = document.createElement('script');
  document.body.append(keep, liveRegion, liveWrapper, script);

  const cleanup = hideOthers([keep]);

  expect(liveRegion).not.toHaveAttribute('aria-hidden');
  expect(liveWrapper).not.toHaveAttribute('aria-hidden');
  expect(nestedLiveRegion).not.toHaveAttribute('aria-hidden');
  expect(liveSibling).toHaveAttribute('aria-hidden', 'true');
  expect(script).not.toHaveAttribute('aria-hidden');

  cleanup();

  expect(liveSibling).not.toHaveAttribute('aria-hidden');
});

test('hides aria-live="off" regions regardless of case', () => {
  const keep = document.createElement('div');
  const offRegion = document.createElement('div');
  offRegion.setAttribute('aria-live', 'off');
  offRegion.append(document.createElement('button'));
  const upperCaseOffRegion = document.createElement('div');
  upperCaseOffRegion.setAttribute('aria-live', 'OFF');
  upperCaseOffRegion.append(document.createElement('button'));
  document.body.append(keep, offRegion, upperCaseOffRegion);

  const cleanup = hideOthers([keep]);

  expect(offRegion).toHaveAttribute('aria-hidden', 'true');
  expect(upperCaseOffRegion).toHaveAttribute('aria-hidden', 'true');

  cleanup();

  expect(offRegion).not.toHaveAttribute('aria-hidden');
  expect(upperCaseOffRegion).not.toHaveAttribute('aria-hidden');
});

test('keeps live regions nested in an aria-live="off" region exposed', () => {
  const keep = document.createElement('div');
  const offRegion = document.createElement('div');
  offRegion.setAttribute('aria-live', 'off');
  const nestedLiveRegion = document.createElement('div');
  nestedLiveRegion.setAttribute('aria-live', 'polite');
  const offSibling = document.createElement('button');
  offRegion.append(nestedLiveRegion, offSibling);
  document.body.append(keep, offRegion);

  const cleanup = hideOthers([keep]);

  expect(offRegion).not.toHaveAttribute('aria-hidden');
  expect(nestedLiveRegion).not.toHaveAttribute('aria-hidden');
  expect(offSibling).toHaveAttribute('aria-hidden', 'true');

  cleanup();

  expect(offSibling).not.toHaveAttribute('aria-hidden');
});

test('does not recurse infinitely with target inside anchor in shadow root', () => {
  const host = document.createElement('div');
  document.body.appendChild(host);

  const shadowRoot = host.attachShadow({ mode: 'open' });
  const anchor = document.createElement('a');
  anchor.href = 'https://floating-ui.com';

  const target = document.createElement('button');
  anchor.appendChild(target);
  shadowRoot.appendChild(anchor);

  // Infinite recursion would throw a RangeError here instead of returning.
  const cleanup = hideOthers([target]);

  // The host contains the target, so it must not have been hidden.
  expect(host).not.toHaveAttribute('aria-hidden');

  cleanup();
});

test('uses shadow root host as avoid element when parent chain includes anchor', () => {
  const outside = document.createElement('div');
  document.body.appendChild(outside);

  const host = document.createElement('div');
  document.body.appendChild(host);

  const shadowRoot = host.attachShadow({ mode: 'open' });
  const anchor = document.createElement('a');
  anchor.href = 'https://floating-ui.com';

  const target = document.createElement('button');
  anchor.appendChild(target);
  shadowRoot.appendChild(anchor);

  const cleanup = hideOthers([target]);

  expect(outside.getAttribute('aria-hidden')).toBe('true');
  expect(host.getAttribute('aria-hidden')).toBe(null);

  cleanup();

  expect(outside.getAttribute('aria-hidden')).toBe(null);
});
