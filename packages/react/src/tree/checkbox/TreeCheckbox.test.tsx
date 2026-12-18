import * as React from 'react';
import { expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { describeTree } from '#test-utils/describeTree';
import { Tree } from '..';

const items: Tree.DefaultItem[] = [
  {
    value: 'documents',
    label: 'Documents',
    children: [
      { value: 'resume', label: 'Resume' },
      { value: 'cover-letter', label: 'Cover Letter' },
    ],
  },
  { value: 'music', label: 'Music' },
];

const FLAT_ITEMS: Tree.DefaultItem[] = [
  { value: '1', label: 'One' },
  { value: '2', label: 'Two' },
  { value: '3', label: 'Three' },
  { value: '4', label: 'Four' },
];

describeTree('<Tree.Checkbox />', ({ renderElement, parts }) => {
  /** Renders each item with a checkbox, unless `checkbox` leaves it out. */
  function CheckboxTree(
    props: Omit<Tree.Root.Props<Tree.DefaultItem, boolean | 'opt-in'>, 'children'> & {
      checkbox?: (item: Tree.DefaultItem) => boolean;
      checkboxProps?: Tree.Checkbox.Props;
    },
  ) {
    const { checkbox = () => true, checkboxProps, ...rootProps } = props;
    return (
      <parts.Root items={items} defaultExpandedValue={['documents']} {...rootProps}>
        <parts.List>
          {(item: Tree.DefaultItem) => (
            <parts.Item value={item.value} data-testid={item.value}>
              {checkbox(item) ? (
                <Tree.Checkbox data-testid={`checkbox-${item.value}`} {...checkboxProps} />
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
        defaultSelectedValue={['resume']}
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

  it('reports the selection on its item with aria-selected, and a partial one only visually', async () => {
    await renderElement(<CheckboxTree multiple defaultSelectedValue={['resume']} />);
    expect(screen.getByTestId('checkbox-documents')).toHaveAttribute('data-indeterminate');

    expect(screen.getByTestId('documents')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('resume')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('documents')).not.toHaveAttribute('aria-checked');
    expect(screen.getByTestId('resume')).not.toHaveAttribute('aria-checked');
  });

  it('announces an item its descendants check as selected, and unchecks it on a press', async () => {
    const onSelectedValueChange = vi.fn();
    const { user } = await renderElement(
      <CheckboxTree
        multiple
        defaultSelectedValue={['resume', 'cover-letter']}
        onSelectedValueChange={onSelectedValueChange}
      />,
    );
    expect(screen.getByTestId('checkbox-documents')).toHaveAttribute('data-checked');
    expect(screen.getByTestId('documents')).toHaveAttribute('aria-selected', 'true');

    await user.click(screen.getByText('Documents'));

    expect(onSelectedValueChange.mock.lastCall?.[0]).toEqual([]);
    expect(screen.getByTestId('documents')).toHaveAttribute('aria-selected', 'false');
  });

  it('keeps announcing a checked item as selected while one of its checkboxes remains', async () => {
    function TwoCheckboxes(props: { second: boolean }) {
      return (
        <parts.Root
          items={items}
          multiple
          defaultExpandedValue={['documents']}
          defaultSelectedValue={['resume', 'cover-letter']}
        >
          <parts.List>
            {(item: Tree.DefaultItem) => (
              <parts.Item value={item.value} data-testid={item.value}>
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

  it('stops announcing an item its descendants check as selected once its row renders no checkbox', async () => {
    const { setProps } = await renderElement(
      <CheckboxTree multiple defaultSelectedValue={['resume', 'cover-letter']} />,
    );
    const documents = screen.getByTestId('documents');
    expect(documents).toHaveAttribute('aria-selected', 'true');

    await setProps({ checkbox: (item: Tree.DefaultItem) => item.value !== 'documents' });

    // Its descendants checked it, but the selection doesn't hold it.
    expect(documents).toHaveAttribute('aria-selected', 'false');
  });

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
      const onSelectedValueChange = vi.fn();
      const { user } = await renderElement(
        <CheckboxTree
          multiple={multiple}
          defaultSelectedValue={['music']}
          onSelectedValueChange={onSelectedValueChange}
        />,
      );
      const checkbox = screen.getByTestId('checkbox-documents');

      await user.click(checkbox);
      // Once: the item's own click doesn't press it again.
      expect(onSelectedValueChange).toHaveBeenCalledTimes(1);
      expect(new Set(onSelectedValueChange.mock.lastCall?.[0])).toEqual(
        new Set(['documents', 'resume', 'cover-letter', 'music']),
      );

      await user.click(checkbox);
      expect(onSelectedValueChange).toHaveBeenCalledTimes(2);
      expect(onSelectedValueChange.mock.lastCall?.[0]).toEqual(['music']);
    },
  );

  it('does not expand its item with expandOnClick', async () => {
    const { user } = await renderElement(
      <CheckboxTree multiple expandOnClick defaultExpandedValue={[]} />,
    );

    await user.click(screen.getByTestId('checkbox-documents'));
    expect(screen.getByTestId('documents')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('documents')).toHaveAttribute('aria-expanded', 'false');

    await user.click(screen.getByText('Documents'));
    expect(screen.getByTestId('documents')).toHaveAttribute('aria-expanded', 'true');
  });

  it.each([
    { name: 'Shift', modifiers: {}, expected: ['2', '3', '4'] },
    { name: 'Ctrl+Shift', modifiers: { ctrlKey: true }, expected: ['1', '2', '3', '4'] },
    { name: 'Cmd+Shift', modifiers: { metaKey: true }, expected: ['1', '2', '3', '4'] },
  ])('selects a range on a $name+click', async ({ modifiers, expected }) => {
    const onSelectedValueChange = vi.fn();
    await renderElement(
      <CheckboxTree
        items={FLAT_ITEMS}
        multiple="opt-in"
        defaultSelectedValue={['1']}
        onSelectedValueChange={onSelectedValueChange}
      />,
    );

    fireEvent.click(screen.getByTestId('checkbox-2'));
    expect(onSelectedValueChange.mock.lastCall?.[0]).toEqual(['1', '2']);
    fireEvent.click(screen.getByTestId('checkbox-4'), { shiftKey: true, ...modifiers });

    expect(onSelectedValueChange.mock.lastCall?.[0]).toEqual(expected);
  });

  it('does nothing on a click while its item cannot be selected', async () => {
    const onSelectedValueChange = vi.fn();
    const { user } = await renderElement(
      <CheckboxTree
        items={Tree.createItems(FLAT_ITEMS, {
          getValue: (item) => item.value,
          getLabel: (item) => item.label,
          isDisabled: (item) => item.value === '1',
          isSelectionDisabled: (item) => item.value === '2',
        })}
        multiple
        onSelectedValueChange={onSelectedValueChange}
      />,
    );
    expect(screen.getByTestId('checkbox-1')).toHaveAttribute('data-disabled');
    expect(screen.getByTestId('checkbox-2')).toHaveAttribute('data-disabled');
    expect(screen.getByTestId('checkbox-3')).not.toHaveAttribute('data-disabled');

    await user.click(screen.getByTestId('checkbox-1'));
    await user.click(screen.getByTestId('checkbox-2'));
    expect(onSelectedValueChange).not.toHaveBeenCalled();

    await user.click(screen.getByTestId('checkbox-3'));
    expect(onSelectedValueChange.mock.lastCall?.[0]).toEqual(['3']);
  });

  it.each([
    { name: 'Space', key: ' ' },
    { name: 'Enter', key: 'Enter' },
  ])(
    'toggles its item with checkbox propagation on $name with multiple="opt-in"',
    async ({ key }) => {
      const onSelectedValueChange = vi.fn();
      await renderElement(
        <CheckboxTree
          multiple="opt-in"
          defaultSelectedValue={['cover-letter']}
          onSelectedValueChange={onSelectedValueChange}
        />,
      );
      const item = screen.getByTestId('resume');
      act(() => item.focus());

      fireEvent.keyDown(item, { key });

      expect(onSelectedValueChange.mock.lastCall?.[0]).toEqual([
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
    '$name when the arrow keys move focus to an item with activateOnFocus (checkbox: $checkbox)',
    async ({ checkbox, expected }) => {
      await renderElement(
        <CheckboxTree
          multiple="opt-in"
          activateOnFocus
          defaultExpandedValue={[]}
          defaultSelectedValue={['documents']}
          checkbox={(item) => checkbox || item.value !== 'music'}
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
    const onSelectedValueChange = vi.fn();
    const { setProps } = await renderElement(
      <CheckboxTree
        items={FLAT_ITEMS}
        multiple="opt-in"
        defaultSelectedValue={['1']}
        onSelectedValueChange={onSelectedValueChange}
      />,
    );
    const item = screen.getByTestId('2');

    fireEvent.click(item);
    expect(onSelectedValueChange.mock.lastCall?.[0]).toEqual(['1', '2']);

    await setProps({ checkbox: () => false });
    expect(screen.queryByTestId('checkbox-2')).toBe(null);
    fireEvent.click(item);

    expect(onSelectedValueChange.mock.lastCall?.[0]).toEqual(['2']);
  });
});
