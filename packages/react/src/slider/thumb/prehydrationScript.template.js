(function prehydration() {
  const control = document.currentScript?.closest('[data-base-ui-slider-control]');
  if (!control) {
    return;
  }

  // A thumb may arrive in a later chunk. Measure only once the whole range is
  // present. Without explicit indices, only the hydrated list knows the order.
  const thumbs = Array.from(control.querySelectorAll('[data-base-ui-slider-thumb]'));
  const pending =
    thumbs.length !== Number(control.getAttribute('data-base-ui-slider-control')) ||
    thumbs.some((thumb) => thumb.getAttribute('data-index') === '-1');
  control.style.setProperty('--base-ui-slider-pending', pending ? 'hidden' : '');
  if (pending) {
    return;
  }

  const vertical = control.getAttribute('data-orientation') === 'vertical';
  const sizes = thumbs.map((thumb) => {
    const styles = getComputedStyle(thumb);
    // Matches `getLayoutSize` in `SliderControl`.
    const properties = vertical
      ? ['height', 'borderTopWidth', 'borderBottomWidth', 'paddingTop', 'paddingBottom']
      : [
          'width',
          'borderInlineStartWidth',
          'borderInlineEndWidth',
          'paddingInlineStart',
          'paddingInlineEnd',
        ];
    return properties
      .slice(0, styles.boxSizing === 'border-box' ? 1 : undefined)
      .reduce((size, property) => size + (parseFloat(styles[property]) || 0), 0);
  });

  thumbs.forEach((thumb, i) => {
    const size = `${sizes[i]}px`;
    // Value indices can differ from the DOM order.
    const index = Number(thumb.getAttribute('data-index'));
    thumb.style.setProperty('--base-ui-slider-thumb-size', size);
    if (index === 0) {
      control.style.setProperty('--base-ui-slider-start-thumb-size', size);
    }
    if (index === thumbs.length - 1) {
      control.style.setProperty('--base-ui-slider-end-thumb-size', size);
    }
  });
})();
