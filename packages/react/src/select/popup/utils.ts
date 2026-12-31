import { getMaxScrollOffset } from '../../utils/scrollEdges';

export function clearStyles(
  element: HTMLElement | null,
  originalStyles: React.CSSProperties | null,
) {
  if (element) {
    Object.assign(element.style, originalStyles);
  }
}

export function getMaxScrollTop(scroller: HTMLElement) {
  return getMaxScrollOffset(scroller.scrollHeight, scroller.clientHeight);
}

export const LIST_FUNCTIONAL_STYLES = {
  position: 'relative',
  maxHeight: '100%',
  overflowX: 'hidden',
  overflowY: 'auto',
} as const;
