import { describe, expect, it, onTestFinished, vi } from 'vitest';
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

/**
 * Mocks a browser that supports view transitions and the `:active-view-transition` selector, but
 * not `document.activeViewTransition`.
 */
function mockSelectorOnlyViewTransition() {
  const state = { active: true, animations: [] as Animation[] };
  if (!('startViewTransition' in document)) {
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: () => {},
    });
    onTestFinished(() => {
      Reflect.deleteProperty(document, 'startViewTransition');
    });
  }
  const root = document.documentElement;
  const matches = root.matches.bind(root);
  vi.spyOn(root, 'matches').mockImplementation((selector) =>
    selector === ':active-view-transition' ? state.active : matches(selector),
  );
  Object.defineProperty(root, 'getAnimations', {
    configurable: true,
    value: () => state.animations,
  });
  onTestFinished(() => {
    Reflect.deleteProperty(root, 'getAnimations');
  });
  return state;
}

function createViewTransitionAnimation() {
  return { effect: { pseudoElement: '::view-transition-group(root)' } } as unknown as Animation;
}

function waitForFrame() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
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

  describe('without document.activeViewTransition', () => {
    it('returns null without an active view transition', () => {
      const state = mockSelectorOnlyViewTransition();
      state.active = false;

      expect(getPendingViewTransitionReady(document.body)).toBe(null);
    });

    it('returns a promise until the view transition animations start', async () => {
      const state = mockSelectorOnlyViewTransition();
      let settled = false;
      const pendingReady = getPendingViewTransitionReady(document.body);
      pendingReady?.then(() => {
        settled = true;
      });
      expect(pendingReady).toBeInstanceOf(Promise);

      await waitForFrame();
      expect(settled).toBe(false);

      state.animations = [createViewTransitionAnimation()];
      await pendingReady;

      expect(getPendingViewTransitionReady(document.body)).toBe(null);
    });

    it('settles when the view transition ends before it is ready', async () => {
      const state = mockSelectorOnlyViewTransition();
      let settled = false;
      const pendingReady = getPendingViewTransitionReady(document.body);
      pendingReady?.then(() => {
        settled = true;
      });
      expect(pendingReady).toBeInstanceOf(Promise);

      await waitForFrame();
      expect(settled).toBe(false);

      state.active = false;
      await pendingReady;

      expect(getPendingViewTransitionReady(document.body)).toBe(null);
    });
  });
});
