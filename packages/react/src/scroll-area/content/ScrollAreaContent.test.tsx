import * as React from 'react';
import { expect, vi, describe, it } from 'vitest';
import { ScrollArea } from '@base-ui/react/scroll-area';
import { createRenderer, describeConformance, isJSDOM } from '#test-utils';
import { fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { platform } from '@base-ui/utils/platform';

const OVERFLOW_Y_START = '--scroll-area-overflow-y-start';

function getScrollAreaStyles() {
  return Array.from(document.querySelectorAll('style'), (element) => element.textContent).join('');
}

describe('<ScrollArea.Content />', () => {
  const { render, renderToString } = createRenderer();

  describeConformance(<ScrollArea.Content />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(
        <ScrollArea.Root>
          <ScrollArea.Viewport>{node}</ScrollArea.Viewport>
        </ScrollArea.Root>,
      );
    },
  }));

  it('throws a descriptive error when rendered outside <ScrollArea.Viewport>', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(
        render(
          <ScrollArea.Root>
            <ScrollArea.Content />
          </ScrollArea.Root>,
        ),
      ).rejects.toThrow(
        'ScrollAreaViewportContext missing. ScrollAreaViewport parts must be placed within <ScrollArea.Viewport>.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('renders the overflow CSS variable reset that WebKit applies to the content', async () => {
    await render(
      <ScrollArea.Root>
        <ScrollArea.Viewport>
          <ScrollArea.Content data-testid="content" />
        </ScrollArea.Viewport>
      </ScrollArea.Root>,
    );

    expect(screen.getByTestId('content')).toHaveClass('base-ui-scroll-area-content');
    expect(getScrollAreaStyles()).toContain(
      '@supports (-webkit-backdrop-filter:none){@layer{.base-ui-scroll-area-content{' +
        '--scroll-area-overflow-x-start:initial;--scroll-area-overflow-x-end:initial;' +
        '--scroll-area-overflow-y-start:initial;--scroll-area-overflow-y-end:initial}}}',
    );
  });

  // The reset sits behind a WebKit-only `@supports` query, so its effect is only
  // observable in a real WebKit browser.
  describe.skipIf(!platform.engine.webkit)('overflow CSS variables in WebKit', () => {
    function renderArea(contentProps?: ScrollArea.Content.Props) {
      return (
        <ScrollArea.Root style={{ width: 100, height: 100 }}>
          <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
            <div data-testid="sibling" />
            <ScrollArea.Content {...contentProps}>
              <div data-testid="descendant" style={{ height: 1000 }} />
            </ScrollArea.Content>
          </ScrollArea.Viewport>
        </ScrollArea.Root>
      );
    }

    async function scrollTo(scrollTop: number) {
      const viewport = screen.getByTestId('viewport');

      fireEvent.scroll(viewport, { target: { scrollTop } });

      await waitFor(() => {
        expect(viewport.style.getPropertyValue(OVERFLOW_Y_START)).toBe(`${scrollTop}px`);
      });
    }

    function getOverflowYStart(testId: string) {
      return getComputedStyle(screen.getByTestId(testId)).getPropertyValue(OVERFLOW_Y_START);
    }

    it('keeps the viewport overflow CSS variables out of the content subtree', async () => {
      await render(renderArea());
      await scrollTo(50);

      // The variables still inherit outside the content element.
      expect(getOverflowYStart('sibling')).toBe('50px');
      expect(getOverflowYStart('descendant')).toBe('');
    });

    it('keeps a mask fade with var() fallbacks in nested viewports before hydration', async () => {
      const maskImage =
        'linear-gradient(to bottom, transparent 0, ' +
        'black min(40px, var(--scroll-area-overflow-y-start, 0px)), ' +
        'black calc(100% - min(40px, var(--scroll-area-overflow-y-end, 40px))), transparent 100%)';

      function Area(props: { testId: string; children?: React.ReactNode }) {
        return (
          <ScrollArea.Root>
            <ScrollArea.Viewport data-testid={props.testId} style={{ maskImage }}>
              <ScrollArea.Content>{props.children}</ScrollArea.Content>
            </ScrollArea.Viewport>
          </ScrollArea.Root>
        );
      }

      // Server-rendered markup that is not hydrated: no viewport has written its variables.
      await renderToString(
        <Area testId="outer">
          <Area testId="inner" />
        </Area>,
      );

      const endFadeOnly =
        'linear-gradient(rgba(0, 0, 0, 0) 0px, rgb(0, 0, 0) 0px, ' +
        'rgb(0, 0, 0) calc(100% - 40px), rgba(0, 0, 0, 0) 100%)';

      expect(getComputedStyle(screen.getByTestId('outer')).maskImage).toBe(endFadeOnly);
      expect(getComputedStyle(screen.getByTestId('inner')).maskImage).toBe(endFadeOnly);
    });

    it('lets a stylesheet opt the content back in', async () => {
      await render(
        <React.Fragment>
          <style>{`.opt-in{${OVERFLOW_Y_START}:inherit}`}</style>
          {renderArea({ className: 'opt-in' })}
        </React.Fragment>,
      );
      await scrollTo(50);

      expect(getOverflowYStart('descendant')).toBe('50px');
    });

    it('follows an inline opt-in as it is added and removed', async () => {
      const { rerender } = await render(renderArea());
      await scrollTo(50);

      expect(getOverflowYStart('descendant')).toBe('');

      await rerender(
        renderArea({ style: { [OVERFLOW_Y_START]: 'inherit' } as React.CSSProperties }),
      );

      expect(getOverflowYStart('descendant')).toBe('50px');

      await rerender(renderArea());
      await scrollTo(75);

      expect(getOverflowYStart('sibling')).toBe('75px');
      expect(getOverflowYStart('descendant')).toBe('');
    });

    it('keeps the reset when the rendered element changes', async () => {
      const { rerender } = await render(renderArea());
      await scrollTo(50);

      expect(getOverflowYStart('descendant')).toBe('');

      await rerender(renderArea({ render: <section /> }));
      await scrollTo(75);

      expect(screen.getByTestId('descendant').parentElement?.tagName).toBe('SECTION');
      expect(getOverflowYStart('sibling')).toBe('75px');
      expect(getOverflowYStart('descendant')).toBe('');
    });
  });

  it.skipIf(isJSDOM)('recomputes overflow when observed content resizes', async () => {
    const renderArea = (contentHeight: number) => (
      <ScrollArea.Root data-testid="root" style={{ width: 100, height: 100 }}>
        <ScrollArea.Viewport style={{ width: '100%', height: '100%' }}>
          <ScrollArea.Content data-testid="content" style={{ height: contentHeight }} />
        </ScrollArea.Viewport>
      </ScrollArea.Root>
    );

    const { rerender } = await render(renderArea(50));
    const root = screen.getByTestId('root');

    await waitFor(() => expect(root).not.toHaveAttribute('data-has-overflow-y'));

    await rerender(renderArea(1000));

    await waitFor(() => expect(root).toHaveAttribute('data-has-overflow-y'));
  });

  it.skipIf(isJSDOM)(
    'keeps observing the same content when the forwarded ref changes',
    async () => {
      const observe = vi.spyOn(ResizeObserver.prototype, 'observe');
      const disconnect = vi.spyOn(ResizeObserver.prototype, 'disconnect');

      const renderArea = (ref?: React.Ref<HTMLDivElement>) => (
        <ScrollArea.Root>
          <ScrollArea.Viewport>{ref && <ScrollArea.Content ref={ref} />}</ScrollArea.Viewport>
        </ScrollArea.Root>
      );

      const first = React.createRef<HTMLDivElement>();
      const second = React.createRef<HTMLDivElement>();
      const { rerender } = await render(renderArea(first));
      const content = first.current;
      expect(observe).toHaveBeenCalledWith(content);
      observe.mockClear();
      disconnect.mockClear();

      await rerender(renderArea(second));
      expect(first.current).toBe(null);
      expect(second.current).toBe(content);
      expect(disconnect).not.toHaveBeenCalled();
      expect(observe).not.toHaveBeenCalledWith(content);

      await rerender(renderArea());
      await waitFor(() => expect(disconnect).toHaveBeenCalledTimes(1));
    },
  );

  const EmptyContent = React.forwardRef<HTMLDivElement>(function EmptyContent() {
    return null;
  });

  it.skipIf(isJSDOM).each([
    { name: 'shrinks', replacement: <section /> },
    { name: 'renders nothing', replacement: <EmptyContent /> },
  ])(
    'updates the tab order when replacement content $name and then overflows again',
    async ({ replacement }) => {
      const renderArea = (element: React.ReactElement, height: number) => (
        <ScrollArea.Root style={{ width: 100, height: 100 }}>
          <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
            <ScrollArea.Content render={element} style={{ height }} />
          </ScrollArea.Viewport>
        </ScrollArea.Root>
      );

      const { rerender, user } = await render(renderArea(<div />, 500));
      const viewport = screen.getByTestId('viewport');
      await waitFor(() => expect(viewport).toHaveAttribute('tabindex', '0'));

      await rerender(renderArea(replacement, 50));
      await waitFor(() => expect(viewport).toHaveAttribute('tabindex', '-1'));

      await rerender(renderArea(<section />, 500));
      await waitFor(() => expect(viewport).toHaveAttribute('tabindex', '0'));
      await user.tab();
      expect(viewport).toHaveFocus();
    },
  );

  it('supports a custom content renderer that does not forward its ref', async () => {
    const ContentWithoutRef = React.forwardRef<
      HTMLDivElement,
      React.ComponentPropsWithoutRef<'div'>
    >(function ContentWithoutRef(props, _ref) {
      return <div {...props} />;
    });

    await render(
      <ScrollArea.Root>
        <ScrollArea.Viewport>
          <ScrollArea.Content data-testid="content" render={<ContentWithoutRef />} />
        </ScrollArea.Viewport>
      </ScrollArea.Root>,
    );

    expect(screen.getByTestId('content')).toBeInTheDocument();
  });
});
