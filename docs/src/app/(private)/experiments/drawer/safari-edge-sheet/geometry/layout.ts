import { inferIPhone } from './iphone-corners';
import type { ScreenMetrics } from './iphone-corners';
import { getScreenCornerProfile } from './corner-profile';
import {
  getSafariDocumentTopInset,
  getSafariToolbarSideInset,
  inferSafariToolbarMode,
} from './safari-layout';
import type { SafariViewportMetrics } from './safari-layout';
import type { ScreenCornerProfile } from './screen-corner-profiles';

export const SHEET_GAP = 8;

export type SheetLayout =
  | { kind: 'keyboard'; bottom: number }
  | {
      kind: 'edge';
      mode: 'compact' | 'bottom' | 'top';
      frameBottom: number;
      toolbarOverlap: number;
      toolbarSideInset: number;
      profile: ScreenCornerProfile;
    };

export function resolveSheetLayout(
  screen: ScreenMetrics,
  metrics: SafariViewportMetrics,
): SheetLayout | null {
  // Other browsers, standalone apps, zoomed layouts and unknown iPhones use
  // the ordinary viewport-contained sheet. Never guess a physical boundary.
  if (
    !/\biPhone\b/.test(metrics.userAgent) ||
    /\b(?:CriOS|FxiOS|EdgiOS|OPiOS|GSA|DuckDuckGo|YaBrowser)\b/i.test(metrics.userAgent)
  ) {
    return null;
  }

  const device = inferIPhone({ ...screen, userAgent: metrics.userAgent });
  const mode = inferSafariToolbarMode(device, metrics);
  const profile = getScreenCornerProfile(device);
  if (mode === 'unknown' || !profile) {
    return null;
  }

  const viewportHeight = metrics.visualViewportHeight;
  const offsetTop = metrics.visualViewportOffsetTop ?? 0;
  if (
    viewportHeight === undefined ||
    !Number.isFinite(viewportHeight) ||
    !Number.isFinite(offsetTop) ||
    viewportHeight <= 0 ||
    offsetTop < 0
  ) {
    return null;
  }

  const visibleBottom = viewportHeight + offsetTop;
  // The software keyboard (or another large occlusion) can make the visible
  // viewport shorter than the fully expanded Safari toolbar ever does.
  if (viewportHeight < (metrics.smallViewportHeight ?? 0) - 24) {
    return { kind: 'keyboard', bottom: visibleBottom };
  }

  const origin = getSafariDocumentTopInset(device, metrics, mode);
  if (origin === null) {
    return null;
  }

  const frameBottom = device.height - origin;
  if (visibleBottom > frameBottom + 2) {
    return null;
  }

  return {
    kind: 'edge',
    mode,
    frameBottom,
    toolbarOverlap: Math.max(0, frameBottom - SHEET_GAP - visibleBottom),
    toolbarSideInset: getSafariToolbarSideInset(device, mode),
    profile,
  };
}
