import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { Tree } from '..';

const items: Tree.DefaultItem[] = [
  { value: 'documents', label: 'Documents', children: [{ value: 'resume', label: 'Resume' }] },
  { value: 'music', label: 'Music' },
];

function Example(props: Pick<Tree.Item.Props, 'onClick' | 'onKeyDown'>) {
  return (
    <Tree.Root items={items}>
      <Tree.List>
        {(item) => (
          <Tree.Item value={item.value} data-testid={item.value} {...props}>
            {item.label}
          </Tree.Item>
        )}
      </Tree.List>
    </Tree.Root>
  );
}

const ACTIVATION_KEYS = [
  { name: 'Space', key: ' ' },
  { name: 'Enter', key: 'Enter' },
];

describe('<Tree.Item />', () => {
  const { render } = createRenderer();

  describe('prop: itemValue', () => {
    it('reports a value that is not in the items of the root', async () => {
      await expect(() =>
        render(
          <Tree.Root items={[{ value: 'a', label: 'A' }]}>
            <Tree.List>
              <Tree.Item value="a" />
              <Tree.Item value="b" />
            </Tree.List>
          </Tree.Root>,
        ),
      ).toErrorDev('A <Tree.Item> has the value "b", which is not in the `items` of <Tree.Root>');
    });
  });

  describe('prop: onClick', () => {
    it.each(ACTIVATION_KEYS)('runs when $name selects the item', async ({ key }) => {
      const handleClick = vi.fn();
      await render(<Example onClick={handleClick} />);
      const item = screen.getByTestId('music');
      act(() => item.focus());

      fireEvent.keyDown(item, { key });

      expect(handleClick).toHaveBeenCalledTimes(1);
      expect(item).toHaveAttribute('aria-selected', 'true');
    });

    it.each(ACTIVATION_KEYS)(
      'keeps $name from selecting the item when it calls preventBaseUIHandler()',
      async ({ key }) => {
        await render(<Example onClick={(event) => event.preventBaseUIHandler()} />);
        const item = screen.getByTestId('music');
        act(() => item.focus());

        fireEvent.keyDown(item, { key });

        expect(item).toHaveAttribute('aria-selected', 'false');
      },
    );

    it('does not run when Enter expands the item', async () => {
      const handleClick = vi.fn();
      await render(<Example onClick={handleClick} />);
      const item = screen.getByTestId('documents');
      act(() => item.focus());

      fireEvent.keyDown(item, { key: 'Enter' });

      expect(item).toHaveAttribute('aria-expanded', 'true');
      expect(item).toHaveAttribute('aria-selected', 'false');
      expect(handleClick).not.toHaveBeenCalled();
    });
  });

  describe('prop: onKeyDown', () => {
    it.each(ACTIVATION_KEYS)(
      "keeps $name from selecting the item when it prevents the key's default",
      async ({ key }) => {
        const handleClick = vi.fn();
        await render(
          <Example onClick={handleClick} onKeyDown={(event) => event.preventDefault()} />,
        );
        const item = screen.getByTestId('music');
        act(() => item.focus());

        fireEvent.keyDown(item, { key });

        expect(item).toHaveAttribute('aria-selected', 'false');
        expect(handleClick).not.toHaveBeenCalled();
      },
    );

    it("keeps Enter from expanding the item when it prevents the key's default", async () => {
      await render(<Example onKeyDown={(event) => event.preventDefault()} />);
      const item = screen.getByTestId('documents');
      act(() => item.focus());
      expect(item).toHaveAttribute('aria-expanded', 'false');

      fireEvent.keyDown(item, { key: 'Enter' });

      expect(item).toHaveAttribute('aria-expanded', 'false');
    });
  });

  it('renders a row once when it mounts', async () => {
    const onRender = vi.fn();
    await render(
      <Tree.Root items={items}>
        <Tree.List>
          {(item: Tree.DefaultItem) => {
            const row = (
              <Tree.Item value={item.value} data-testid={item.value}>
                {item.label}
              </Tree.Item>
            );
            return item.value === 'resume' ? (
              <React.Profiler id="resume" onRender={onRender}>
                {row}
              </React.Profiler>
            ) : (
              row
            );
          }}
        </Tree.List>
      </Tree.Root>,
    );
    const parent = screen.getByTestId('documents');
    act(() => parent.focus());

    fireEvent.keyDown(parent, { key: 'ArrowRight' });

    expect(screen.getByTestId('resume')).toBeVisible();
    expect(onRender).toHaveBeenCalledTimes(1);
  });
});
