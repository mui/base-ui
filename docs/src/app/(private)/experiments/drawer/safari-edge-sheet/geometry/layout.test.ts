import { describe, expect, it } from 'vitest';
import { drawerPath } from './drawer-path';
import { resolveSheetLayout } from './layout';
import type { SafariViewportMetrics } from './safari-layout';

const iPhone = { width: 402, height: 874, dpr: 3 };
const compact: SafariViewportMetrics = {
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Mobile/15E148 Safari/604.1',
  portrait: true,
  viewportWidth: 402,
  scale: 1,
  smallViewportHeight: 714,
  largeViewportHeight: 754,
  visualViewportHeight: 714,
  visualViewportOffsetTop: 0,
};

describe('resolveSheetLayout', () => {
  it.each([
    { mode: 'compact', small: 714, large: 754, visible: 714, frame: 812, overlap: 90, inset: 34 },
    { mode: 'bottom', small: 654, large: 754, visible: 654, frame: 812, overlap: 150, inset: 14 },
    { mode: 'top', small: 660, large: 874, visible: 660, frame: 752, overlap: 84, inset: 28 },
  ])(
    'aligns the physical edge in $mode Safari',
    ({ mode, small, large, visible, frame, overlap, inset }) => {
      const result = resolveSheetLayout(iPhone, {
        ...compact,
        smallViewportHeight: small,
        largeViewportHeight: large,
        visualViewportHeight: visible,
      });
      expect(result).toMatchObject({
        kind: 'edge',
        mode,
        frameBottom: frame,
        toolbarOverlap: overlap,
        toolbarSideInset: inset,
      });
    },
  );

  it('reduces footer clearance without moving the compact sheet when the toolbar collapses', () => {
    expect(resolveSheetLayout(iPhone, { ...compact, visualViewportHeight: 754 })).toMatchObject({
      kind: 'edge',
      frameBottom: 812,
      toolbarOverlap: 50,
    });
  });

  it('places the sheet above a keyboard or other substantial occlusion', () => {
    expect(
      resolveSheetLayout(iPhone, {
        ...compact,
        visualViewportHeight: 380,
        visualViewportOffsetTop: 44,
      }),
    ).toEqual({ kind: 'keyboard', bottom: 424 });
  });

  it.each([
    { name: 'zoom', changes: { scale: 1.25 } },
    { name: 'standalone', changes: { standalone: true } },
    { name: 'landscape', changes: { portrait: false } },
    { name: 'unrecognized toolbar measurements', changes: { smallViewportHeight: 701 } },
    { name: 'inconsistent visible bounds', changes: { visualViewportHeight: 830 } },
    { name: 'missing viewport', changes: { visualViewportHeight: undefined } },
    {
      name: 'another iPhone browser',
      changes: { userAgent: compact.userAgent.replace('Version/', 'CriOS/150 Version/') },
    },
  ])('uses the ordinary sheet for $name', ({ changes }) => {
    expect(resolveSheetLayout(iPhone, { ...compact, ...changes })).toBeNull();
  });

  it('uses the ordinary sheet for an uncalibrated display', () => {
    expect(resolveSheetLayout({ ...iPhone, height: 876 }, compact)).toBeNull();
  });

  it('draws a closed contour using the recognized device profile', () => {
    const layout = resolveSheetLayout(iPhone, compact);
    if (layout?.kind !== 'edge') {
      throw new Error('Expected the edge layout for this measured fixture');
    }
    const path = drawerPath(386, 400, layout.profile);
    expect(path).toMatch(/^M43 0.*Z$/);
    expect(path).not.toMatch(/NaN|Infinity/);
  });
});
