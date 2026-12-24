import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatchClickWithModifiers } from './dispatchClickWithModifiers';

const NO_MODIFIERS = { shiftKey: false, ctrlKey: false, altKey: false, metaKey: false };

// Firefox 128 and below deliver a constructed `PointerEvent` click to listeners, but don't run
// native activation for it. A plain `Event` behaves the same way in every engine.
function ignorePointerClickActivation() {
  const originalDispatchEvent = EventTarget.prototype.dispatchEvent;
  vi.spyOn(EventTarget.prototype, 'dispatchEvent').mockImplementation(function dispatchEvent(
    this: EventTarget,
    event: Event,
  ) {
    const isPointerClick = event.type === 'click' && event instanceof PointerEvent;
    return originalDispatchEvent.call(
      this,
      isPointerClick ? new Event('click', { bubbles: true, cancelable: true }) : event,
    );
  });
}

describe('dispatchClickWithModifiers', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    container.remove();
  });

  it('carries the modifiers, detail and pointer type', () => {
    const target = document.createElement('div');
    const onClick = vi.fn();
    target.addEventListener('click', onClick);
    const modifiers = { shiftKey: true, ctrlKey: true, altKey: true, metaKey: true };

    dispatchClickWithModifiers(target, modifiers);
    dispatchClickWithModifiers(target, NO_MODIFIERS, { detail: 1, pointerType: 'mouse' });

    expect(onClick).toHaveBeenCalledTimes(2);
    expect(onClick.mock.calls[0][0]).toMatchObject({ ...modifiers, detail: 0, pointerType: '' });
    expect(onClick.mock.calls[1][0]).toMatchObject({
      ...NO_MODIFIERS,
      detail: 1,
      pointerType: 'mouse',
    });
  });

  describe('when constructed pointer clicks do not run native activation', () => {
    it.each([{ type: 'checkbox' }, { type: 'radio' }])('checks a $type input', ({ type }) => {
      const input = document.createElement('input');
      input.type = type;
      container.append(input);
      ignorePointerClickActivation();

      expect(input.checked).toBe(false);
      dispatchClickWithModifiers(input, NO_MODIFIERS);
      expect(input.checked).toBe(true);
    });

    it('submits the form of a submit button', () => {
      const form = document.createElement('form');
      const button = document.createElement('button');
      const onSubmit = vi.fn((event: Event) => event.preventDefault());
      form.addEventListener('submit', onSubmit);
      form.append(button);
      container.append(form);
      ignorePointerClickActivation();

      dispatchClickWithModifiers(button, NO_MODIFIERS);
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it('follows a link', async () => {
      const initialUrl = window.location.href;
      const link = document.createElement('a');
      link.href = '#dispatch-click-target';
      container.append(link);
      ignorePointerClickActivation();

      try {
        expect(window.location.hash).not.toBe('#dispatch-click-target');
        dispatchClickWithModifiers(link, NO_MODIFIERS);
        await vi.waitFor(() => expect(window.location.hash).toBe('#dispatch-click-target'));
      } finally {
        window.history.replaceState(null, '', initialUrl);
      }
    });
  });
});
