type Touches = Array<Pick<Touch, 'identifier' | 'clientX' | 'clientY'>>;

export function createTouches(touches: Touches) {
  return {
    changedTouches: touches.map(
      (touch) =>
        // eslint-disable-next-line compat/compat -- used in test environment only
        new Touch({
          // eslint-disable-next-line base-ui/no-global-realm-access -- `document.body` supplies the default touch target in tests.
          target: document.body,
          ...touch,
        }),
    ),
  };
}

export function getHorizontalSliderRect(width = 100) {
  return new DOMRect(0, 0, width, 10);
}
