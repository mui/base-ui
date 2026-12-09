// Adapted from Skywt2003/rounded-drawer (MIT); see LICENSE.rounded-drawer.
// Each entry contains the two-half cubic silhouette for one representative
// simulator model group: [edge extent R, first control A, diagonal D, tangent B].
// Numeric geometric fits only, not Apple PDF assets. See evidence/screen-corner-fits.txt.
export type CornerCurve = [extent: number, control: number, diagonal: number, tangent: number];

export interface ScreenCornerProfile {
  id: string;
  left: CornerCurve;
  right: CornerCurve;
  asymmetric?: boolean;
}

export const screenCornerProfiles = {
  '420:912:3:62': {
    id: 'iPhone Air',
    left: [77.976, 41.447, 19.028, 8.195],
    right: [77.976, 41.447, 19.028, 8.195],
  },
  '402:874:3:62': {
    id: 'iPhone 17 Pro',
    left: [74.896, 39.583, 18.225, 7.832],
    right: [74.896, 39.583, 18.225, 7.832],
  },
  '440:956:3:62': {
    id: 'iPhone 17 Pro Max',
    left: [75.324, 39.862, 18.326, 7.844],
    right: [75.324, 39.862, 18.326, 7.844],
  },
  '393:852:3:55': {
    id: 'iPhone 15',
    left: [66.384, 35.319, 16.166, 7.017],
    right: [66.384, 35.319, 16.166, 7.017],
  },
  '430:932:3:55': {
    id: 'iPhone 15 Plus',
    left: [66.414, 35.369, 16.166, 7.057],
    right: [66.414, 35.369, 16.166, 7.057],
  },
  '428:926:3:53.33': {
    id: 'iPhone 13 Pro Max',
    left: [64.606, 33.942, 15.616, 6.746],
    right: [64.606, 33.942, 15.616, 6.746],
  },
  '390:844:3:47.33': {
    id: 'iPhone 14',
    left: [57.654, 30.214, 13.878, 5.991],
    right: [57.654, 30.214, 13.878, 5.991],
  },
  '375:812:3:39': {
    id: 'iPhone X',
    left: [45.099, 25.117, 11.525, 5.192],
    right: [45.099, 25.117, 11.525, 5.192],
  },
  '375:812:3:44': {
    id: 'iPhone 13 mini',
    left: [53.886, 28.111, 12.882, 5.622],
    right: [53.886, 28.111, 12.882, 5.622],
  },
  '414:896:3:39': {
    id: 'iPhone 11 Pro Max',
    left: [45.436, 25.127, 11.411, 5.054],
    right: [45.436, 25.127, 11.411, 5.054],
  },
  '414:896:2:41.5': {
    id: 'iPhone 11',
    left: [48.509, 26.622, 12.168, 5.358],
    right: [48.509, 26.622, 12.168, 5.358],
  },
  '466:678:3:asymmetric': {
    id: 'iPhone Duo (cover screen)',
    left: [9.291, 5.141, 2.361, 1.022],
    right: [69.066, 37.572, 17.402, 7.502],
    asymmetric: true,
  },
  '669:951:3:asymmetric': {
    id: 'iPhone Duo (inner screen)',
    left: [62.596, 34.244, 15.755, 6.96],
    right: [62.526, 34.174, 15.754, 6.88],
    asymmetric: true,
  },
} satisfies Record<string, ScreenCornerProfile>;
