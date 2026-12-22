// The contact keeps its initial target even when a document listener handles the drag.
export function createTouch(target: EventTarget, clientX: number, clientY: number, identifier = 1) {
  return { target, identifier, clientX, clientY };
}

export function getHorizontalSliderRect(width = 100) {
  return new DOMRect(0, 0, width, 10);
}
