import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as React from 'react';
import { createRenderer, waitFor } from '@mui/internal-test-utils';
import { isJSDOM } from './testUtils';
import { useScrollLock } from './useScrollLock';

const SCROLLBAR_SIZE = 15;

function ScrollLock(props: { enabled: boolean }) {
  useScrollLock(props.enabled);
  return null;
}

// Test browsers draw no scrollbars, so these report the sizes of a page that has them.
describe.skipIf(isJSDOM)('useScrollLock with inset scrollbars', () => {
  const { render } = createRenderer();
  const html = document.documentElement;
  const { body } = document;
  let style: HTMLStyleElement;

  function mockHtml(property: 'clientWidth' | 'clientHeight' | 'offsetWidth', get: () => number) {
    Object.defineProperty(html, property, { configurable: true, get });
  }

  beforeEach(async () => {
    // The page unlocks shortly after the previous test unmounts.
    await waitFor(() => {
      if (html.style.scrollbarGutter) {
        throw new Error('The page is still locked.');
      }
    });
    style = document.head.appendChild(document.createElement('style'));
    // The page of the test runner fills the viewport.
    body.style.minHeight = '0';
    mockHtml('clientWidth', () => window.innerWidth - SCROLLBAR_SIZE);
    // `scrollbar-gutter` replaces the scrollbar with as much space.
    mockHtml('offsetWidth', () => window.innerWidth - SCROLLBAR_SIZE);
  });

  afterEach(() => {
    style.remove();
    body.style.minHeight = '';
    html.removeAttribute('class');
    (['clientWidth', 'clientHeight', 'offsetWidth'] as const).forEach((property) => {
      delete (html as Partial<HTMLElement>)[property];
    });
    window.scrollTo(0, 0);
  });

  it('locks the element that scrolls the page after a resize', async () => {
    style.textContent = 'html.scroller { overflow-y: scroll; }';
    html.className = 'scroller';
    const { setProps } = await render(<ScrollLock enabled />);
    await waitFor(() => {
      expect(html.style.overflow).toBe('hidden');
    });

    // Such as a media query that makes <body> the scroller.
    html.className = '';
    window.dispatchEvent(new Event('resize'));

    await waitFor(() => {
      expect(body.style.overflow).toBe('hidden');
    });
    expect(html.style.overflow).toBe('');

    await setProps({ enabled: false });
    await waitFor(() => {
      expect(body.style.overflow).toBe('');
    });
  });

  it('does not lock again on a resize after it unlocks', async () => {
    const { setProps } = await render(<ScrollLock enabled />);
    await waitFor(() => {
      expect(body.style.overflow).toBe('hidden');
    });
    window.dispatchEvent(new Event('resize'));
    await setProps({ enabled: false });
    await waitFor(() => {
      expect(body.style.overflow).toBe('');
    });

    window.dispatchEvent(new Event('resize'));
    await new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    });

    expect(body.style.overflow).toBe('');
  });

  it('keeps a gutter on both edges', async () => {
    style.textContent = 'html { overflow-y: scroll; scrollbar-gutter: stable both-edges; }';
    await render(<ScrollLock enabled />);

    await waitFor(() => {
      expect(html.style.overflow).toBe('hidden');
    });
    expect(html.style.scrollbarGutter).toBe('stable both-edges');
  });

  // Such as with `width: 100vw`, which leaves out the gutter in Chromium.
  it('replaces the scrollbar of a page that its gutter makes narrower', async () => {
    mockHtml('offsetWidth', () => (html.style.scrollbarGutter ? 985 : 1000));
    style.textContent = 'html { overflow-y: scroll; }';
    await render(<ScrollLock enabled />);

    await waitFor(() => {
      expect(html.style.overflow).toBe('hidden');
    });
    expect(body.style.overflow).toBe('');
  });

  // Safari gives the gutter the width of the system scrollbar.
  it('keeps a custom scrollbar that is narrower than its gutter', async () => {
    mockHtml('offsetWidth', () => (html.style.overflow === 'hidden' ? 985 : 992));
    style.textContent = 'html { overflow-y: scroll; }';
    await render(<ScrollLock enabled />);

    await waitFor(() => {
      expect(body.style.overflow).toBe('hidden');
    });
    expect(html.style.overflowY).toBe('scroll');
  });

  // Its size doesn't depend on the scrollbar, so hiding the overflow is enough.
  it('does not resize a <body> with a fixed width', async () => {
    mockHtml('offsetWidth', () => (body.style.overflow === 'hidden' ? 985 : 992));
    style.textContent = 'body { width: 600px; min-height: 5000px !important; }';
    await render(<ScrollLock enabled />);

    await waitFor(() => {
      expect(body.style.overflow).toBe('hidden');
    });
    expect(body.style.position).toBe('');
    expect(html.style.overflow).toBe('');
  });

  it('does not lock when it is disabled along with the lock of the page', async () => {
    html.style.overflow = 'hidden';
    const { setProps } = await render(<ScrollLock enabled />);
    // The lock starts in a timeout.
    await new Promise((resolve) => {
      setTimeout(resolve);
    });
    expect(html.style.scrollbarGutter).toBe('');

    const gutters: string[] = [];
    const observer = new MutationObserver(() => gutters.push(html.style.scrollbarGutter));
    observer.observe(html, { attributes: true });
    const unlocked = setProps({ enabled: false });
    html.style.overflow = '';
    await unlocked;
    await new Promise((resolve) => {
      setTimeout(resolve);
    });
    observer.disconnect();

    expect(gutters).not.toContain('stable');
    expect(gutters.length).toBeGreaterThan(0);
  });

  // The page widens when `scrollbar-gutter` doesn't replace its scrollbar.
  describe('where scrollbar-gutter has no effect', () => {
    beforeEach(() => {
      mockHtml('offsetWidth', () => {
        // Lays out the page, as reading the real property does.
        html.getBoundingClientRect();
        return html.style.overflow === 'hidden' ? 1000 + SCROLLBAR_SIZE : 1000;
      });
    });

    it('keeps the scroll position of a page that is shorter without its scrollbar', async () => {
      const scrollTop = 2000;
      style.textContent = `
        html { overflow-y: scroll; }
        body { margin: 0; }
        .content { height: ${scrollTop + window.innerHeight}px; }
        html[style*="overflow: hidden;"] .content { height: ${window.innerHeight + 500}px; }
      `;
      const { setProps } = await render(<Page />);
      window.scrollTo(0, scrollTop);
      expect(html.scrollTop).toBe(scrollTop);

      await setProps({ enabled: true });
      await waitFor(() => {
        expect(body.scrollTop).toBe(scrollTop);
      });

      await setProps({ enabled: false });
      await waitFor(() => {
        expect(html.scrollTop).toBe(scrollTop);
      });
      expect(body.scrollTop).toBe(0);
    });

    it('fits a <body> with a minimum height into the viewport', async () => {
      style.textContent = `
        html { overflow-y: scroll; }
        body { margin: 0; min-height: 5000px !important; }
      `;
      body.style.minHeight = '';
      await render(<ScrollLock enabled />);

      await waitFor(() => {
        expect(body.style.overflow).toBe('hidden');
      });
      expect(body.style.minHeight).toBe('0px');
    });

    it.each([
      { name: 'keeps', scrollbarHeight: SCROLLBAR_SIZE, overflow: 'scroll' },
      { name: 'does not add', scrollbarHeight: 0, overflow: 'hidden scroll' },
    ])('$name the horizontal scrollbar', async ({ scrollbarHeight, overflow }) => {
      mockHtml('clientHeight', () => window.innerHeight - scrollbarHeight);
      style.textContent = 'html { overflow-y: scroll; } body { margin: 0; }';
      await render(<ScrollLock enabled />);

      await waitFor(() => {
        expect(html.style.overflow).toBe(overflow);
      });
      expect(body.offsetHeight).toBe(window.innerHeight - scrollbarHeight);
    });
  });
});

function Page(props: { enabled?: boolean }) {
  return (
    <React.Fragment>
      <ScrollLock enabled={props.enabled ?? false} />
      <div className="content" />
    </React.Fragment>
  );
}
