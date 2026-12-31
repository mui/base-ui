import { afterEach, describe, expect, it } from 'vitest';
import { adaptiveOrigin } from './adaptiveOrigin';

const dimensions = { width: 324.25, height: 100.25 };

function createPositioner(transitionDuration: string) {
  const positioner = document.createElement('div');
  positioner.style.transitionDuration = transitionDuration;
  document.body.append(positioner);
  return positioner;
}

describe('adaptiveOrigin', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it.each(['top', 'bottom', 'left', 'right'] as const)(
    'positions a %s placement from the start edges without a transition',
    (side) => {
      expect(adaptiveOrigin(createPositioner('0s'), side, 72, 10, dimensions)).toEqual([72, 10]);
    },
  );

  it.each([
    { name: 'bottom', expected: [72, 10] },
    { name: 'right', expected: [72, 10] },
    { name: 'top', expected: [72, undefined, undefined, 'calc(100% - 110.25px)'] },
    { name: 'left', expected: [undefined, 10, 'calc(100% - 396.25px)'] },
  ] as const)(
    'positions a transitioning $name placement from the edge that faces the anchor',
    ({ name, expected }) => {
      expect(adaptiveOrigin(createPositioner('0.2s'), name, 72, 10, dimensions)).toEqual(expected);
    },
  );
});
