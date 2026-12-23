import { afterEach, describe, expect, it, vi } from 'vitest';
import { dispatchClickWithModifiers } from './dispatchClickWithModifiers';

const modifiers = { shiftKey: true, ctrlKey: true, altKey: true, metaKey: true };

describe('dispatchClickWithModifiers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('activates checkable inputs when constructed pointer clicks do not activate them', () => {
    const iframe = document.createElement('iframe');
    document.body.append(iframe);
    try {
      const win = iframe.contentWindow! as Window & typeof globalThis;
      const doc = iframe.contentDocument!;
      const dispatchEvent = win.HTMLInputElement.prototype.dispatchEvent;
      // Firefox ESR 115 dispatches a constructed pointer click without running
      // the activation behavior. Model that limitation in every test browser.
      vi.spyOn(win.HTMLInputElement.prototype, 'dispatchEvent').mockImplementation(
        function dispatchWithoutPointerActivation(this: HTMLInputElement, event: Event) {
          if (event instanceof win.PointerEvent && event.type === 'click') {
            return true;
          }
          return dispatchEvent.call(this, event);
        },
      );

      for (const type of ['checkbox', 'radio']) {
        const input = doc.createElement('input');
        input.type = type;
        doc.body.append(input);
        const onChange = vi.fn();
        const onClick = vi.fn();
        input.addEventListener('change', onChange);
        input.addEventListener('click', onClick);

        dispatchClickWithModifiers(input, modifiers);

        expect(input.checked).toBe(true);
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onClick).toHaveBeenCalledTimes(1);
        expect(onClick.mock.calls[0][0]).toMatchObject(modifiers);
        expect(onClick.mock.calls[0][0]).toBeInstanceOf(win.MouseEvent);
      }

      const canceled = doc.createElement('input');
      canceled.type = 'checkbox';
      doc.body.append(canceled);
      canceled.addEventListener('click', (event) => event.preventDefault());
      const onCanceledChange = vi.fn();
      canceled.addEventListener('change', onCanceledChange);
      dispatchClickWithModifiers(canceled, modifiers);
      expect(canceled.checked).toBe(false);
      expect(onCanceledChange).not.toHaveBeenCalled();

      const item = doc.createElement('div');
      const onClick = vi.fn();
      item.addEventListener('click', onClick);
      dispatchClickWithModifiers(item, modifiers, { detail: 1, pointerType: 'mouse' });
      expect(onClick.mock.calls[0][0]).toBeInstanceOf(win.PointerEvent);
      expect(onClick.mock.calls[0][0]).toMatchObject({
        ...modifiers,
        detail: 1,
        pointerType: 'mouse',
      });
    } finally {
      iframe.remove();
    }
  });

  it('preserves the native pointer click shape when activation is supported', () => {
    const input = document.createElement('input');
    input.type = 'checkbox';
    const probe = document.createElement('input');
    probe.type = 'checkbox';
    probe.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true }));
    const onClick = vi.fn();
    input.addEventListener('click', onClick);
    dispatchClickWithModifiers(input, modifiers, { detail: 1, pointerType: 'mouse' });
    expect(input.checked).toBe(true);
    expect(onClick.mock.calls[0][0]).toMatchObject({ ...modifiers, detail: 1 });
    expect(onClick.mock.calls[0][0]).toBeInstanceOf(probe.checked ? PointerEvent : MouseEvent);
    expect(onClick.mock.calls[0][0].pointerType).toBe(probe.checked ? 'mouse' : undefined);
  });
});
