(function prehydration() {
  const control = document.currentScript?.previousElementSibling;
  if (!control) {
    return;
  }

  const vertical = control.getAttribute('data-orientation') === 'vertical';
  const thumbs = control.querySelectorAll('[data-base-ui-slider-thumb]');
  const sizes = Array.from(thumbs, (thumb) => (vertical ? thumb.offsetHeight : thumb.offsetWidth));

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
