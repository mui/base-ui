import { describe, it, expect, vi } from 'vitest';
import { screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { Tree } from '..';
import { FLAT_ITEMS, ITEMS } from '../grid/utils/test-utils';

describe('<Tree.GroupLabel />', () => {
  const { render } = createRenderer();

  it('names the group, and keeps its text readable', async () => {
    await render(
      <Tree.Root items={[]}>
        <Tree.List aria-label="Groceries">
          <Tree.Group>
            <Tree.GroupLabel>Bakery</Tree.GroupLabel>
          </Tree.Group>
        </Tree.List>
      </Tree.Root>,
    );

    expect(screen.getByText('Bakery')).not.toHaveAttribute('aria-hidden');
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

  it('is a row whose header names the group with Tree.ActionProvider', async () => {
    await render(
      <Tree.ActionProvider>
        <Tree.Root items={[]}>
          <Tree.List aria-label="Groceries">
            <Tree.Group>
              <Tree.GroupLabel data-testid="label">Bakery</Tree.GroupLabel>
            </Tree.Group>
          </Tree.List>
        </Tree.Root>
      </Tree.ActionProvider>,
    );

    const label = screen.getByTestId('label');
    expect(label).toHaveAttribute('role', 'row');
    expect(label).not.toHaveAttribute('aria-hidden');
    const header = screen.getByRole('rowheader', { name: 'Bakery' });
    expect(label).toContainElement(header);
    expect(screen.getByRole('rowgroup')).toHaveAttribute('aria-labelledby', header.id);
  });

  describe('with Tree.ActionProvider', () => {
    function GroupedTree(props: { controls: number }) {
      const groups = [
        { label: 'Folders', items: [ITEMS[0]] },
        { label: 'Files', items: [ITEMS[1]] },
      ];
      return (
        <Tree.ActionProvider>
          <Tree.Root
            items={Tree.createItems(groups, {
              getValue: (item) => item.value,
              getLabel: (item) => item.label,
              getChildren: (item) => item.children,
            })}
          >
            <Tree.List aria-label="Files">
              {groups.map((group) => (
                <Tree.Group key={group.label} items={group.items}>
                  <Tree.GroupLabel>{group.label}</Tree.GroupLabel>
                  {group.items.map((item) => (
                    <Tree.Item key={item.value} value={item.value}>
                      <Tree.Summary>{item.label}</Tree.Summary>
                      {Array.from(
                        { length: item.value === 'music' ? props.controls : 1 },
                        (_, i) => (
                          <Tree.Action key={i}>
                            <button type="button">Action {i}</button>
                          </Tree.Action>
                        ),
                      )}
                    </Tree.Item>
                  ))}
                </Tree.Group>
              ))}
            </Tree.List>
          </Tree.Root>
        </Tree.ActionProvider>
      );
    }

    it('spans its row header across the most cells a row has', async () => {
      const { setProps } = await render(<GroupedTree controls={2} />);
      const label = screen.getByRole('rowheader', { name: 'Files' });
      expect(label).toHaveAttribute('aria-colspan', '3');

      await setProps({ controls: 1 });
      expect(label).toHaveAttribute('aria-colspan', '2');

      await setProps({ controls: 3 });
      expect(label).toHaveAttribute('aria-colspan', '4');
    });

    it('leaves the span out while the rows have a single cell', async () => {
      await render(
        <Tree.ActionProvider>
          <Tree.Root
            items={Tree.createItems([{ label: 'Files', items: FLAT_ITEMS }], {
              getValue: (item) => item.value,
              getLabel: (item) => item.label,
            })}
          >
            <Tree.List aria-label="Files">
              <Tree.Group items={FLAT_ITEMS}>
                <Tree.GroupLabel>Files</Tree.GroupLabel>
                {FLAT_ITEMS.map((item) => (
                  <Tree.Item key={item.value} value={item.value}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                  </Tree.Item>
                ))}
              </Tree.Group>
            </Tree.List>
          </Tree.Root>
        </Tree.ActionProvider>,
      );

      expect(screen.getByRole('rowheader', { name: 'Files' })).not.toHaveAttribute('aria-colspan');
    });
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
