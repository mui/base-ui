// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRenderer, fireEvent, screen } from '@mui/internal-test-utils';
import * as Accordion from './Accordion';
import { HashNavigationProvider } from './HashNavigation';
import { AdditionalTypes } from './ReferenceTable/AdditionalTypes';

const router = vi.hoisted(() => ({ pathname: '/react/components/dialog' }));
vi.mock('next/navigation', () => ({ usePathname: () => router.pathname }));

const ADDITIONAL_TYPES = [
  { name: 'Dialog.Root.State', slug: 'root.state', formattedCode: <code>State</code> },
];

function Page({ prefix = 'Dialog' }: { prefix?: string }) {
  return (
    <HashNavigationProvider>
      {['open', 'modal'].map((prop) => (
        <Accordion.Item key={`${prefix}-${prop}`} data-testid={prop}>
          <Accordion.Trigger id={`${prefix}-${prop}`}>{prop}</Accordion.Trigger>
          <Accordion.Panel id={`${prefix}-${prop}-panel`}>Panel</Accordion.Panel>
        </Accordion.Item>
      ))}
      <AdditionalTypes data={ADDITIONAL_TYPES} />
    </HashNavigationProvider>
  );
}

function isOpen(testId: string) {
  return screen.getByTestId<HTMLDetailsElement>(testId).open;
}

function navigate(hash: string) {
  window.history.replaceState(null, '', hash);
  fireEvent(window, new HashChangeEvent('hashchange'));
}

describe('HashNavigationProvider', () => {
  const { render } = createRenderer();

  beforeEach(() => {
    router.pathname = '/react/components/dialog';
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('opens only the accordion item that the initial URL links to', async () => {
    window.history.replaceState(null, '', '#Dialog-modal');

    await render(<Page />);

    expect(isOpen('modal')).toBe(true);
    expect(isOpen('open')).toBe(false);
  });

  it('opens an accordion item when the hash changes and keeps the others open', async () => {
    await render(<Page />);
    expect(isOpen('open')).toBe(false);

    navigate('#Dialog-open');
    expect(isOpen('open')).toBe(true);
    expect(isOpen('modal')).toBe(false);

    navigate('#Dialog-modal');
    expect(isOpen('modal')).toBe(true);
    expect(isOpen('open')).toBe(true);
  });

  it('does not open an accordion item when the hash links to its panel', async () => {
    await render(<Page />);

    navigate('#Dialog-open-panel');

    expect(isOpen('open')).toBe(false);
  });

  it('opens the linked accordion item after navigating to another page', async () => {
    const { setProps } = await render(<Page />);
    router.pathname = '/react/components/menu';
    window.history.replaceState(null, '', '#Menu-open');

    await setProps({ prefix: 'Menu' });

    expect(isOpen('open')).toBe(true);
    expect(isOpen('modal')).toBe(false);
  });

  it('offers to go back from an additional type only after navigating within the page', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const { setProps } = await render(<Page />);
    const link = screen.getByText('Hide');
    fireEvent.click(link);
    expect(back).toHaveBeenCalledTimes(0);

    navigate('#root.state');
    expect(link.textContent).toBe('Back');
    fireEvent.click(link);
    expect(back).toHaveBeenCalledTimes(1);

    router.pathname = '/react/components/menu';
    await setProps({ prefix: 'Menu' });
    expect(link.textContent).toBe('Hide');
  });

  it.each([
    { name: 'stores the router state in entries created by hash links', state: null, calls: 1 },
    { name: 'keeps the state of entries created by the router', state: { __NA: true }, calls: 0 },
  ])('$name', async ({ state, calls }) => {
    router.pathname = window.location.pathname;
    await render(<Page />);
    window.history.pushState(state, '', '#Dialog-open');
    const replaceState = vi.spyOn(window.history, 'replaceState');

    fireEvent(window, new HashChangeEvent('hashchange'));

    expect(replaceState).toHaveBeenCalledTimes(calls);
    // The Next.js router only stores its state when it receives the URL.
    expect(replaceState.mock.calls.every(([, , url]) => url === window.location.href)).toBe(true);
  });

  it('uses a single hashchange listener and removes it on unmount', async () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const count = (spy: typeof add | typeof remove) =>
      spy.mock.calls.filter(([type]) => type === 'hashchange').length;

    const { unmount } = await render(<Page />, { strict: false });
    expect(count(add)).toBe(1);

    unmount();
    expect(count(remove)).toBe(1);
  });
});
