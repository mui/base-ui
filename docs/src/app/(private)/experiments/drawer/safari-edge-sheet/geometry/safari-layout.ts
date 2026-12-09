// Adapted from Skywt2003/rounded-drawer (MIT); see LICENSE.rounded-drawer.
import type { InferredIPhone } from './iphone-corners';

type SafariLayout = 'compact' | 'bottom' | 'top';
export type SafariToolbarMode = SafariLayout | 'unknown';

export interface SafariViewportMetrics {
  userAgent: string;
  portrait: boolean;
  orientation?: OrientationType;
  smallViewportHeight?: number;
  largeViewportHeight?: number;
  viewportWidth?: number;
  scale?: number;
  standalone?: boolean;
  visualViewportHeight?: number;
  visualViewportOffsetTop?: number;
}

// Measured portrait Compact origins across 31 iPhone simulators on iOS 26.5.
// See evidence/all-iphone-26/safari-screen-offsets.csv.
const compactTopInsets: Record<string, number | undefined> = {
  '375:667:2': 20, // SE (2nd/3rd generation)
  '375:812:3': 50, // 12 mini / 13 mini; 11 Pro shares this screen size
  '390:844:3': 47, // 12 / 13, 14, 16e / 17e
  '393:852:3': 59, // 14 Pro, 15 / 15 Pro, 16
  '402:874:3': 62, // 16 Pro, 17 / 17 Pro
  '414:896:2': 48, // 11
  '414:896:3': 44, // 11 Pro Max
  '420:912:3': 68, // Air
  '428:926:3': 47, // 12 / 13 Pro Max, 14 Plus
  '430:932:3': 59, // 14 Pro Max, 15 Plus / Pro Max, 16 Plus
  '440:956:3': 62, // 16 / 17 Pro Max
};

export function getMobileSafariMajorVersion(userAgent: string) {
  // The iPhone OS token is frozen on iOS 26+. Read Safari's version instead.
  return Number(/\bVersion\/(\d+)[\d.]* Mobile\/\S+ Safari\//.exec(userAgent)?.[1]);
}

export function getSafariTopInset(
  device: InferredIPhone,
  { userAgent, portrait, largeViewportHeight = NaN }: SafariViewportMetrics,
) {
  const safariVersion = getMobileSafariMajorVersion(userAgent);
  if (!device.isIPhone || !portrait || !(safariVersion >= 26)) {
    return null;
  }

  const key = [device.width, device.height, device.dpr].join(':');
  // With 58px below the large viewport in measured Compact samples, the
  // 11 Pro's 44px top inset gives 710px, versus 704px on the mini. Keep the
  // calibrated mini offset when the layout gives no clear 11 Pro match.
  if (key === '375:812:3' && Math.abs(largeViewportHeight - 710) <= 2) {
    return 44;
  }
  return compactTopInsets[key] ?? null;
}

// In Top mode the document origin moves with the upper bar. The measured
// endpoints differ by 16px; intermediate positions are an approximation.
export function getSafariDocumentTopInset(
  device: InferredIPhone,
  metrics: SafariViewportMetrics,
  mode: SafariToolbarMode,
) {
  const origin = getSafariTopInset(device, metrics);
  if (origin === null || mode !== 'top') {
    return origin;
  }
  const small = metrics.smallViewportHeight ?? NaN;
  let topOrigin = origin;
  if (device.width === 375 && device.height === 812 && device.dpr === 3) {
    topOrigin = Math.abs(small - (device.height - 44 - 152)) <= 2 ? 44 : 50;
  }
  const expanded = device.height - topOrigin - 152;
  const visible = metrics.visualViewportHeight ?? expanded;
  const progress = Math.max(0, Math.min(1, (visible - expanded) / 108));
  return topOrigin + 60 - 16 * progress;
}

// Bottom uses a taller expanded toolbar on Dynamic Island models and Air.
// The other measured device groups use a 94px small-to-large viewport delta.
const tallBottomToolbar = new Set([
  '393:852:3',
  '402:874:3',
  '420:912:3',
  '430:932:3',
  '440:956:3',
]);

/** Physical-screen side inset of the entire expanded toolbar, in CSS px.
 * Pixel measurements of all 31 iOS 26.5 simulator models agree with these
 * three layout rules, including the same two Bottom groups as the height
 * classifier. See evidence/all-iphone-26/safari-toolbar-widths.csv.
 * Keep the expanded width even when the toolbar collapses.
 */
export function getSafariToolbarSideInset(device: InferredIPhone, mode: SafariLayout) {
  if (mode === 'compact') {
    return 34;
  }
  if (mode === 'top') {
    return 28;
  }
  const key = [device.width, device.height, device.dpr].join(':');
  return tallBottomToolbar.has(key) ? 14 : 8;
}

/** Infer the three measured portrait Safari layouts using both viewport bounds.
 * Unknown remains the fallback outside the measured geometry signatures.
 */
export function inferSafariToolbarMode(
  device: InferredIPhone,
  metrics: SafariViewportMetrics,
): SafariToolbarMode {
  const {
    smallViewportHeight = NaN,
    largeViewportHeight = NaN,
    viewportWidth = NaN,
    scale,
    standalone,
  } = metrics;
  const topInset = getSafariTopInset(device, metrics);
  if (
    topInset === null ||
    standalone ||
    scale !== 1 ||
    !Number.isFinite(viewportWidth) ||
    Math.abs(viewportWidth - device.width) > 1 ||
    !Number.isFinite(smallViewportHeight) ||
    !Number.isFinite(largeViewportHeight) ||
    smallViewportHeight <= 0
  ) {
    return 'unknown';
  }

  const key = [device.width, device.height, device.dpr].join(':');
  const origins = key === '375:812:3' ? [44, 50] : [topInset];
  const bottomDelta = tallBottomToolbar.has(key) ? 100 : 94;
  const near = (a: number, b: number) => Math.abs(a - b) <= 2;
  const matches = new Set<SafariLayout>();
  for (const origin of origins) {
    const bottomLarge = device.height - origin - 58;
    if (near(largeViewportHeight, bottomLarge)) {
      if (near(smallViewportHeight, bottomLarge - 40)) {
        matches.add('compact');
      }
      if (near(smallViewportHeight, bottomLarge - bottomDelta)) {
        matches.add('bottom');
      }
    }
    // Top's large viewport spans the screen; its small viewport excludes the
    // additional 60px upper bar and the 92px lower toolbar.
    if (
      near(largeViewportHeight, device.height) &&
      near(smallViewportHeight, device.height - origin - 152)
    ) {
      matches.add('top');
    }
  }
  return matches.size === 1 ? [...matches][0] : 'unknown';
}
