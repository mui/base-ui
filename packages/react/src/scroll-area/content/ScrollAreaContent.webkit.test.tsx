import * as React from 'react';
import { expect, vi, describe, it } from 'vitest';
import { ScrollArea } from '@base-ui/react/scroll-area';
import { createRenderer, isJSDOM } from '#test-utils';
import { fireEvent, screen, waitFor } from '@mui/internal-test-utils';

vi.mock('@base-ui/utils/platform', async () => {
  const actual =
    await vi.importActual<typeof import('@base-ui/utils/platform')>('@base-ui/utils/platform');

  return {
    ...actual,
    platform: {
      ...actual.platform,
      engine: { ...actual.platform.engine, webkit: true },
    },
  };
});

const OVERFLOW_Y_START = '--scroll-area-overflow-y-start';
const OVERFLOW_Y_END = '--scroll-area-overflow-y-end';

describe('<ScrollArea.Content /> (WebKit)', () => {
  const { render } = createRenderer();

  it.each([
    { name: '--scroll-area-overflow-x-start' },
    { name: '--scroll-area-overflow-x-end' },
    { name: OVERFLOW_Y_START },
    { name: OVERFLOW_Y_END },
  ])('declares $name so it stops inheriting from the viewport', async ({ name }) => {
    await render(
      <ScrollArea.Root>
        <ScrollArea.Viewport>
          <ScrollArea.Content data-testid="content" />
        </ScrollArea.Viewport>
      </ScrollArea.Root>,
    );

    expect(screen.getByTestId('content').style.getPropertyValue(name)).toBe('0px');
  });

  it('keeps an overflow CSS variable set through the style prop', async () => {
    await render(
      <ScrollArea.Root>
        <ScrollArea.Viewport>
          <ScrollArea.Content
            data-testid="content"
            style={{ [OVERFLOW_Y_START]: 'inherit' } as React.CSSProperties}
          />
        </ScrollArea.Viewport>
      </ScrollArea.Root>,
    );

    const content = screen.getByTestId('content');

    expect(content.style.getPropertyValue(OVERFLOW_Y_START)).toBe('inherit');
    expect(content.style.getPropertyValue(OVERFLOW_Y_END)).toBe('0px');
  });

  it.skipIf(isJSDOM)(
    'keeps the viewport overflow CSS variables out of the content subtree',
    async () => {
      await render(
        <ScrollArea.Root style={{ width: 100, height: 100 }}>
          <ScrollArea.Viewport data-testid="viewport" style={{ width: '100%', height: '100%' }}>
            <div data-testid="sibling" />
            <ScrollArea.Content>
              <div data-testid="descendant" style={{ height: 1000 }} />
            </ScrollArea.Content>
          </ScrollArea.Viewport>
        </ScrollArea.Root>,
      );

      const viewport = screen.getByTestId('viewport');

      fireEvent.scroll(viewport, { target: { scrollTop: 50 } });

      await waitFor(() => {
        expect(viewport.style.getPropertyValue(OVERFLOW_Y_START)).toBe('50px');
      });

      // The variables still inherit outside the content element.
      expect(
        getComputedStyle(screen.getByTestId('sibling')).getPropertyValue(OVERFLOW_Y_START),
      ).toBe('50px');
      expect(
        getComputedStyle(screen.getByTestId('descendant')).getPropertyValue(OVERFLOW_Y_START),
      ).toBe('0px');
    },
  );
});
