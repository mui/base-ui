import * as React from 'react';
import { createRenderer, fireEvent, screen } from '@mui/internal-test-utils';
import { describe, expect, it } from 'vitest';
import '@testing-library/jest-dom/vitest';
import '../../../../../../css/index.css';
// Not next to the experiment: the experiments route bundles every `.tsx` file under it.
import FileExplorer from '../../../../../(private)/experiments/tree/tree-file-explorer';

const isJSDOM = window.navigator.userAgent.includes('jsdom');

describe.skipIf(isJSDOM)('Tree file explorer experiment', () => {
  const { render } = createRenderer();

  it('clears the previous context-menu target when opening on whitespace', async () => {
    const { user } = await render(<FileExplorer />);
    fireEvent.contextMenu(screen.getByRole('treeitem', { name: 'packages' }), {
      clientX: 100,
      clientY: 100,
      button: 2,
    });
    expect(await screen.findByRole('menuitem', { name: /^Delete/ })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBe(null);
    fireEvent.contextMenu(screen.getByRole('tree'), { clientX: 100, clientY: 400, button: 2 });
    expect(await screen.findByRole('menuitem', { name: /^Delete/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBe(null);
    expect(screen.getByRole('treeitem', { name: 'packages' })).toBeVisible();
  });
});
