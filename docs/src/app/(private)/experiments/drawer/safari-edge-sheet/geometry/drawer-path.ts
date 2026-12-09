// Adapted from Skywt2003/rounded-drawer (MIT); see LICENSE.rounded-drawer.
import type { CornerCurve, ScreenCornerProfile } from './screen-corner-profiles';

type Point = [number, number];
type Cubic = [Point, Point, Point, Point];
type CornerShape = { extent: number; segments: Cubic[] };

function axes(calculate: (axis: 0 | 1) => number): Point {
  return [calculate(0), calculate(1)];
}

function bezier(P: Cubic, t: number): Point {
  const u = 1 - t;
  return axes(
    (axis) =>
      u * u * u * P[0][axis] +
      3 * u * u * t * P[1][axis] +
      3 * u * t * t * P[2][axis] +
      t * t * t * P[3][axis],
  );
}

function tangent(P: Cubic, t: number): Point {
  const u = 1 - t;
  return axes(
    (axis) =>
      3 * u * u * (P[1][axis] - P[0][axis]) +
      6 * u * t * (P[2][axis] - P[1][axis]) +
      3 * t * t * (P[3][axis] - P[2][axis]),
  );
}

function acceleration(P: Cubic, t: number): Point {
  return axes(
    (axis) =>
      6 * (1 - t) * (P[2][axis] - 2 * P[1][axis] + P[0][axis]) +
      6 * t * (P[3][axis] - 2 * P[2][axis] + P[1][axis]),
  );
}

// Inward parallel curve of a cubic. Coordinates are measured from the
// physical corner, then translated to the inset drawer's own origin.
// The transverse normal is (-dy, dx), pointing toward the display interior.
function insetSample(P: Cubic, t: number, inset: number) {
  const p = bezier(P, t),
    v = tangent(P, t),
    a = acceleration(P, t);
  const length = Math.hypot(...v);
  const n = [-v[1] / length, v[0] / length];
  const ds = (v[0] * a[0] + v[1] * a[1]) / (length * length);
  const dn = [-a[1] / length - n[0] * ds, a[0] / length - n[1] * ds];
  return {
    p: axes((i) => p[i] + inset * n[i] - inset),
    v: axes((i) => v[i] + inset * dn[i]),
  };
}

function reverseMirror(segments: Cubic[]): Cubic[] {
  const mirror = ([x, y]: Point): Point => [y, x];
  return segments
    .slice()
    .reverse()
    .map(([p0, p1, p2, p3]) => [mirror(p3), mirror(p2), mirror(p1), mirror(p0)]);
}

/** Canonical curve from the left edge (0, extent) toward the bottom edge,
 * with inward parallel offset, approximated by short tangent-matched cubics.
 */
export function insetScreenCorner(profile: CornerCurve, inset = 8): CornerShape {
  const [R, A, D, B] = profile;
  if (R <= inset || !R) {
    return { extent: 0, segments: [] };
  }
  const P: Cubic = [
    [0, R],
    [0, A],
    [D - B, D + B],
    [D, D],
  ];
  const half: Cubic[] = [];
  const steps = 12;
  for (let i = 0; i < steps; i += 1) {
    const a = insetSample(P, i / steps, inset),
      b = insetSample(P, (i + 1) / steps, inset);
    // An inset larger than local curvature radius can collapse a tiny
    // corner. Treat it as a square rather than drawing a self-crossing path.
    if (
      [...a.p, ...b.p].some((x) => x < -0.001) ||
      a.v[0] < -0.001 ||
      a.v[1] > 0.001 ||
      b.v[0] < -0.001 ||
      b.v[1] > 0.001
    ) {
      return { extent: 0, segments: [] };
    }
    const c1 = axes((j) => a.p[j] + a.v[j] / (3 * steps));
    const c2 = axes((j) => b.p[j] - b.v[j] / (3 * steps));
    half.push([a.p, c1, c2, b.p]);
  }
  return { extent: R - inset, segments: [...half, ...reverseMirror(half)] };
}

// Fitted to the previous native iOS 26.5 sheet's measured upper contour.
// This is a direct shape fit, not a CSS border-radius value.
const top: CornerShape = {
  extent: 43,
  segments: [
    [
      [0, 43],
      [0, 13.25],
      [13.25, 0],
      [43, 0],
    ],
  ],
};

export function drawerPath(
  width: number,
  height: number,
  profile: ScreenCornerProfile,
  inset = 8,
  landscape = false,
  screenAligned = true,
) {
  let left = screenAligned ? insetScreenCorner(profile.left, inset) : top;
  let right = screenAligned ? insetScreenCorner(profile.right, inset) : top;
  if (landscape && profile.asymmetric) {
    // Browser orientation does not establish which display edge is folded.
    // Use the larger corner on both sides rather than guessing.
    const largerCorner = left.extent >= right.extent ? left : right;
    left = largerCorner;
    right = largerCorner;
  }
  if (!(width > 0 && height > 0)) {
    return '';
  }
  const scale = Math.min(
    1,
    width / (top.extent * 2),
    width / (left.extent + right.extent),
    height / (top.extent + Math.max(left.extent, right.extent)),
  );
  const num = (x: number) => Number(x.toFixed(3));
  const point = ([x, y]: Point) => `${num(x)} ${num(y)}`;
  const commands: string[] = [];
  const line = (x: number, y: number) => commands.push(`L${point([x, y])}`);
  function corner(shape: CornerShape, map: (x: number, y: number) => Point, reverse = false) {
    const segments = reverse
      ? shape.segments
          .slice()
          .reverse()
          .map((s) => s.slice().reverse())
      : shape.segments;
    for (const segment of segments) {
      commands.push(
        `C${segment
          .slice(1)
          .map((p) => point(map(p[0] * scale, p[1] * scale)))
          .join(' ')}`,
      );
    }
  }
  commands.push(`M${point([top.extent * scale, 0])}`);
  line(width - top.extent * scale, 0);
  corner(top, (x, y) => [width - x, y], true);
  line(width, height - right.extent * scale);
  corner(right, (x, y) => [width - x, height - y]);
  line(left.extent * scale, height);
  corner(left, (x, y) => [x, height - y], true);
  line(0, top.extent * scale);
  corner(top, (x, y) => [x, y]);
  commands.push('Z');
  return commands.join(' ');
}
