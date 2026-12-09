// Adapted from Skywt2003/rounded-drawer (MIT); see LICENSE.rounded-drawer.
// Device-specific cubic screen silhouette fits in logical points.
// Generated from representative CoreSimulator framebuffer-mask edge
// measurements, rather than a shared circle or a generic squircle.
// See tools/native/measure-screen-corners.swift and tools/analysis/fit-screen-corners.py.
import type { InferredIPhone } from './iphone-corners';
import { screenCornerProfiles } from './screen-corner-profiles';
import type { CornerCurve, ScreenCornerProfile } from './screen-corner-profiles';

const square: CornerCurve = [0, 0, 0, 0];

function keyFor(device: InferredIPhone) {
  return [device.width, device.height, device.dpr, device.radius ?? 'asymmetric'].join(':');
}

export function getScreenCornerProfile(device: InferredIPhone): ScreenCornerProfile | null {
  if (!device.isIPhone) {
    return null;
  }
  if (device.radius === 0) {
    return { id: 'square', left: square, right: square };
  }
  const key = keyFor(device);
  const profiles: Record<string, ScreenCornerProfile | undefined> = screenCornerProfiles;
  return profiles[key] ?? null;
}
