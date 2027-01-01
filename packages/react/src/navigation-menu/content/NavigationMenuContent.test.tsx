import { expect, describe, it, vi } from 'vitest';
import * as React from 'react';
import { NavigationMenu } from '@base-ui/react/navigation-menu';
import { act, fireEvent, screen, flushMicrotasks, waitFor } from '@mui/internal-test-utils';
import { createRenderer, describeConformance } from '#test-utils';

describe('<NavigationMenu.Content />', () => {
  const { render } = createRenderer();

  describeConformance(<NavigationMenu.Content />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(
        <NavigationMenu.Root value="test">
          <NavigationMenu.Item value="test">{node}</NavigationMenu.Item>
          <NavigationMenu.Portal>
            <NavigationMenu.Positioner>
              <NavigationMenu.Popup>
                <NavigationMenu.Viewport />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>,
      );
    },
  }));

  describe('server-side rendering', () => {
    const { renderToString } = createRenderer();

    it.each([
      { name: 'retains hidden content', keepMounted: true, hidden: true },
      { name: 'omits closed content by default', keepMounted: undefined, hidden: undefined },
    ])('$name before and after hydration', async ({ keepMounted, hidden }) => {
      const { hydrate } = renderToString(
        <NavigationMenu.Root>
          <NavigationMenu.List>
            <NavigationMenu.Item>
              <NavigationMenu.Trigger>Item 1</NavigationMenu.Trigger>
              <NavigationMenu.Content keepMounted={keepMounted} data-testid="content">
                <NavigationMenu.Link href="#link-1">Link 1</NavigationMenu.Link>
              </NavigationMenu.Content>
            </NavigationMenu.Item>
          </NavigationMenu.List>
          <NavigationMenu.Portal>
            <NavigationMenu.Positioner>
              <NavigationMenu.Popup>
                <NavigationMenu.Viewport data-testid="viewport" />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>,
      );

      expect(screen.queryAllByTestId('content')).toHaveLength(keepMounted ? 1 : 0);
      expect(screen.queryByTestId('content')?.hidden).toBe(hidden);

      hydrate();
      await flushMicrotasks();

      expect(screen.queryAllByTestId('content')).toHaveLength(keepMounted ? 1 : 0);
      expect(screen.queryByTestId('content')?.hidden).toBe(hidden);

      fireEvent.click(screen.getByRole('button'));
      const viewport = await screen.findByTestId('viewport');
      expect(viewport).toContainElement(screen.getByTestId('content'));
      expect(screen.getByRole('link')).toBeVisible();
    });
  });

  it('moves content into the popup and keeps it there when switching triggers', async () => {
    await render(
      <NavigationMenu.Root>
        <NavigationMenu.List data-testid="list">
          <NavigationMenu.Item value="item-1">
            <NavigationMenu.Trigger>Item 1</NavigationMenu.Trigger>
            <NavigationMenu.Content keepMounted data-testid="content-1">
              <NavigationMenu.Link href="#link-1">Link 1</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
          <NavigationMenu.Item value="item-2">
            <NavigationMenu.Trigger>Item 2</NavigationMenu.Trigger>
            <NavigationMenu.Content keepMounted data-testid="content-2">
              <NavigationMenu.Link href="#link-2">Link 2</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal>
          <NavigationMenu.Positioner>
            <NavigationMenu.Popup>
              <NavigationMenu.Viewport data-testid="viewport" />
            </NavigationMenu.Popup>
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>,
    );

    const list = screen.getByTestId('list');

    fireEvent.click(screen.getByRole('button', { name: 'Item 1' }));
    await flushMicrotasks();

    const viewport = screen.getByTestId('viewport');
    const content1 = screen.getByTestId('content-1');
    expect(viewport.contains(content1)).toBe(true);
    expect(list.contains(content1)).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Item 2' }));
    await flushMicrotasks();

    await waitFor(() => {
      expect(screen.queryByTestId('content-2')).not.toBe(null);
    });

    const content1After = screen.queryByTestId('content-1');
    const content2 = screen.queryByTestId('content-2');
    if (!content1After || !content2) {
      throw new Error('Expected both contents to remain mounted inside the viewport.');
    }
    expect(viewport.contains(content1After)).toBe(true);
    expect(viewport.contains(content2)).toBe(true);
  });

  it('keeps content mounted inside the popup when closed if the portal is kept mounted', async () => {
    const { user } = await render(
      <NavigationMenu.Root>
        <NavigationMenu.List>
          <NavigationMenu.Item value="item-1">
            <NavigationMenu.Trigger>Item 1</NavigationMenu.Trigger>
            <NavigationMenu.Content keepMounted data-testid="content-1">
              <NavigationMenu.Link href="#link-1">Link 1</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal keepMounted>
          <NavigationMenu.Positioner>
            <NavigationMenu.Popup>
              <NavigationMenu.Viewport data-testid="viewport" />
            </NavigationMenu.Popup>
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>,
    );

    await user.click(screen.getByRole('button', { name: 'Item 1' }));
    await flushMicrotasks();

    const viewport = screen.getByTestId('viewport');
    expect(viewport.contains(screen.getByTestId('content-1'))).toBe(true);

    await user.keyboard('{Escape}');
    await flushMicrotasks();

    await waitFor(() => {
      expect(screen.getByTestId('content-1')).toHaveAttribute('hidden');
    });

    expect(viewport.contains(screen.getByTestId('content-1'))).toBe(true);
  });

  // Content is portaled into the viewport but still bubbles React events up to the List. With a
  // single link, Content's own composite can't move focus, so only the List could take the key.
  it('does not move focus to the next trigger with arrow keys pressed inside the content', async () => {
    const { user } = await render(
      <NavigationMenu.Root>
        <NavigationMenu.List>
          <NavigationMenu.Item value="item-1">
            <NavigationMenu.Trigger>Item 1</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#link-1">Link 1</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
          <NavigationMenu.Item value="item-2">
            <NavigationMenu.Trigger>Item 2</NavigationMenu.Trigger>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal>
          <NavigationMenu.Positioner>
            <NavigationMenu.Popup>
              <NavigationMenu.Viewport />
            </NavigationMenu.Popup>
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>,
    );

    await user.click(screen.getByRole('button', { name: 'Item 1' }));
    const link = await screen.findByRole('link', { name: 'Link 1' });
    await act(async () => link.focus());
    expect(link).toHaveFocus();

    await user.keyboard('[ArrowRight]');
    await flushMicrotasks();

    expect(link).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Item 2' })).not.toHaveFocus();
  });

  // Issue #5103
  it('renders content that suspends when the Suspense boundary is outside the root', async () => {
    let resolveLazy: (value: { default: React.ComponentType }) => void = () => {};
    const LazyContent = React.lazy(
      () =>
        new Promise<{ default: React.ComponentType }>((resolve) => {
          resolveLazy = resolve;
        }),
    );

    const { user } = await render(
      <React.Suspense fallback="Loading...">
        <NavigationMenu.Root>
          <NavigationMenu.List>
            <NavigationMenu.Item value="item">
              <NavigationMenu.Trigger>Item</NavigationMenu.Trigger>
              <NavigationMenu.Content>
                <LazyContent />
              </NavigationMenu.Content>
            </NavigationMenu.Item>
          </NavigationMenu.List>
          <NavigationMenu.Portal>
            <NavigationMenu.Positioner>
              <NavigationMenu.Popup>
                <NavigationMenu.Viewport />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>
      </React.Suspense>,
    );

    expect(screen.queryByText('Loading...')).toBe(null);

    await user.hover(screen.getByRole('button', { name: 'Item' }));

    expect(await screen.findByText('Loading...')).not.toBe(null);

    resolveLazy({ default: () => <p>Loaded content</p> });

    expect(await screen.findByText('Loaded content')).not.toBe(null);
  });

  it('renders content that suspends when the Suspense boundary is inside the root', async () => {
    let resolveLazy: (value: { default: React.ComponentType }) => void = () => {};
    const LazyContent = React.lazy(
      () =>
        new Promise<{ default: React.ComponentType }>((resolve) => {
          resolveLazy = resolve;
        }),
    );

    const { user } = await render(
      <NavigationMenu.Root>
        <React.Suspense fallback="Loading...">
          <NavigationMenu.List>
            <NavigationMenu.Item value="item">
              <NavigationMenu.Trigger>Item</NavigationMenu.Trigger>
              <NavigationMenu.Content>
                <LazyContent />
              </NavigationMenu.Content>
            </NavigationMenu.Item>
          </NavigationMenu.List>
          <NavigationMenu.Portal>
            <NavigationMenu.Positioner>
              <NavigationMenu.Popup>
                <NavigationMenu.Viewport />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </React.Suspense>
      </NavigationMenu.Root>,
    );

    expect(screen.queryByText('Loading...')).toBe(null);

    await user.hover(screen.getByRole('button', { name: 'Item' }));

    expect(await screen.findByText('Loading...')).not.toBe(null);

    resolveLazy({ default: () => <p>Loaded content</p> });

    expect(await screen.findByText('Loaded content')).not.toBe(null);
  });

  describe('while its content is suspended above the root', () => {
    const LazyContent = React.lazy(() => new Promise<{ default: React.ComponentType }>(() => {}));

    function SuspendedMenu({ value }: { value: string | null }) {
      return (
        <React.Suspense fallback="Loading...">
          <NavigationMenu.Root value={value}>
            <NavigationMenu.List>
              <NavigationMenu.Item value="lazy">
                <NavigationMenu.Trigger>Lazy</NavigationMenu.Trigger>
                <NavigationMenu.Content>
                  <LazyContent />
                </NavigationMenu.Content>
              </NavigationMenu.Item>
              <NavigationMenu.Item value="static">
                <NavigationMenu.Trigger>Static</NavigationMenu.Trigger>
                <NavigationMenu.Content>Static content</NavigationMenu.Content>
              </NavigationMenu.Item>
            </NavigationMenu.List>
            <NavigationMenu.Portal>
              <NavigationMenu.Positioner>
                <NavigationMenu.Popup>
                  <NavigationMenu.Viewport />
                </NavigationMenu.Popup>
              </NavigationMenu.Positioner>
            </NavigationMenu.Portal>
          </NavigationMenu.Root>
        </React.Suspense>
      );
    }

    it('shows the menu again when it closes', async () => {
      const { rerender } = await render(<SuspendedMenu value={null} />);
      await rerender(<SuspendedMenu value="lazy" />);
      expect(await screen.findByText('Loading...')).not.toBe(null);

      await rerender(<SuspendedMenu value={null} />);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Lazy' })).toBeVisible();
      });
      expect(screen.queryByText('Loading...')).toBe(null);
    });

    it('shows the next content when another item opens', async () => {
      const { rerender } = await render(<SuspendedMenu value={null} />);
      await rerender(<SuspendedMenu value="lazy" />);
      expect(await screen.findByText('Loading...')).not.toBe(null);

      await rerender(<SuspendedMenu value="static" />);

      await waitFor(() => {
        expect(screen.getByText('Static content')).toBeVisible();
      });
      expect(screen.queryByText('Loading...')).toBe(null);
    });
  });

  it('shows the next content when only the list is suspended', async () => {
    const LazyContent = React.lazy(() => new Promise<{ default: React.ComponentType }>(() => {}));

    function TestCase({ value, suspend }: { value: string; suspend: boolean }) {
      return (
        <NavigationMenu.Root value={value}>
          <React.Suspense fallback="Loading...">
            <NavigationMenu.List>
              <NavigationMenu.Item value="lazy">
                <NavigationMenu.Trigger>Lazy</NavigationMenu.Trigger>
                <NavigationMenu.Content>
                  {suspend ? <LazyContent /> : 'Lazy content'}
                </NavigationMenu.Content>
              </NavigationMenu.Item>
              <NavigationMenu.Item value="static">
                <NavigationMenu.Trigger>Static</NavigationMenu.Trigger>
                <NavigationMenu.Content>Static content</NavigationMenu.Content>
              </NavigationMenu.Item>
            </NavigationMenu.List>
          </React.Suspense>
          <NavigationMenu.Portal>
            <NavigationMenu.Positioner>
              <NavigationMenu.Popup>
                <NavigationMenu.Viewport />
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>
      );
    }

    const { rerender } = await render(<TestCase value="lazy" suspend={false} />);
    expect(await screen.findByText('Lazy content')).toBeVisible();

    await rerender(<TestCase value="lazy" suspend />);
    expect(await screen.findByText('Loading...')).toBeVisible();

    await rerender(<TestCase value="static" suspend />);

    await waitFor(() => {
      expect(screen.getByText('Static content')).toBeVisible();
    });
    expect(screen.queryByText('Loading...')).toBe(null);
    expect(screen.getByRole('button', { name: 'Static' })).toBeVisible();
  });

  it.each([
    { name: 'a positioned viewport', positioned: true },
    { name: 'an inline viewport', positioned: false },
  ])(
    'completes a close while its content is suspended inside the root with $name',
    async ({ positioned }) => {
      const LazyContent = React.lazy(() => new Promise<{ default: React.ComponentType }>(() => {}));
      const onOpenChangeComplete = vi.fn();

      function TestCase({ value }: { value: string | null }) {
        return (
          <NavigationMenu.Root value={value} onOpenChangeComplete={onOpenChangeComplete}>
            <React.Suspense fallback="Loading...">
              <NavigationMenu.List>
                <NavigationMenu.Item value="lazy">
                  <NavigationMenu.Trigger>Lazy</NavigationMenu.Trigger>
                  <NavigationMenu.Content data-testid="content">
                    <LazyContent />
                  </NavigationMenu.Content>
                </NavigationMenu.Item>
              </NavigationMenu.List>
              {positioned ? (
                <NavigationMenu.Portal>
                  <NavigationMenu.Positioner>
                    <NavigationMenu.Popup data-testid="popup">
                      <NavigationMenu.Viewport />
                    </NavigationMenu.Popup>
                  </NavigationMenu.Positioner>
                </NavigationMenu.Portal>
              ) : (
                <NavigationMenu.Viewport />
              )}
            </React.Suspense>
          </NavigationMenu.Root>
        );
      }

      const { rerender } = await render(<TestCase value={null} />);
      await rerender(<TestCase value="lazy" />);
      expect(await screen.findByText('Loading...')).toBeVisible();
      expect(onOpenChangeComplete).not.toHaveBeenCalled();

      await rerender(<TestCase value={null} />);

      await waitFor(() => {
        expect(onOpenChangeComplete.mock.calls).toEqual([[false]]);
      });
      expect(screen.getByRole('button', { name: 'Lazy' })).toBeVisible();
      expect(screen.queryByText('Loading...')).toBe(null);
      expect(screen.queryByTestId('popup')).toBe(null);
      expect(screen.queryByTestId('content')).toBe(null);
    },
  );
});
