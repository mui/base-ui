// A click soon after the preview opened on hover was likely meant to open it, so it doesn't close it.
const PATIENT_CLICK_THRESHOLD = 500;

export type TypePreview =
  | { status: 'closed' }
  | { status: 'hovered'; slug: string; anchor: HTMLAnchorElement; openedAt: number }
  | { status: 'pinned'; slug: string; anchor: HTMLAnchorElement };

export type TypePreviewAction =
  | { type: 'hover'; slug: string; anchor: HTMLAnchorElement; time: number }
  | { type: 'press'; slug: string; anchor: HTMLAnchorElement; time: number }
  | { type: 'follow'; slug: string }
  | { type: 'leave' }
  | { type: 'close' };

export const CLOSED_PREVIEW: TypePreview = { status: 'closed' };

export function typePreviewReducer(preview: TypePreview, action: TypePreviewAction): TypePreview {
  switch (action.type) {
    case 'hover':
      // Only a press or a dismissal replaces a pinned preview.
      return preview.status === 'pinned'
        ? preview
        : {
            status: 'hovered',
            slug: action.slug,
            anchor: action.anchor,
            openedAt: action.time,
          };
    case 'press': {
      const pressedOpenPreview = preview.status !== 'closed' && preview.anchor === action.anchor;
      const closes =
        pressedOpenPreview &&
        (preview.status === 'pinned' || action.time - preview.openedAt >= PATIENT_CLICK_THRESHOLD);
      return closes
        ? CLOSED_PREVIEW
        : { status: 'pinned', slug: action.slug, anchor: action.anchor };
    }
    case 'follow':
      return preview.status === 'closed'
        ? preview
        : { status: 'pinned', slug: action.slug, anchor: preview.anchor };
    case 'leave':
      return preview.status === 'hovered' ? CLOSED_PREVIEW : preview;
    case 'close':
      return CLOSED_PREVIEW;
    default:
      throw new Error(`Unknown type preview action: ${JSON.stringify(action satisfies never)}`);
  }
}
