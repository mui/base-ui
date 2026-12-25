// A click soon after the preview opened on hover was likely meant to open it, so it doesn't close it.
const PATIENT_CLICK_THRESHOLD = 500;

export interface TypePreview {
  status: 'hovered' | 'pinned';
  slug: string;
  anchor: HTMLAnchorElement;
  openedAt: number;
}

/**
 * The open previews, outermost first. A link inside the preview at index `i` opens the one at
 * `i + 1`, so a link's depth is the number of previews it's in.
 */
export type TypePreviews = readonly TypePreview[];

export type TypePreviewAction =
  | { type: 'hover'; depth: number; slug: string; anchor: HTMLAnchorElement; time: number }
  | { type: 'press'; depth: number; slug: string; anchor: HTMLAnchorElement; time: number }
  /** The pointer moved to `depth`: hovered previews deeper than it close. */
  | { type: 'leave'; depth: number }
  /** Closes the preview at `depth` and the ones opened from it. */
  | { type: 'close'; depth: number };

export const NO_PREVIEWS: TypePreviews = [];

export function typePreviewReducer(
  previews: TypePreviews,
  action: TypePreviewAction,
): TypePreviews {
  switch (action.type) {
    case 'hover': {
      const current = previews[action.depth];
      // Only a press or a dismissal replaces a pinned preview.
      if (action.depth > previews.length || current?.status === 'pinned') {
        return previews;
      }
      return [
        ...previews.slice(0, action.depth),
        { status: 'hovered', slug: action.slug, anchor: action.anchor, openedAt: action.time },
      ];
    }
    case 'press': {
      if (action.depth > previews.length) {
        return previews;
      }
      const current = previews[action.depth];
      const pressedOpenPreview = current?.anchor === action.anchor;
      const closes =
        pressedOpenPreview &&
        (current.status === 'pinned' || action.time - current.openedAt >= PATIENT_CLICK_THRESHOLD);
      if (closes) {
        return previews.slice(0, action.depth);
      }
      return [
        ...previews.slice(0, action.depth),
        {
          status: 'pinned',
          slug: action.slug,
          anchor: action.anchor,
          openedAt: pressedOpenPreview ? current.openedAt : action.time,
        },
      ];
    }
    case 'leave': {
      // A pinned preview keeps the previews it was opened from.
      const lastPinned = previews.map((preview) => preview.status).lastIndexOf('pinned');
      const kept = Math.max(action.depth, lastPinned + 1);
      return kept >= previews.length ? previews : previews.slice(0, kept);
    }
    case 'close':
      return action.depth >= previews.length ? previews : previews.slice(0, action.depth);
    default:
      throw new Error(`Unknown type preview action: ${JSON.stringify(action satisfies never)}`);
  }
}
