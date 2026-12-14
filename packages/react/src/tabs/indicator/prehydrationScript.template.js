(function prehydration() {
  // eslint-disable-next-line base-ui/no-global-realm-access -- The inline script reads its own element before the owner utility is available.
  const indicator = document.currentScript.previousElementSibling;
  if (!indicator) {
    return;
  }

  // eslint-disable-next-line base-ui/no-native-element-closest -- The ancestor is in the same tree and the shadow DOM utility is unavailable before hydration.
  const tabsList = indicator.closest('[role="tablist"]');
  if (!tabsList) {
    return;
  }

  const activeTab = tabsList.querySelector('[data-active]');
  if (!activeTab) {
    return;
  }

  // When the active tab carries its own transform, the layout offset below can't reflect
  // its visual position, and the hydrated component may follow it. Skip the pre-hydration
  // paint and let the component position the indicator on hydration; this avoids painting
  // at the wrong spot and then jumping. Keep this in sync with `TabsIndicator.tsx`.
  const activeTabStyle = getComputedStyle(activeTab);
  if (
    activeTabStyle.transform !== 'none' ||
    activeTabStyle.translate !== 'none' ||
    activeTabStyle.rotate !== 'none' ||
    activeTabStyle.scale !== 'none'
  ) {
    return;
  }

  function getCssDimensions(element) {
    const css = getComputedStyle(element);
    let cssWidth = parseFloat(css.width) || 0;
    let cssHeight = parseFloat(css.height) || 0;
    const shouldFallback =
      Math.round(cssWidth) !== element.offsetWidth ||
      Math.round(cssHeight) !== element.offsetHeight;

    if (shouldFallback) {
      cssWidth = element.offsetWidth;
      cssHeight = element.offsetHeight;
    }

    return {
      width: cssWidth,
      height: cssHeight,
    };
  }

  function getLayoutOffset(element, ancestor) {
    const elementOffset = getCumulativeOffset(element);
    const ancestorOffset = getCumulativeOffset(ancestor);

    let left = elementOffset.left - ancestorOffset.left - ancestor.clientLeft;
    let top = elementOffset.top - ancestorOffset.top - ancestor.clientTop;

    // Layout offsets ignore scrolling, so subtract the scroll of every container between the
    // tab and the list; the list's own scroll is excluded because the indicator scrolls with
    // it. `ancestor` always terminates the walk: the tab was found by querying inside it.
    // Keep this in sync with `getLayoutOffset` in `TabsIndicator.tsx`.
    let scrollParent = element.parentElement;
    while (scrollParent != null && scrollParent !== ancestor) {
      left -= scrollParent.scrollLeft;
      top -= scrollParent.scrollTop;
      scrollParent = scrollParent.parentElement;
    }

    return { left, top };
  }

  function getCumulativeOffset(element) {
    let offsetLeft = 0;
    let offsetTop = 0;
    let currentElement = element;

    while (currentElement != null) {
      offsetLeft += currentElement.offsetLeft;
      offsetTop += currentElement.offsetTop;

      const offsetParent = currentElement.offsetParent;
      if (offsetParent != null) {
        offsetLeft += offsetParent.clientLeft;
        offsetTop += offsetParent.clientTop;
      }

      currentElement = offsetParent;
    }

    return { left: offsetLeft, top: offsetTop };
  }

  function updatePosition() {
    const { width, height } = getCssDimensions(activeTab);

    // Unlike `TabsIndicator.tsx`, only the transform-immune layout offsets are used here.
    // They are off by ~1px of `offsetLeft`/`offsetTop` rounding, but the component
    // recomputes the variables with sub-pixel precision as soon as React hydrates.
    //
    // Clamp to the content box: a rounded-up offset could otherwise overshoot the tab
    // list's scrollable extent and trigger a transient scrollbar before hydration. The
    // clamp is a no-op when the active tab doesn't define the edge (e.g. trailing list
    // padding), and it also keeps `--active-tab-right`/`--active-tab-bottom` >= 0.
    const layoutOffset = getLayoutOffset(activeTab, tabsList);
    const left = Math.min(layoutOffset.left, tabsList.scrollWidth - width);
    const top = Math.min(layoutOffset.top, tabsList.scrollHeight - height);

    const right = tabsList.scrollWidth - left - width;
    const bottom = tabsList.scrollHeight - top - height;

    function setProp(name, value) {
      indicator.style.setProperty(`--active-tab-${name}`, `${value}px`);
    }

    setProp('left', left);
    setProp('right', right);
    setProp('top', top);
    setProp('bottom', bottom);
    setProp('width', width);
    setProp('height', height);

    if (width > 0 && height > 0) {
      indicator.removeAttribute('hidden');
      return true;
    }

    return false;
  }

  if (updatePosition() || typeof ResizeObserver === 'undefined') {
    return;
  }

  let timeout, observer;
  function stop() {
    observer.disconnect();
    clearTimeout(timeout);
  }

  observer = new ResizeObserver(() => {
    if (
      // Hydration got there first
      !indicator.isConnected ||
      !indicator.hasAttribute('hidden') ||
      // selection moved off the captured tab.
      !activeTab.hasAttribute('data-active')
    ) {
      stop();
      return;
    }

    if (updatePosition()) {
      stop();
    }
  });

  observer.observe(activeTab);
  // Bounded lifetime so the observer can't retain the subtree forever if it's
  // removed while still 0×0 (no resize fires to trigger self-disconnect).
  // eslint-disable-next-line no-restricted-globals -- The inline script schedules cleanup before the timeout utility is available.
  timeout = setTimeout(stop, 10000);
})();
