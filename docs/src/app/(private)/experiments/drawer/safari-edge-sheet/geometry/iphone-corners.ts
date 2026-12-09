// Adapted from Skywt2003/rounded-drawer (MIT); see LICENSE.rounded-drawer.
// Browser-visible logical screen size / DPR, not native panel resolution.
// Profiles: https://iosref.com/res
// Radii: https://github.com/kylebshr/ScreenCorners
// Supplemental simulator readings: https://bestlatestapps.com/tools/apple-device-screen-sizes/
// Foldable display sizes: https://screens.guide/
// Identification limitations: https://docs.deviceatlas.com/apis/clientside/latest/README.ClientSide.html

export interface ScreenMetrics {
  width: number;
  height: number;
  dpr: number;
}

type ModelProfile = [
  width: number,
  height: number,
  dpr: number,
  radius: number | null,
  models: string[],
];

const profiles: ModelProfile[] = [
  [420, 912, 3, 62, ['Air']],
  [402, 874, 3, 62, ['16 Pro', '17', '17 Pro', '18 Pro']],
  [440, 956, 3, 62, ['16 Pro Max', '17 Pro Max', '18 Pro Max']],
  [393, 852, 3, 55, ['14 Pro', '15', '15 Pro', '16']],
  [430, 932, 3, 55, ['14 Pro Max', '15 Plus', '15 Pro Max', '16 Plus']],
  [428, 926, 3, 53.33, ['12 Pro Max', '13 Pro Max', '14 Plus']],
  [390, 844, 3, 47.33, ['12', '12 Pro', '13', '13 Pro', '14', '16e', '17e']],
  [375, 812, 3, 39, ['X', 'XS', '11 Pro']],
  [375, 812, 3, 44, ['12 mini', '13 mini']],
  [414, 896, 3, 39, ['XS Max', '11 Pro Max']],
  [414, 896, 2, 41.5, ['XR', '11']],
  [414, 736, 3, 0, ['6 Plus', '6s Plus', '7 Plus', '8 Plus']],
  [375, 667, 2, 0, ['6', '6s', '7', '8', 'SE (2nd generation)', 'SE (3rd generation)']],
  [320, 568, 2, 0, ['5', '5c', '5s', 'SE (1st generation)']],
  [320, 480, 2, 0, ['4', '4s']],
  [320, 480, 1, 0, ['(1st generation)', '3G', '3GS']],
  // Duo has asymmetric corners; a single radius cannot describe its display.
  [466, 678, 3, null, ['Duo (cover screen)']],
  [669, 951, 3, null, ['Duo (inner screen)']],
];

/**
 * Pure inference from reported screen geometry. Exact profile matches only;
 * Display Zoom and browser emulation can report another model's dimensions.
 * For conflicting known radii, choose the larger one to avoid clipping.
 * A null radius means no defensible uniform radius is available.
 */
export function inferIPhone({
  userAgent,
  width,
  height,
  dpr,
}: ScreenMetrics & { userAgent?: string }) {
  const isIPhone = /\biPhone\b/i.test(userAgent ?? '') && !/\biPad\b/i.test(userAgent ?? '');
  const short = Math.min(width, height);
  const long = Math.max(width, height);
  const matches = isIPhone
    ? profiles.filter(([w, h, scale]) => w === short && h === long && scale === dpr)
    : [];
  const models = matches.flatMap((p) => p[4].map((name) => `iPhone ${name}`));
  const radii = [...new Set(matches.map((p) => p[3]).filter((r) => r !== null))].sort(
    (a, b) => a - b,
  );
  return {
    isIPhone,
    models,
    width: short,
    height: long,
    dpr,
    radius: radii.length ? Math.max(...radii) : null,
    radiusCandidates: radii,
  };
}

export type InferredIPhone = ReturnType<typeof inferIPhone>;
