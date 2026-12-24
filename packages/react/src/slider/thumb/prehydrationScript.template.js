(function prehydration() {
  const control = document.currentScript?.closest('[data-base-ui-slider-control]');
  const indicator = control?.querySelector('[data-base-ui-slider-indicator]');
  if (!indicator) {
    return;
  }

  const inputs = control.querySelectorAll('input[type="range"]');

  [inputs[0], inputs[inputs.length - 1]].forEach((input, index) => {
    const thumb = index ? '--end-thumb' : '--start-thumb';
    const rect = input.parentElement.getBoundingClientRect();
    indicator.style.setProperty(`${thumb}-width`, `${rect.width}px`);
    indicator.style.setProperty(`${thumb}-height`, `${rect.height}px`);
  });
})();
