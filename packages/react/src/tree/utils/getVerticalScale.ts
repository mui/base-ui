/** A CSS transform scales rects, but not the element's own metrics and `scrollTop`. */
export function getVerticalScale(
  element: HTMLElement,
  rect: DOMRect = element.getBoundingClientRect(),
): number {
  return element.offsetHeight > 0 ? rect.height / element.offsetHeight : 1;
}
