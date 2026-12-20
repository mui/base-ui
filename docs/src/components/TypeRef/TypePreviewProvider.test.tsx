// @vitest-environment jsdom
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, createRenderer, fireEvent, screen } from '@mui/internal-test-utils';
import { AdditionalTypes } from '../ReferenceTable/AdditionalTypes';
import { TypePreviewProvider, TypeRef } from './index';

vi.mock('next/navigation', () => ({ usePathname: () => '/react/components/dialog' }));

const ADDITIONAL_TYPES = [
  {
    name: 'Dialog.Root.State',
    slug: 'root.state',
    formattedCode: (
      <code>
        {'type DialogRootState = { '}
        <TypeRef href="#root.actions" name="DialogRootActions">
          DialogRootActions
        </TypeRef>
        {' }'}
      </code>
    ),
  },
  {
    name: 'Dialog.Root.Actions',
    slug: 'root.actions',
    formattedCode: <code>{'type DialogRootActions = { close: () => void }'}</code>,
  },
];

function Page({ showLinks = true }: { showLinks?: boolean }) {
  return (
    <TypePreviewProvider>
      {showLinks && (
        <p>
          <TypeRef href="#root.state" name="Dialog.Root.State">
            State
          </TypeRef>
          <TypeRef href="#root.actions" name="Dialog.Root.Actions">
            Actions
          </TypeRef>
          <TypeRef href="#handle" name="Dialog.Handle">
            Handle
          </TypeRef>
          <TypeRef href="#dialogrootstate" name="DialogRootState">
            Alias
          </TypeRef>
        </p>
      )}
      <AdditionalTypes data={ADDITIONAL_TYPES} />
    </TypePreviewProvider>
  );
}

describe('TypePreviewProvider', () => {
  const { render, clock } = createRenderer({ clock: 'fake' });

  function link(name: string) {
    return screen.getByRole('link', { name });
  }

  it('previews the declaration rendered on the page when its link is clicked', async () => {
    await render(<Page />);
    expect(screen.queryByRole('dialog')).toBe(null);

    const allowed = fireEvent.click(link('Actions'));
    await clock.tickAsync(100);

    expect(allowed).toBe(false);
    expect(screen.getByRole('dialog').textContent).toBe(
      'Dialog.Root.Actionstype DialogRootActions = { close: () => void }',
    );
    expect(link('Actions').getAttribute('aria-expanded')).toBe('true');
  });

  it('keeps one popover when another link is clicked', async () => {
    await render(<Page />);
    fireEvent.click(link('State'));
    await clock.tickAsync(100);
    expect(screen.getByRole('dialog').textContent).toContain('type DialogRootState');

    fireEvent.click(link('Actions'));
    await clock.tickAsync(100);

    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog').textContent).toContain('type DialogRootActions');
    expect(link('State').getAttribute('aria-expanded')).toBe('false');
  });

  it('shows the linked declaration in place when a link inside the preview is clicked', async () => {
    await render(<Page />);
    fireEvent.click(link('State'));
    await clock.tickAsync(100);
    const nested = screen.getByRole('dialog').querySelector('a')!;
    expect(nested.textContent).toBe('DialogRootActions');

    fireEvent.click(nested);
    await clock.tickAsync(100);

    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog').textContent).toContain('type DialogRootActions');
    expect(link('State').getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('dialog'));
  });

  it('opens after a delay on hover and closes when the pointer leaves', async () => {
    await render(<Page />);

    fireEvent.mouseOver(link('State'));
    await clock.tickAsync(299);
    expect(screen.queryByRole('dialog')).toBe(null);
    await clock.tickAsync(1);
    expect(screen.getByRole('dialog').textContent).toContain('type DialogRootState');

    fireEvent.mouseOver(document.body);
    await clock.tickAsync(200);
    expect(screen.queryByRole('dialog')).toBe(null);
  });

  it('stays open when the pointer moves from the link into the preview', async () => {
    await render(<Page />);
    fireEvent.mouseOver(link('State'));
    await clock.tickAsync(300);

    fireEvent.mouseOver(document.body);
    await clock.tickAsync(50);
    fireEvent.mouseOver(screen.getByRole('dialog'));
    await clock.tickAsync(500);

    expect(screen.getByRole('dialog').textContent).toContain('type DialogRootState');
  });

  it('closes on Escape and returns focus to the link', async () => {
    await render(<Page />);
    fireEvent.click(link('Actions'));
    await clock.tickAsync(100);
    expect(document.activeElement).not.toBe(link('Actions'));

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await clock.tickAsync(100);

    expect(screen.queryByRole('dialog')).toBe(null);
    expect(document.activeElement).toBe(link('Actions'));
  });

  it('opens with Space', async () => {
    await render(<Page />);
    link('State').focus();

    const allowed = fireEvent.keyDown(link('State'), { key: ' ' });
    await clock.tickAsync(100);

    expect(allowed).toBe(false);
    expect(screen.getByRole('dialog').textContent).toContain('type DialogRootState');
  });

  it('continues from the link when tabbing out of the preview', async () => {
    await render(<Page />);
    fireEvent.click(link('Actions'));
    await clock.tickAsync(100);
    expect(document.activeElement).toBe(screen.getByRole('dialog'));

    const allowed = fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab' });
    await clock.tickAsync(100);

    expect(allowed).toBe(true);
    expect(document.activeElement).toBe(link('Actions'));
    expect(screen.queryByRole('dialog')).toBe(null);
  });

  it('returns to the link and stays open when tabbing backward out of the preview', async () => {
    await render(<Page />);
    fireEvent.click(link('Actions'));
    await clock.tickAsync(100);
    expect(document.activeElement).toBe(screen.getByRole('dialog'));

    const allowed = fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab', shiftKey: true });
    await clock.tickAsync(100);

    expect(allowed).toBe(false);
    expect(document.activeElement).toBe(link('Actions'));
    expect(screen.getByRole('dialog').textContent).toContain('type DialogRootActions');
  });

  it('closes when the link is removed from the page', async () => {
    const { setProps } = await render(<Page />);
    fireEvent.click(link('State'));
    await clock.tickAsync(100);
    expect(screen.getByRole('dialog').textContent).toContain('type DialogRootState');

    await act(async () => setProps({ showLinks: false }));
    await clock.tickAsync(100);

    expect(screen.queryByRole('dialog')).toBe(null);
  });

  it.each([
    { name: 'a type without a declaration', text: 'Handle', init: {} },
    { name: 'a click with a modifier key', text: 'State', init: { metaKey: true } },
  ])('follows the fragment link for $name', async ({ text, init }) => {
    await render(<Page />);

    const allowed = fireEvent.click(link(text), init);
    await clock.tickAsync(500);

    expect(allowed).toBe(true);
    expect(screen.queryByRole('dialog')).toBe(null);
  });

  it('links an alias to the rendered declaration', async () => {
    await render(<Page />);

    expect(link('Alias').getAttribute('href')).toBe('#root.state');
  });
});
