(function prehydration() {
  const control = document.currentScript?.closest('[data-base-ui-slider-control]');
  if (!control) {
    return;
  }

  // A thumb may arrive in a later chunk. Measure only once the whole range is
  // present. Without explicit indices, only the hydrated list knows the order.
  const thumbs = Array.from(control.querySelectorAll('[data-base-ui-slider-thumb]'));
  if (
    thumbs.length !== Number(control.getAttribute('data-base-ui-slider-control')) ||
    thumbs.some((thumb) => thumb.getAttribute('data-index') === '-1') ||
    // Check layout last. Late Suspense content can run its scripts while hidden.
    !control.getClientRects().length
  ) {
    return;
  }

  const vertical = control.getAttribute('data-orientation') === 'vertical';
  const sizes = thumbs.map((thumb) => {
    // Matches `getThumbSize` in `SliderControl`.
    if (!thumb.getClientRects().length) {
      return 0;
    }

    const styles = getComputedStyle(thumb);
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
    control.style.setProperty(
      `--base-ui-slider-thumb-size-${thumb.getAttribute('data-index')}`,
      `${sizes[i]}px`,
    );
  });
  control.style.removeProperty('--base-ui-slider-pending');
})();
