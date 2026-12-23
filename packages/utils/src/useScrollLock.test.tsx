import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { createRenderer, waitFor } from '@mui/internal-test-utils';
import { isJSDOM } from './testUtils';
import { useScrollLock } from './useScrollLock';

const SCROLLBAR_SIZE = 15;

function ScrollLock(props: { enabled: boolean; referenceElement?: Element | null }) {
  useScrollLock(props.enabled, props.referenceElement);

  return null;
}

// Test browsers draw no scrollbars, so these report the sizes of a page that has them.
describe.skipIf(isJSDOM)('useScrollLock with inset scrollbars', () => {
  const { render, clock } = createRenderer();
  const html = document.documentElement;
  const { body } = document;
  let style: HTMLStyleElement;

  function mockHtml(property: 'clientWidth' | 'offsetWidth' | 'scrollWidth', get: () => number) {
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
    (['clientWidth', 'offsetWidth', 'scrollWidth'] as const).forEach((property) => {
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
    mockHtml('offsetWidth', () => (html.style.overflowY === 'hidden' ? 985 : 992));
    style.textContent = 'html { overflow-y: scroll; }';
    await render(<ScrollLock enabled />);

    await waitFor(() => {
      expect(body.style.overflow).toBe('hidden');
    });
    expect(html.style.overflowY).toBe('scroll');
  });

  // Its size doesn't depend on the scrollbar, so hiding the overflow is enough.
  it('does not resize a <body> with a fixed width', async () => {
    mockHtml('offsetWidth', () => (body.style.overflowY === 'hidden' ? 985 : 992));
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

  describe('with fake timers', () => {
    clock.withFakeTimers();

    function getStyles({ style: styles }: HTMLElement) {
      const { position, height, width, boxSizing, overflowX, overflowY, scrollBehavior } = styles;

      return { position, height, width, boxSizing, overflowX, overflowY, scrollBehavior };
    }

    // Browsers order the terms of `calc()` differently.
    function serializeSize(size: string) {
      const element = document.createElement('div');
      element.style.width = size;

      return element.style.width;
    }

    // Reports what the lock changes, even if it changes it back right away.
    function observePage() {
      const records: MutationRecord[] = [];
      const observer = new MutationObserver((delivered) => {
        records.push(...delivered);
      });

      observer.observe(html, { attributes: true });
      observer.observe(body, { attributes: true });

      return {
        // Awaiting an update delivers the records before it, so `takeRecords()` alone misses them.
        takeRecords: () => [...records.splice(0), ...observer.takeRecords()],
        disconnect: () => observer.disconnect(),
      };
    }

    it('only hides the overflow when scrollbars take no space', async () => {
      mockHtml('clientWidth', () => window.innerWidth);

      const { setProps } = await render(<ScrollLock enabled />);
      clock.tick(1);

      expect(body.style.overflow).toBe('hidden');
      expect(html.style.scrollbarGutter).toBe('');

      await setProps({ enabled: false });
      clock.tick(1);

      expect(body.style.overflow).toBe('');
    });

    it('reserves a gutter that is as wide as the scrollbar', async () => {
      mockHtml('offsetWidth', () =>
        html.style.overflowY === 'hidden' && html.style.scrollbarGutter !== 'stable' ? 1000 : 985,
      );
      style.textContent = 'html { overflow-y: scroll; }';

      const { setProps } = await render(<ScrollLock enabled />);
      clock.tick(1);

      expect(html.style.overflow).toBe('hidden');
      expect(html.style.scrollbarGutter).toBe('stable');
      expect(body.style.overflow).toBe('');

      await setProps({ enabled: false });
      clock.tick(1);

      expect(html.style.overflow).toBe('');
      expect(html.style.scrollbarGutter).toBe('');
    });

    it('scrolls <body> instead of the page without a gutter and restores both', async () => {
      vi.spyOn(CSS, 'supports').mockReturnValue(false);
      style.textContent = '.content { width: 3000px; height: 4000px; }';

      html.style.cssText = 'overflow: auto; scroll-behavior: smooth;';
      body.style.cssText =
        'position: static; height: auto; width: auto; min-height: 0; margin: 10px 0 30px; ' +
        'box-sizing: content-box; overflow: visible; scroll-behavior: smooth;';

      const htmlStyles = getStyles(html);
      const bodyStyles = getStyles(body);

      const { setProps } = await render(<Page />);

      html.scrollTo({ left: 300, top: 1000, behavior: 'instant' });

      await setProps({ enabled: true });
      clock.tick(1);

      expect(html).toHaveAttribute('data-base-ui-scroll-locked');
      expect(getStyles(html)).toEqual({
        ...htmlStyles,
        overflowX: 'scroll',
        overflowY: 'scroll',
        scrollBehavior: 'unset',
      });
      expect(getStyles(body)).toEqual({
        position: 'relative',
        height: serializeSize('calc(100dvh - 40px)'),
        width: '100vw',
        boxSizing: 'border-box',
        overflowX: 'hidden',
        overflowY: 'hidden',
        scrollBehavior: 'unset',
      });
      expect(body.scrollLeft).toBe(300);
      expect(body.scrollTop).toBe(1000);

      await setProps({ enabled: false });
      clock.tick(1);

      expect(html).not.toHaveAttribute('data-base-ui-scroll-locked');
      expect(getStyles(html)).toEqual(htmlStyles);
      expect(getStyles(body)).toEqual(bodyStyles);
      expect(html.scrollLeft).toBe(300);
      expect(html.scrollTop).toBe(1000);

      html.removeAttribute('style');
      body.removeAttribute('style');
    });

    it('unlocks the page after another component takes over the lock while it is applied', async () => {
      function App({ enabled }: { enabled: boolean }) {
        const [owner, setOwner] = React.useState(0);

        // Runs in the middle of applying the lock.
        vi.spyOn(CSS, 'supports').mockImplementation(() => {
          ReactDOM.flushSync(() => setOwner(1));
          return false;
        });

        return <ScrollLock key={owner} enabled={enabled} />;
      }

      const { setProps } = await render(<App enabled />);
      clock.tick(1);
      expect(body.style.overflow).toBe('hidden');

      clock.tick(1);
      await setProps({ enabled: false });
      clock.tick(1);

      expect(html).not.toHaveAttribute('data-base-ui-scroll-locked');
      expect(body.style.overflow).toBe('');
    });

    it('leaves out the space next to a <body> that is smaller than the page only', async () => {
      vi.spyOn(CSS, 'supports').mockReturnValue(false);
      style.textContent = `body { margin: 0; width: ${window.innerWidth * 2}px; height: 100px; }`;

      const { setProps } = await render(<ScrollLock enabled />);
      clock.tick(1);

      expect(body.style.width).toBe('100vw');
      expect(body.style.height).toBe(serializeSize(`calc(100dvh - ${window.innerHeight - 100}px)`));

      await setProps({ enabled: false });
      clock.tick(1);

      expect(body.style.width).toBe('');
    });

    it.each([
      { selector: 'html', property: 'overflowX', other: 'overflowY' },
      { selector: 'html', property: 'overflowY', other: 'overflowX' },
      { selector: 'body', property: 'overflowX', other: 'overflowY' },
      { selector: 'body', property: 'overflowY', other: 'overflowX' },
    ] as const)(
      'keeps a scrollbar that <$selector> always shows with $property',
      async ({ selector, property, other }) => {
        vi.spyOn(CSS, 'supports').mockReturnValue(false);
        mockHtml('scrollWidth', () => html.clientWidth);

        const cssProperty = property === 'overflowX' ? 'overflow-x' : 'overflow-y';
        style.textContent = `body { margin: 0; } ${selector} { ${cssProperty}: scroll; }`;

        const { setProps } = await render(<ScrollLock enabled />);
        clock.tick(1);

        expect(html.style[property]).toBe('scroll');
        expect(html.style[other]).toBe('hidden');

        await setProps({ enabled: false });
        clock.tick(1);

        expect(html.style[property]).toBe('');
      },
    );

    it('unlocks on a resize until the next frame and keeps the styles set meanwhile', async () => {
      const { setProps } = await render(<ScrollLock enabled />);
      clock.tick(1);

      expect(body.style.overflow).toBe('hidden');

      window.dispatchEvent(new Event('resize'));

      expect(body.style.overflow).toBe('');

      body.style.overflowX = 'clip';

      clock.tick(20);

      expect(body.style.overflow).toBe('hidden');

      await setProps({ enabled: false });
      clock.tick(1);

      expect(body.style.overflowX).toBe('clip');

      body.style.overflowX = '';
    });

    it('stays locked when one lock replaces another', async () => {
      function Locks(props: { second: boolean | null }) {
        return (
          <React.Fragment>
            <ScrollLock enabled={props.second === false} />
            <ScrollLock enabled={props.second === true} />
          </React.Fragment>
        );
      }

      const { setProps } = await render(<Locks second={false} />);
      clock.tick(1);

      expect(body.style.overflow).toBe('hidden');

      const observer = observePage();

      await setProps({ second: true });
      clock.tick(1);

      expect(observer.takeRecords()).toHaveLength(0);
      expect(body.style.overflow).toBe('hidden');

      await setProps({ second: null });
      clock.tick(1);

      expect(observer.takeRecords().length).toBeGreaterThan(0);
      expect(body.style.overflow).toBe('');

      observer.disconnect();
    });

    it('does not touch the page when it is disabled right away', async () => {
      const { setProps } = await render(<ScrollLock enabled={false} />);
      const observer = observePage();

      await setProps({ enabled: true });
      await setProps({ enabled: false });
      clock.tick(1);

      expect(observer.takeRecords()).toHaveLength(0);

      await setProps({ enabled: true });
      clock.tick(1);

      expect(observer.takeRecords().length).toBeGreaterThan(0);

      await setProps({ enabled: false });
      clock.tick(1);
      observer.disconnect();
    });

    it.each([
      { name: '<html>', element: html },
      { name: '<body>', element: body },
    ])('locks once an attribute of $name stops locking the page', async ({ element }) => {
      style.textContent = '[data-locked] { overflow: clip; }';
      element.setAttribute('data-locked', '');

      const observer = observePage();

      const { setProps } = await render(<ScrollLock enabled />);
      clock.tick(1);

      expect(observer.takeRecords()).toHaveLength(0);

      observer.disconnect();

      element.removeAttribute('data-locked');

      // Mutation observers run in a microtask.
      await Promise.resolve();

      expect(body.style.overflow).toBe('hidden');

      await setProps({ enabled: false });
      clock.tick(1);

      expect(body.style.overflow).toBe('');
    });

    it('locks when it is enabled again as the page unlocks', async () => {
      html.style.overflow = 'hidden';

      const { setProps } = await render(<ScrollLock enabled />);
      clock.tick(1);

      await setProps({ enabled: false });
      html.style.overflow = '';

      // Mutation observers run in a microtask.
      await Promise.resolve();

      await setProps({ enabled: true });
      clock.tick(1);

      expect(body.style.overflow).toBe('hidden');

      await setProps({ enabled: false });
      clock.tick(1);

      expect(body.style.overflow).toBe('');
    });

    it('stops waiting for the lock of the page when it is disabled', async () => {
      html.style.overflow = 'hidden';

      const { setProps } = await render(<ScrollLock enabled />);
      clock.tick(1);

      const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');

      await setProps({ enabled: false });

      expect(disconnect).not.toHaveBeenCalled();

      clock.tick(1);

      expect(disconnect).toHaveBeenCalledTimes(1);

      html.style.overflow = '';
    });

    describe('with a reference element in another document', () => {
      let iframe: HTMLIFrameElement;
      let iframeBody: HTMLElement;

      beforeEach(() => {
        iframe = document.body.appendChild(document.createElement('iframe'));
        iframeBody = iframe.contentDocument!.body;
      });

      afterEach(() => {
        iframe.remove();
      });

      it('locks the document of an element that is set after it is enabled', async () => {
        const { setProps } = await render(<ScrollLock enabled referenceElement={null} />);

        await setProps({ referenceElement: iframeBody });
        clock.tick(1);

        expect(iframeBody.style.overflow).toBe('hidden');
        expect(body.style.overflow).toBe('');

        await setProps({ enabled: false });
        clock.tick(1);

        expect(iframeBody.style.overflow).toBe('');
      });

      it('locks the document of the first lock', async () => {
        function Locks(props: { enabled: boolean }) {
          return (
            <React.Fragment>
              <ScrollLock enabled={props.enabled} />
              <ScrollLock enabled={props.enabled} referenceElement={iframeBody} />
            </React.Fragment>
          );
        }

        // Strict effects would lock and unlock each of them in turn.
        const { setProps } = await render(<Locks enabled={false} />);

        await setProps({ enabled: true });
        clock.tick(1);

        expect(body.style.overflow).toBe('hidden');
        expect(iframeBody.style.overflow).toBe('');

        await setProps({ enabled: false });
        clock.tick(1);

        expect(body.style.overflow).toBe('');
      });
    });
  });

  // The page widens when `scrollbar-gutter` doesn't replace its scrollbar.
  describe('where scrollbar-gutter has no effect', () => {
    beforeEach(() => {
      mockHtml('offsetWidth', () => {
        // Lays out the page, as reading the real property does.
        html.getBoundingClientRect();
        return html.style.overflowY === 'hidden' ? 1000 + SCROLLBAR_SIZE : 1000;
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
