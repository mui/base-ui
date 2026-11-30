import { describe, expect, it, onTestFinished } from 'vitest';
import { flushMicrotasks } from '@mui/internal-test-utils';
import { getPendingViewTransitionReady } from './getPendingViewTransitionReady';

function mockActiveViewTransition(doc: Document) {
  let resolveReady!: () => void;
  let rejectReady!: (reason: unknown) => void;
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  Object.defineProperty(doc, 'activeViewTransition', {
    configurable: true,
    value: { ready },
  });
  onTestFinished(() => {
    Reflect.deleteProperty(doc, 'activeViewTransition');
  });
  return { resolveReady, rejectReady };
}

function createElementInIframe() {
  const iframe = document.body.appendChild(document.createElement('iframe'));
  onTestFinished(() => {
    iframe.remove();
  });
  const iframeDocument = iframe.contentDocument!;
  return {
    iframeDocument,
    element: iframeDocument.body.appendChild(iframeDocument.createElement('div')),
  };
}

describe('getPendingViewTransitionReady', () => {
  it('returns null without an active view transition', () => {
    expect(getPendingViewTransitionReady(document.body)).toBe(null);
  });

  it('returns a promise until the active view transition is ready', async () => {
    const transition = mockActiveViewTransition(document);
    const pendingReady = getPendingViewTransitionReady(document.body);
    expect(pendingReady).toBeInstanceOf(Promise);

    transition.resolveReady();
    await pendingReady;

    expect(getPendingViewTransitionReady(document.body)).toBe(null);
  });

  it('settles without rejecting when the view transition is skipped', async () => {
    const transition = mockActiveViewTransition(document);
    const pendingReady = getPendingViewTransitionReady(document.body);

    transition.rejectReady(new DOMException('Transition was skipped', 'AbortError'));

    await expect(pendingReady).resolves.toBe(undefined);
    expect(getPendingViewTransitionReady(document.body)).toBe(null);
  });

  it('checks the main document for an element in another document', async () => {
    const { element } = createElementInIframe();
    expect(getPendingViewTransitionReady(element)).toBe(null);

    const transition = mockActiveViewTransition(document);
    const pendingReady = getPendingViewTransitionReady(element);
    expect(pendingReady).toBeInstanceOf(Promise);

    transition.resolveReady();
    await flushMicrotasks();

    expect(getPendingViewTransitionReady(element)).toBe(null);
  });

  it("checks the element's own document", () => {
    const { iframeDocument, element } = createElementInIframe();
    mockActiveViewTransition(iframeDocument);

    expect(getPendingViewTransitionReady(element)).toBeInstanceOf(Promise);
    expect(getPendingViewTransitionReady(document.body)).toBe(null);
  });
});
