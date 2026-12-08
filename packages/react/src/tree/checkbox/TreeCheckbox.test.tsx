import * as React from 'react';
import { expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { describeTree } from '#test-utils/describeTree';
import { Tree } from '..';

const items: Tree.DefaultItem[] = [
  {
    id: 'documents',
    label: 'Documents',
    children: [
      { id: 'resume', label: 'Resume' },
      { id: 'cover-letter', label: 'Cover Letter' },
    ],
  },
  { id: 'music', label: 'Music' },
];

const FLAT_ITEMS: Tree.DefaultItem[] = [
  { id: '1', label: 'One' },
  { id: '2', label: 'Two' },
  { id: '3', label: 'Three' },
  { id: '4', label: 'Four' },
];

describeTree('<Tree.Checkbox />', ({ renderElement, parts, controls }) => {
  /** Renders each item with a checkbox, unless `checkbox` leaves it out. */
  function CheckboxTree(
    props: Omit<Tree.Root.Props<Tree.DefaultItem, boolean | 'opt-in'>, 'children'> & {
      checkbox?: (item: Tree.DefaultItem) => boolean;
      checkboxProps?: Tree.Checkbox.Props;
    },
  ) {
    const { checkbox = () => true, checkboxProps, ...rootProps } = props;
    return (
      <parts.Root items={items} defaultExpandedItems={['documents']} {...rootProps}>
        <parts.List>
          {(item: Tree.DefaultItem) => (
            <parts.Item itemId={item.id} data-testid={item.id}>
              {checkbox(item) ? (
                <Tree.Checkbox data-testid={`checkbox-${item.id}`} {...checkboxProps} />
              ) : null}
              {item.label}
            </parts.Item>
          )}
        </parts.List>
      </parts.Root>
    );
  }

  it('passes the checked state of its item to its state callbacks and data attributes', async () => {
    const states: Tree.Checkbox.State[] = [];
    await renderElement(
      <CheckboxTree
        multiple="opt-in"
        defaultSelectedItems={['resume']}
        checkboxSelectionPropagation={{ parents: false, descendants: false }}
        checkboxProps={{
          className: (state) => {
            states.push(state);
            return undefined;
          },
        }}
      />,
    );

    expect(states).toContainEqual({ checked: false, indeterminate: true, disabled: false });
    expect(screen.getByTestId('checkbox-documents')).toHaveAttribute('data-indeterminate');
    expect(screen.getByTestId('checkbox-documents')).not.toHaveAttribute('data-checked');
    expect(screen.getByTestId('checkbox-documents')).not.toHaveAttribute('data-unchecked');
    expect(screen.getByTestId('checkbox-resume')).toHaveAttribute('data-checked');
    expect(screen.getByTestId('checkbox-music')).toHaveAttribute('data-unchecked');
  });

  it.skipIf(controls)(
    'announces the checked state on its item, and only a checked item as selected',
    async () => {
      await renderElement(<CheckboxTree multiple defaultSelectedItems={['resume']} />);
      expect(screen.getByTestId('checkbox-documents')).toHaveAttribute('data-indeterminate');

      expect(screen.getByTestId('documents')).toHaveAttribute('aria-checked', 'mixed');
      expect(screen.getByTestId('documents')).not.toHaveAttribute('aria-selected');
      expect(screen.getByTestId('resume')).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByTestId('resume')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByTestId('music')).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByTestId('music')).not.toHaveAttribute('aria-selected');
    },
  );

  it.skipIf(!controls)(
    'announces the checked state of a row as its selection, and a partial one only visually',
    async () => {
      await renderElement(<CheckboxTree multiple defaultSelectedItems={['resume']} />);
      expect(screen.getByTestId('checkbox-documents')).toHaveAttribute('data-indeterminate');

      expect(screen.getByTestId('documents')).toHaveAttribute('aria-selected', 'false');
      expect(screen.getByTestId('documents')).not.toHaveAttribute('aria-checked');
      expect(screen.getByTestId('resume')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByTestId('resume')).not.toHaveAttribute('aria-checked');
    },
  );

  it.skipIf(controls)(
    'announces a parent as mixed while only some of its children are checked',
    async () => {
      const { user } = await renderElement(<CheckboxTree multiple />);
      const documents = screen.getByTestId('documents');
      expect(documents).toHaveAttribute('aria-checked', 'false');

      await user.click(screen.getByText('Resume'));
      expect(documents).toHaveAttribute('aria-checked', 'mixed');
      expect(documents).not.toHaveAttribute('aria-selected');

      await user.click(screen.getByText('Cover Letter'));
      expect(documents).toHaveAttribute('aria-checked', 'true');
      expect(documents).toHaveAttribute('aria-selected', 'true');

      await user.click(screen.getByText('Cover Letter'));
      expect(documents).toHaveAttribute('aria-checked', 'mixed');
      expect(documents).not.toHaveAttribute('aria-selected');

      await user.click(screen.getByText('Resume'));
      expect(documents).toHaveAttribute('aria-checked', 'false');
    },
  );

  it('announces the selection of an item that renders no checkbox', async () => {
    const { user } = await renderElement(
      <CheckboxTree multiple checkbox={(item) => item.id !== 'music'} />,
    );
    const music = screen.getByTestId('music');
    expect(music).toHaveAttribute('aria-selected', 'false');

    await user.click(screen.getByText('Music'));

    expect(music).toHaveAttribute('aria-selected', 'true');
    expect(music).not.toHaveAttribute('aria-checked');
  });

  it('announces an item its descendants check as selected, and unchecks it on a press', async () => {
    const onSelectedItemsChange = vi.fn();
    const { user } = await renderElement(
      <CheckboxTree
        multiple
        defaultSelectedItems={['resume', 'cover-letter']}
        onSelectedItemsChange={onSelectedItemsChange}
      />,
    );
    expect(screen.getByTestId('checkbox-documents')).toHaveAttribute('data-checked');
    expect(screen.getByTestId('documents')).toHaveAttribute('aria-selected', 'true');

    await user.click(screen.getByText('Documents'));

    expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual([]);
    expect(screen.getByTestId('documents')).not.toHaveAttribute('aria-selected', 'true');
  });

  it('keeps announcing a checked item as selected while one of its checkboxes remains', async () => {
    function TwoCheckboxes(props: { second: boolean }) {
      return (
        <parts.Root
          items={items}
          multiple
          defaultExpandedItems={['documents']}
          defaultSelectedItems={['resume', 'cover-letter']}
        >
          <parts.List>
            {(item: Tree.DefaultItem) => (
              <parts.Item itemId={item.id} data-testid={item.id}>
                <Tree.Checkbox />
                {props.second ? <Tree.Checkbox /> : null}
                {item.label}
              </parts.Item>
            )}
          </parts.List>
        </parts.Root>
      );
    }
    const { setProps } = await renderElement(<TwoCheckboxes second />);
    expect(screen.getByTestId('documents')).toHaveAttribute('aria-selected', 'true');

    await setProps({ second: false });

    expect(screen.getByTestId('documents')).toHaveAttribute('aria-selected', 'true');
  });

  it.skipIf(controls)(
    'announces the selection of its item instead once its row renders no checkbox',
    async () => {
      const { setProps } = await renderElement(
        <CheckboxTree multiple defaultSelectedItems={['resume', 'cover-letter']} />,
      );
      const documents = screen.getByTestId('documents');
      expect(documents).toHaveAttribute('aria-checked', 'true');

      await setProps({ checkbox: (item: Tree.DefaultItem) => item.id !== 'documents' });

      expect(documents).not.toHaveAttribute('aria-checked');
      // Its descendants checked it, but the selection doesn't hold it.
      expect(documents).toHaveAttribute('aria-selected', 'false');
    },
  );

  it('is hidden from assistive technology and never takes focus', async () => {
    const { user } = await renderElement(<CheckboxTree multiple />);
    const checkbox = screen.getByTestId('checkbox-music');
    expect(checkbox).toHaveAttribute('aria-hidden', 'true');
    expect(checkbox).not.toHaveAttribute('tabindex');

    await user.click(checkbox);

    expect(screen.getByTestId('music')).toHaveFocus();
  });

  it.each([{ multiple: true }, { multiple: 'opt-in' }] as const)(
    'toggles its item with checkbox propagation on a click with multiple=$multiple',
    async ({ multiple }) => {
      const onSelectedItemsChange = vi.fn();
      const { user } = await renderElement(
        <CheckboxTree
          multiple={multiple}
          defaultSelectedItems={['music']}
          onSelectedItemsChange={onSelectedItemsChange}
        />,
      );
      const checkbox = screen.getByTestId('checkbox-documents');

      await user.click(checkbox);
      // Once: the item's own click doesn't press it again.
      expect(onSelectedItemsChange).toHaveBeenCalledTimes(1);
      expect(new Set(onSelectedItemsChange.mock.lastCall?.[0])).toEqual(
        new Set(['documents', 'resume', 'cover-letter', 'music']),
      );

      await user.click(checkbox);
      expect(onSelectedItemsChange).toHaveBeenCalledTimes(2);
      expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['music']);
    },
  );

  it('does not expand its item with expandOnClick', async () => {
    const { user } = await renderElement(
      <CheckboxTree multiple expandOnClick defaultExpandedItems={[]} />,
    );

    await user.click(screen.getByTestId('checkbox-documents'));
    expect(screen.getByTestId('documents')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('documents')).toHaveAttribute('aria-expanded', 'false');

    await user.click(screen.getByText('Documents'));
    expect(screen.getByTestId('documents')).toHaveAttribute('aria-expanded', 'true');
  });

  it('selects a range on a Shift+click', async () => {
    const onSelectedItemsChange = vi.fn();
    await renderElement(
      <CheckboxTree
        items={FLAT_ITEMS}
        multiple="opt-in"
        onSelectedItemsChange={onSelectedItemsChange}
      />,
    );

    fireEvent.click(screen.getByTestId('checkbox-2'));
    expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['2']);
    fireEvent.click(screen.getByTestId('checkbox-4'), { shiftKey: true });

    expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['2', '3', '4']);
  });

  it('does nothing on a click while its item cannot be selected', async () => {
    const onSelectedItemsChange = vi.fn();
    const { user } = await renderElement(
      <CheckboxTree
        items={Tree.createItems(FLAT_ITEMS, {
          getId: (item) => item.id,
          getLabel: (item) => item.label,
          isDisabled: (item) => item.id === '1',
          isSelectionDisabled: (item) => item.id === '2',
        })}
        multiple
        onSelectedItemsChange={onSelectedItemsChange}
      />,
    );
    expect(screen.getByTestId('checkbox-1')).toHaveAttribute('data-disabled');
    expect(screen.getByTestId('checkbox-2')).toHaveAttribute('data-disabled');
    expect(screen.getByTestId('checkbox-3')).not.toHaveAttribute('data-disabled');

    await user.click(screen.getByTestId('checkbox-1'));
    await user.click(screen.getByTestId('checkbox-2'));
    expect(onSelectedItemsChange).not.toHaveBeenCalled();

    await user.click(screen.getByTestId('checkbox-3'));
    expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['3']);
  });

  it.each([
    { name: 'Space', key: ' ' },
    { name: 'Enter', key: 'Enter' },
  ])(
    'toggles its item with checkbox propagation on $name with multiple="opt-in"',
    async ({ key }) => {
      const onSelectedItemsChange = vi.fn();
      await renderElement(
        <CheckboxTree
          multiple="opt-in"
          defaultSelectedItems={['cover-letter']}
          onSelectedItemsChange={onSelectedItemsChange}
        />,
      );
      const item = screen.getByTestId('resume');
      act(() => item.focus());

      fireEvent.keyDown(item, { key });

      expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual([
        'cover-letter',
        'resume',
        'documents',
      ]);
    },
  );

  it.each([
    { name: 'keeps the selection', checkbox: true, expected: ['documents'] },
    { name: 'moves the selection', checkbox: false, expected: ['music'] },
  ])(
    '$name when the arrow keys move focus to an item with multiple="opt-in" (checkbox: $checkbox)',
    async ({ checkbox, expected }) => {
      await renderElement(
        <CheckboxTree
          multiple="opt-in"
          defaultExpandedItems={[]}
          defaultSelectedItems={['documents']}
          checkbox={(item) => checkbox || item.id !== 'music'}
        />,
      );
      const documents = screen.getByTestId('documents');
      act(() => documents.focus());

      fireEvent.keyDown(documents, { key: 'ArrowDown' });

      expect(screen.getByTestId('music')).toHaveFocus();
      expect(
        ['documents', 'music'].filter(
          (id) => screen.getByTestId(id).getAttribute('aria-selected') === 'true',
        ),
      ).toEqual(expected);
    },
  );

  it('stops selecting its item like a checkbox once it unmounts', async () => {
    const onSelectedItemsChange = vi.fn();
    const { setProps } = await renderElement(
      <CheckboxTree
        items={FLAT_ITEMS}
        multiple="opt-in"
        defaultSelectedItems={['1']}
        onSelectedItemsChange={onSelectedItemsChange}
      />,
    );
    const item = screen.getByTestId('2');

    fireEvent.click(item);
    expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['1', '2']);

    await setProps({ checkbox: () => false });
    expect(screen.queryByTestId('checkbox-2')).toBe(null);
    fireEvent.click(item);

    expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['2']);
  });
});
