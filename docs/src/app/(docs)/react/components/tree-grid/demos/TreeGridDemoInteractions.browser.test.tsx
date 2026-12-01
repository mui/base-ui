import * as React from 'react';
import { act, createRenderer, fireEvent, screen } from '@mui/internal-test-utils';
import { describe, expect, it } from 'vitest';
import HeroCSS from './hero/css-modules';
import HeroTailwind from './hero/tailwind';
import FilteringCSS from './filtering/css-modules';
import FilteringTailwind from './filtering/tailwind';
import LinksCSS from './links/css-modules';
import LinksTailwind from './links/tailwind';

const isJSDOM = window.navigator.userAgent.includes('jsdom');

describe.skipIf(isJSDOM)('Tree grid demo interactions', () => {
  const { render } = createRenderer();

  it.each([
    { name: 'css-modules', Demo: FilteringCSS },
    { name: 'tailwind', Demo: FilteringTailwind },
  ])('describes the items matching the filter in the $name filtering demo', async ({ Demo }) => {
    await render(<Demo />);

    expect(screen.getByRole('row', { name: 'Invoice_Q1.pdf' })).toHaveAttribute(
      'aria-description',
      'Match. Press Tab to reach the remove button',
    );
    expect(screen.getByRole('row', { name: 'Invoices' })).toHaveAttribute(
      'aria-description',
      'Match',
    );
    // An ancestor kept for context isn't a match.
    expect(screen.getByRole('row', { name: 'Documents' })).not.toHaveAttribute('aria-description');
  });

  it.each([
    { name: 'css-modules', Demo: HeroCSS },
    { name: 'tailwind', Demo: HeroTailwind },
  ])(
    "moves through a task's controls with the arrow keys, then toggles and removes it in the $name hero demo",
    async ({ Demo }) => {
      await render(<Demo />);
      const row = screen.getByRole('row', { name: 'Wireframes' });
      const link = screen.getByRole('link', { name: 'Wireframes' });
      const input = screen.getByRole('textbox', {
        name: 'Estimate for Wireframes, in hours',
      }) as HTMLInputElement;
      const done = screen.getByRole('switch', { name: 'Mark Wireframes as done' });
      const remove = screen.getByRole('button', { name: 'Remove Wireframes' });

      act(() => row.focus());
      fireEvent.keyDown(row, { key: 'ArrowRight' });
      expect(link).toHaveFocus();
      fireEvent.keyDown(link, { key: 'ArrowRight' });
      expect(input).toHaveFocus();
      input.setSelectionRange(input.value.length, input.value.length);
      fireEvent.keyDown(input, { key: 'ArrowRight' });
      expect(done).toHaveFocus();
      fireEvent.keyDown(done, { key: 'ArrowRight' });
      expect(remove).toHaveFocus();

      // The arrows go back through every control.
      fireEvent.keyDown(remove, { key: 'ArrowLeft' });
      expect(done).toHaveFocus();
      fireEvent.keyDown(done, { key: 'ArrowLeft' });
      expect(input).toHaveFocus();

      act(() => done.focus());
      expect(done).toHaveAttribute('aria-checked', 'true');
      fireEvent.click(done);
      expect(done).toHaveAttribute('aria-checked', 'false');
      fireEvent.keyDown(done, { key: 'ArrowDown' });
      expect(screen.getByRole('row', { name: 'Homepage copy' })).toHaveFocus();

      fireEvent.click(remove);
      expect(screen.queryByRole('row', { name: 'Wireframes' })).toBe(null);
    },
  );

  it.each([
    { name: 'css-modules', Demo: LinksCSS },
    { name: 'tailwind', Demo: LinksTailwind },
  ])('does not select a row with Space in the $name links demo', async ({ Demo }) => {
    const { user } = await render(<Demo />);
    const row = screen.getByRole('row', { name: 'Accessibility' });
    act(() => row.focus());
    expect(row).toHaveFocus();

    await user.keyboard(' ');

    expect(
      screen.getAllByRole('row').filter((element) => element.hasAttribute('aria-selected')),
    ).toEqual([]);
  });
});
