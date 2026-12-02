import { afterEach, expect, describe, it, vi } from 'vitest';
import * as React from 'react';
import { createRenderer, waitFor } from '@mui/internal-test-utils';
import { useScrollLock } from './useScrollLock';

function ScrollLock(props: { referenceElement: Element }) {
  useScrollLock(true, props.referenceElement);
  return null;
}

function isLocked(doc: Document) {
  return doc.documentElement.style.overflowY === 'hidden' || doc.body.style.overflowY === 'hidden';
}

// Both ways of locking a page with inset scrollbars keep the space its scrollbar takes.
function reservesScrollbarGutter(doc: Document) {
  return (
    doc.documentElement.style.scrollbarGutter === 'stable' ||
    doc.documentElement.hasAttribute('data-base-ui-scroll-locked')
  );
}

describe('useScrollLock', () => {
  const { render } = createRenderer();
  let iframe: HTMLIFrameElement | null = null;

  afterEach(() => {
    vi.unstubAllGlobals();
    iframe?.remove();
    iframe = null;
  });

  it.each([
    {
      name: 'reserves the scrollbar gutter of an iframe with a scrollbar inside a narrower top window',
      iframeInnerWidth: 800,
      topInnerWidth: 450,
      expected: true,
    },
    {
      name: 'reserves no gutter in an iframe without a scrollbar inside a wider top window',
      iframeInnerWidth: 784,
      topInnerWidth: 1200,
      expected: false,
    },
  ])('$name', async ({ iframeInnerWidth, topInnerWidth, expected }) => {
    iframe = document.createElement('iframe');
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument!;
    Object.defineProperty(iframe.contentWindow, 'innerWidth', {
      configurable: true,
      value: iframeInnerWidth,
    });
    Object.defineProperty(doc.documentElement, 'clientWidth', { configurable: true, value: 784 });
    vi.stubGlobal('innerWidth', topInnerWidth);

    const { unmount } = await render(<ScrollLock referenceElement={doc.body} />);

    await waitFor(() => {
      expect(isLocked(doc)).toBe(true);
    });

    expect(reservesScrollbarGutter(doc)).toBe(expected);

    unmount();

    await waitFor(() => {
      expect(isLocked(doc)).toBe(false);
    });
  });
});
