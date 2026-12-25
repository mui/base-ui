import { beforeEach, expect, vi, describe, it } from 'vitest';
import { NavigationMenu } from '@base-ui/react/navigation-menu';
import { createRenderer, describeConformance, positionerConformanceTests } from '#test-utils';

const useAnchorPositioningSpy = vi.hoisted(() => vi.fn());

vi.mock('../../internals/useAnchorPositioning', async () => {
  const actual = await vi.importActual<typeof import('../../internals/useAnchorPositioning')>(
    '../../internals/useAnchorPositioning',
  );

  return {
    ...actual,
    useAnchorPositioning: ((...args: Parameters<typeof actual.useAnchorPositioning>) => {
      useAnchorPositioningSpy(...args);
      return actual.useAnchorPositioning(...args);
    }) satisfies typeof actual.useAnchorPositioning,
  };
});

describe('<NavigationMenu.Positioner />', () => {
  const { render } = createRenderer();

  beforeEach(() => {
    useAnchorPositioningSpy.mockClear();

    // Flipping the popup resizes the positioner, which the browser can report as an error.
    const { error } = console;
    vi.spyOn(console, 'error').mockImplementation((...args) => {
      if (!String(args[0]).includes('ResizeObserver loop')) {
        error(...args);
      }
    });
  });

  describeConformance(<NavigationMenu.Positioner />, () => ({
    refInstanceof: window.HTMLDivElement,
    render(node) {
      return render(
        <NavigationMenu.Root value="test">
          <NavigationMenu.Portal>{node}</NavigationMenu.Portal>
        </NavigationMenu.Root>,
      );
    },
  }));

  positionerConformanceTests({
    render,
    stableState: false,
    // It sets the insets facing the anchor, so a popup that resizes stays attached to it.
    topLeftPositioning: true,
    createComponent: ({ root, trigger, positioner, popup }) => (
      <NavigationMenu.Root value={root.open ? 'item' : null}>
        <NavigationMenu.List style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          <NavigationMenu.Item value="item">
            <NavigationMenu.Trigger {...trigger}>Item</NavigationMenu.Trigger>
            <NavigationMenu.Content>Content</NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal>
          <NavigationMenu.Positioner {...positioner}>
            <NavigationMenu.Popup {...popup} />
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>
    ),
  });

  it('uses the layout viewport', async () => {
    await render(
      <NavigationMenu.Root value="test">
        <NavigationMenu.Portal>
          <NavigationMenu.Positioner />
        </NavigationMenu.Portal>
      </NavigationMenu.Root>,
    );

    expect(useAnchorPositioningSpy.mock.lastCall?.[0].shift).toEqual({
      rootBoundary: 'layoutViewport',
    });
  });

  it('throws a descriptive error when rendered outside <NavigationMenu.Portal>', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(
        render(
          <NavigationMenu.Root value="test">
            <NavigationMenu.Positioner />
          </NavigationMenu.Root>,
        ),
      ).rejects.toThrow('<NavigationMenu.Portal> is missing.');
    } finally {
      errorSpy.mockRestore();
    }
  });
});
