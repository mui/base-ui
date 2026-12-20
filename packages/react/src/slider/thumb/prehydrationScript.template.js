(function prehydration() {
  const control = document.currentScript?.closest('[data-base-ui-slider-control]');
  if (!control) {
    return;
  }

  const vertical = control.getAttribute('data-orientation') === 'vertical';
  const inputs = control.querySelectorAll('input[type="range"]');

  for (let i = 0; i < inputs.length; i += 1) {
    const thumb = inputs[i].parentElement;
    if (thumb) {
      const size = vertical ? thumb.offsetHeight : thumb.offsetWidth;
      // The value index, which can differ from the DOM order.
      const index = Number(thumb.getAttribute('data-index'));
      const sizeInControl = `${size * (thumb.currentCSSZoom / control.currentCSSZoom || 1)}px`;
      thumb.style.setProperty('--base-ui-slider-thumb-size', `${size}px`);
      if (index === 0) {
        control.style.setProperty('--base-ui-slider-start-thumb-size', sizeInControl);
      }
      if (index === inputs.length - 1) {
        control.style.setProperty('--base-ui-slider-end-thumb-size', sizeInControl);
      }
    }
  }
})();
