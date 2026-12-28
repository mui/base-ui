import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isJSDOM } from '#test-utils';
import type { UseAnchorPositioningParameters } from '../../../internals/useAnchorPositioning';
import { computePosition } from './computePosition';
import type { Align, PhysicalSide } from './types';

describe('computePosition', () => {
  let anchor: HTMLElement;
  let positioner: HTMLElement;

  // A 100x20 anchor 20px above the bottom of the viewport and a 50x40 positioner: it fits above,
  // not below.
  beforeEach(() => {
    anchor = document.createElement('div');
    positioner = document.createElement('div');
    anchor.style.cssText = `position: absolute; left: 100px; top: ${
      window.innerHeight - 40
    }px; width: 100px; height: 20px;`;
    positioner.style.cssText = 'position: absolute; left: 0; top: 0; width: 50px; height: 40px;';
    document.body.append(anchor, positioner);
  });

  afterEach(() => {
    document.body.replaceChildren();
    document.body.removeAttribute('style');
  });

  async function compute(
    side: PhysicalSide,
    align: Align,
    params: Partial<UseAnchorPositioningParameters> = {},
    arrow: Element | null = null,
  ) {
    const [
      renderedSide,
      renderedAlign,
      anchorHidden,
      arrowLeft,
      arrowTop,
      arrowUncentered,
      ,
      ,
      ,
      ,
      transform,
    ] = await computePosition(
      anchor,
      positioner,
      arrow,
      side,
      align,
      false,
      {
        side,
        align,
        collisionAvoidance: { fallbackAxisSide: 'none' },
        ...params,
      } as UseAnchorPositioningParameters,
      () => true,
    );
    return {
      side: renderedSide,
      align: renderedAlign,
      anchorHidden,
      arrowLeft,
      arrowTop,
      arrowUncentered,
      transform,
    };
  }

  function appendContainer(style: string) {
    const container = document.createElement('div');
    container.style.cssText = style;
    document.body.append(container);
    return container;
  }

  it('reports a detached anchor as hidden', async () => {
    anchor.remove();

    expect((await compute('bottom', 'center')).anchorHidden).toBe(true);
  });

  describe.skipIf(isJSDOM)('layout', () => {
    it('places the positioner next to the anchor', async () => {
      expect(await compute('right', 'end', { sideOffset: 5 })).toMatchObject({
        side: 'right',
        align: 'end',
        anchorHidden: false,
        transform: `translate(205px, ${window.innerHeight - 60}px)`,
      });
    });

    it.each([
      { dpr: 1, transform: 'translate(72px, 10px)' },
      { dpr: 1.25, transform: 'translate(71.2px, 10.4px)' },
      { dpr: 2, transform: 'translate(71.5px, 10.5px)' },
    ])('rounds the position to device pixels at a ratio of $dpr', async ({ dpr, transform }) => {
      vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(dpr);
      anchor.style.cssText =
        'position: absolute; left: 71.5px; top: 0; width: 100px; height: 10.3px;';

      expect((await compute('bottom', 'start')).transform).toBe(transform);
    });

    it('flips to the side that fits', async () => {
      expect(await compute('bottom', 'center')).toMatchObject({
        side: 'top',
        transform: `translate(125px, ${window.innerHeight - 80}px)`,
      });
    });

    it('keeps the popup attached to a visible anchor at the right edge at 80% CSS zoom', async () => {
      document.body.style.zoom = '0.8';
      anchor.style.cssText = 'position: fixed; right: 10px; top: 100px; width: 20px; height: 20px;';

      const { anchorHidden, transform } = await compute('bottom', 'center');
      positioner.style.transform = transform ?? '';

      expect(anchorHidden).toBe(false);
      expect(positioner.getBoundingClientRect().right).toBeGreaterThanOrEqual(
        anchor.getBoundingClientRect().right,
      );
    });

    it('keeps the side when it may not be avoided', async () => {
      expect(
        (await compute('bottom', 'center', { collisionAvoidance: { side: 'none' } })).side,
      ).toBe('bottom');
    });

    it('sizes the positioner to the space on its side', async () => {
      positioner.style.maxHeight = 'var(--available-height)';

      await compute('bottom', 'center', {
        collisionPadding: 0,
        collisionAvoidance: { side: 'none' },
      });

      expect(positioner.offsetHeight).toBe(20);
    });

    it('accepts a capped side once the positioner has been sized', async () => {
      // 150px above the anchor and 100px below it.
      const container = appendContainer(
        'position: absolute; top: 0; left: 0; width: 300px; height: 270px; overflow: hidden;',
      );
      anchor.style.top = '150px';
      container.append(anchor, positioner);

      // It fits exactly within the padding, but not within the extra pixels flip asks for.
      positioner.style.height = '95px';
      expect((await compute('bottom', 'center')).side).toBe('top');

      // The available size makes it that tall.
      positioner.style.height = 'min(98px, var(--available-height))';
      positioner.style.setProperty('--available-height', '90px');
      expect((await compute('bottom', 'center')).side).toBe('bottom');
      expect(positioner.offsetHeight).toBe(95);
    });

    it('moves an aligned positioner so its arrow reaches a narrow anchor', async () => {
      const arrow = document.createElement('div');
      arrow.style.cssText = 'position: absolute; width: 10px; height: 10px;';
      positioner.append(arrow);
      anchor.style.width = '10px';

      const result = await compute('top', 'start', { arrowPadding: 10 }, arrow);

      // The arrow is centered on the anchor at 105px.
      expect(result.transform).toBe(`translate(90px, ${window.innerHeight - 80}px)`);
      expect(result.arrowLeft).toBe(10);
      expect(result.arrowTop).toBe(undefined);
      expect(result.arrowUncentered).toBe(false);
    });

    it.each([
      { edge: 'top', inside: '-19px', outside: '-20px' },
      { edge: 'bottom', inside: '-19px', outside: '-20px' },
      { edge: 'left', inside: '-99px', outside: '-100px' },
      { edge: 'right', inside: '-99px', outside: '-100px' },
    ])(
      'reports an anchor past the $edge of the viewport as hidden',
      async ({ edge, inside, outside }) => {
        anchor.style.cssText =
          'position: fixed; left: auto; top: auto; width: 100px; height: 20px;';

        anchor.style.setProperty(edge, inside);
        expect((await compute('bottom', 'center')).anchorHidden).toBe(false);

        anchor.style.setProperty(edge, outside);
        expect((await compute('bottom', 'center')).anchorHidden).toBe(true);
      },
    );

    it('reports an anchor that its scroll container clips as hidden', async () => {
      const scroller = appendContainer('position: relative; overflow: auto; height: 100px;');
      anchor.style.top = '120px';
      scroller.append(anchor);
      expect((await compute('bottom', 'center')).anchorHidden).toBe(true);

      scroller.scrollTop = 40;
      expect((await compute('bottom', 'center')).anchorHidden).toBe(false);
    });
  });
});
