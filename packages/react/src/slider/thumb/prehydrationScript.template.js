(function prehydration() {
  const control = document.currentScript?.closest('[data-base-ui-slider-control]');
  if (!control) {
    return;
  }

  const vertical = control.getAttribute('data-orientation') === 'vertical';
  const thumbs = control.querySelectorAll('[data-base-ui-slider-thumb]');
  const sizes = Array.from(thumbs, (thumb) => {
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
