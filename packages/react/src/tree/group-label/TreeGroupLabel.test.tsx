import { describe, it, expect, vi } from 'vitest';
import { screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { Tree } from '..';

describe('<Tree.GroupLabel />', () => {
  const { render } = createRenderer();

  it('is presentational and hidden from assistive technology, since it names the group', async () => {
    await render(
      <Tree.Root items={[]}>
        <Tree.List aria-label="Groceries">
          <Tree.Group>
            <Tree.GroupLabel>Bakery</Tree.GroupLabel>
          </Tree.Group>
        </Tree.List>
      </Tree.Root>,
    );

    expect(screen.getByText('Bakery')).toHaveAttribute('aria-hidden', 'true');
    // Safari exposes a tree holding an element without a role as a generic element.
    expect(screen.getByText('Bakery')).toHaveAttribute('role', 'presentation');
    expect(screen.getByRole('group')).toHaveAttribute(
      'aria-labelledby',
      screen.getByText('Bakery').id,
    );
  });

  it('names the group with the id it is given', async () => {
    await render(
      <Tree.Root items={[]}>
        <Tree.List aria-label="Groceries">
          <Tree.Group>
            <Tree.GroupLabel id="bakery-label">Bakery</Tree.GroupLabel>
          </Tree.Group>
        </Tree.List>
      </Tree.Root>,
    );

    expect(screen.getByRole('group')).toHaveAttribute('aria-labelledby', 'bakery-label');
  });

  it('names the group with the id of the render element', async () => {
    await render(
      <Tree.Root items={[]}>
        <Tree.List aria-label="Groceries">
          <Tree.Group>
            <Tree.GroupLabel id="ignored" render={<h2 id="bakery-label" />}>
              Bakery
            </Tree.GroupLabel>
          </Tree.Group>
        </Tree.List>
      </Tree.Root>,
    );

    expect(screen.getByText('Bakery')).toHaveAttribute('id', 'bakery-label');
    expect(screen.getByRole('group')).toHaveAttribute('aria-labelledby', 'bakery-label');
  });

  it('leaves the group unnamed when the render element clears the id', async () => {
    await render(
      <Tree.Root items={[]}>
        <Tree.List aria-label="Groceries">
          <Tree.Group>
            <Tree.GroupLabel render={<h2 id={undefined} />}>Bakery</Tree.GroupLabel>
          </Tree.Group>
        </Tree.List>
      </Tree.Root>,
    );

    expect(screen.getByText('Bakery')).not.toHaveAttribute('id');
    expect(screen.getByRole('group')).not.toHaveAttribute('aria-labelledby');
  });

  it('is a row whose header names the group with Tree.ControlProvider', async () => {
    await render(
      <Tree.ControlProvider>
        <Tree.Root items={[]}>
          <Tree.List aria-label="Groceries">
            <Tree.Group>
              <Tree.GroupLabel data-testid="label">Bakery</Tree.GroupLabel>
            </Tree.Group>
          </Tree.List>
        </Tree.Root>
      </Tree.ControlProvider>,
    );

    const label = screen.getByTestId('label');
    expect(label).toHaveAttribute('role', 'row');
    expect(label).not.toHaveAttribute('aria-hidden');
    const header = screen.getByRole('rowheader', { name: 'Bakery' });
    expect(label).toContainElement(header);
    expect(screen.getByRole('rowgroup')).toHaveAttribute('aria-labelledby', header.id);
  });

  it('throws outside a group', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      render(
        <Tree.Root items={[]}>
          <Tree.List aria-label="Groceries">
            <Tree.GroupLabel>Bakery</Tree.GroupLabel>
          </Tree.List>
        </Tree.Root>,
      ),
    ).rejects.toThrow(/TreeGroupContext is missing/);
  });
});
