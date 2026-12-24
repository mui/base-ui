(function prehydration() {
  const control = document.currentScript?.closest('[data-base-ui-slider-control]');
  const indicator = control?.querySelector('[data-base-ui-slider-indicator]');
  if (!indicator) {
    return;
  }

  const side = control.getAttribute('data-orientation') === 'vertical' ? 'height' : 'width';
  const inputs = control.querySelectorAll('input[type="range"]');

  [inputs[0], inputs[inputs.length - 1]].forEach((input, index) => {
    indicator.style.setProperty(
      index ? '--end-thumb-size' : '--start-thumb-size',
      `${input.parentElement.getBoundingClientRect()[side]}px`,
    );
  });
})();
