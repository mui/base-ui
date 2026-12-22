import { describe, it, expect } from 'vitest';
import { buildItemsState, getChangedParentValues } from './itemIndex';
import { getCheckboxStatus, reconcileCheckboxSelection, setItemChecked } from './checkboxHierarchy';
import type { CheckboxHierarchy, CheckboxSelectionStatus } from './checkboxHierarchy';
import type { TreeCheckboxSelectionPropagation, TreeItemValue } from './types';
import { TEST_COLLECTION } from './test-utils';
import type { TestItem } from './test-utils';

const BOTH: TreeCheckboxSelectionPropagation = { parents: true, descendants: true };
const PARENTS: TreeCheckboxSelectionPropagation = { parents: true, descendants: false };
const DESCENDANTS: TreeCheckboxSelectionPropagation = { parents: false, descendants: true };
const NONE: TreeCheckboxSelectionPropagation = { parents: false, descendants: false };

function buildHierarchy(
  items: TestItem[],
  propagation: TreeCheckboxSelectionPropagation,
): CheckboxHierarchy {
  return { ...buildItemsState(items, TEST_COLLECTION), checkboxSelectionPropagation: propagation };
}

/** A parent `p` with the children `c1` and `c2`, or the ones given. */
function family(...children: TestItem[]): TestItem[] {
  return [
    { value: 'p', children: children.length > 0 ? children : [{ value: 'c1' }, { value: 'c2' }] },
  ];
}

describe('getCheckboxStatus', () => {
  it.each<{
    name: string;
    items: TestItem[];
    propagation: TreeCheckboxSelectionPropagation;
    selection: TreeItemValue[];
    itemValue: TreeItemValue;
    expected: CheckboxSelectionStatus;
  }>([
    {
      name: 'a selected item is checked',
      items: family(),
      propagation: BOTH,
      selection: ['p'],
      itemValue: 'p',
      expected: 'checked',
    },
    {
      name: 'a selected disabled item is checked',
      items: [{ value: 'a', disabled: true }],
      propagation: BOTH,
      selection: ['a'],
      itemValue: 'a',
      expected: 'checked',
    },
    {
      name: "a selected item that doesn't support selection is empty",
      items: [{ value: 'a', locked: true }],
      propagation: BOTH,
      selection: ['a'],
      itemValue: 'a',
      expected: 'empty',
    },
    {
      name: 'a parent without selected descendants is empty',
      items: family(),
      propagation: BOTH,
      selection: [],
      itemValue: 'p',
      expected: 'empty',
    },
    {
      name: 'a parent with some selected descendants is indeterminate',
      items: [
        { value: 'p', children: [{ value: 'a', children: [{ value: 'a1' }] }, { value: 'b' }] },
      ],
      propagation: BOTH,
      selection: ['a1'],
      itemValue: 'p',
      expected: 'indeterminate',
    },
    {
      name: 'a parent whose descendants are all selected is checked with propagation in both directions',
      items: family(),
      propagation: BOTH,
      selection: ['c1', 'c2'],
      itemValue: 'p',
      expected: 'checked',
    },
    {
      name: 'a parent whose descendants are all selected is indeterminate without parents propagation',
      items: family(),
      propagation: DESCENDANTS,
      selection: ['c1', 'c2'],
      itemValue: 'p',
      expected: 'indeterminate',
    },
    {
      name: 'a parent with some selected descendants is indeterminate without propagation',
      items: family(),
      propagation: NONE,
      selection: ['c1'],
      itemValue: 'p',
      expected: 'indeterminate',
    },
    {
      name: 'a parent ignores its disabled children',
      items: family({ value: 'c1' }, { value: 'c2', disabled: true }),
      propagation: BOTH,
      selection: ['c1'],
      itemValue: 'p',
      expected: 'checked',
    },
    {
      name: "a parent ignores its children that don't support selection",
      items: family({ value: 'c1' }, { value: 'c2', locked: true }),
      propagation: BOTH,
      selection: ['c1'],
      itemValue: 'p',
      expected: 'checked',
    },
    {
      name: 'a parent ignores the descendants a disabled child disables',
      items: family({ value: 'a', disabled: true, children: [{ value: 'a1' }] }, { value: 'b' }),
      propagation: BOTH,
      selection: ['b'],
      itemValue: 'p',
      expected: 'checked',
    },
    {
      name: 'a parent counts the selected items several levels below it',
      items: [
        {
          value: 'p',
          children: [
            { value: 'a', children: [{ value: 'a1', children: [{ value: 'a11' }] }] },
            { value: 'b' },
          ],
        },
      ],
      propagation: BOTH,
      selection: ['a11'],
      itemValue: 'p',
      expected: 'indeterminate',
    },
    {
      name: 'a parent ignores its selected disabled children',
      items: family({ value: 'c1', disabled: true }, { value: 'c2' }),
      propagation: PARENTS,
      selection: ['c1'],
      itemValue: 'p',
      expected: 'empty',
    },
  ])('$name', ({ items, propagation, selection, itemValue, expected }) => {
    expect(
      getCheckboxStatus(buildHierarchy(items, propagation), new Set(selection), itemValue),
    ).toBe(expected);
  });

  it('counts again for another selection', () => {
    const hierarchy = buildHierarchy(family(), BOTH);
    expect(getCheckboxStatus(hierarchy, new Set(['c1']), 'p')).toBe('indeterminate');

    expect(getCheckboxStatus(hierarchy, new Set(['c1', 'c2']), 'p')).toBe('checked');
  });

  it('counts again when an item gets disabled without a change of the hierarchy', () => {
    const hierarchy = buildHierarchy(family(), BOTH);
    const selection = new Set(['c1']);
    expect(getCheckboxStatus(hierarchy, selection, 'p')).toBe('indeterminate');

    const disabled = buildItemsState(
      family({ value: 'c1' }, { value: 'c2', disabled: true }),
      TEST_COLLECTION,
    );
    expect(
      getCheckboxStatus({ ...hierarchy, itemMetaLookup: disabled.itemMetaLookup }, selection, 'p'),
    ).toBe('checked');
  });
});

describe('setItemChecked', () => {
  const deepFamily = (parent: Partial<TestItem> = {}): TestItem[] => [
    { value: 'a', children: [{ value: 'p', ...parent, children: [{ value: 'c1' }] }] },
  ];

  it.each<{
    name: string;
    items: TestItem[];
    propagation: TreeCheckboxSelectionPropagation;
    selection: TreeItemValue[];
    itemValue: TreeItemValue;
    checked: boolean | undefined;
    expected: TreeItemValue[];
  }>([
    {
      name: 'checking a parent checks its descendants',
      items: family(),
      propagation: DESCENDANTS,
      selection: [],
      itemValue: 'p',
      checked: true,
      expected: ['p', 'c1', 'c2'],
    },
    {
      name: 'checking a parent leaves its descendants without descendants propagation',
      items: family(),
      propagation: PARENTS,
      selection: [],
      itemValue: 'p',
      checked: true,
      expected: ['p'],
    },
    {
      name: "checking a selected parent that isn't fully checked checks its descendants",
      items: family(),
      propagation: DESCENDANTS,
      selection: ['p'],
      itemValue: 'p',
      checked: true,
      expected: ['p', 'c1', 'c2'],
    },
    {
      name: 'checking a parent skips its disabled descendants',
      items: family({ value: 'c1' }, { value: 'c2', disabled: true }, { value: 'c3' }),
      propagation: DESCENDANTS,
      selection: [],
      itemValue: 'p',
      checked: true,
      expected: ['p', 'c1', 'c3'],
    },
    {
      name: "checking a parent skips a child that doesn't support selection, but not its descendants",
      items: family({ value: 'f', locked: true, children: [{ value: 'f1' }] }, { value: 'c2' }),
      propagation: DESCENDANTS,
      selection: [],
      itemValue: 'p',
      checked: true,
      expected: ['p', 'f1', 'c2'],
    },
    {
      name: 'checking the last unchecked child checks its ancestors with parents propagation',
      items: deepFamily(),
      propagation: PARENTS,
      selection: [],
      itemValue: 'c1',
      checked: true,
      expected: ['c1', 'p', 'a'],
    },
    {
      name: 'checking the last unchecked child leaves the parent without parents propagation',
      items: family(),
      propagation: DESCENDANTS,
      selection: ['c2'],
      itemValue: 'c1',
      checked: true,
      expected: ['c2', 'c1'],
    },
    {
      name: 'checking the last checkable child checks the parent, ignoring a disabled child',
      items: family({ value: 'c1' }, { value: 'c2', disabled: true }),
      propagation: PARENTS,
      selection: [],
      itemValue: 'c1',
      checked: true,
      expected: ['c1', 'p'],
    },
    {
      name: "checking the last checkable child checks the parent, ignoring a child that doesn't support selection",
      items: family({ value: 'c1' }, { value: 'c2', locked: true }),
      propagation: PARENTS,
      selection: [],
      itemValue: 'c1',
      checked: true,
      expected: ['c1', 'p'],
    },
    {
      name: "checking the last unchecked child leaves a parent that doesn't support selection",
      items: [{ value: 'p', locked: true, children: [{ value: 'c1' }, { value: 'c2' }] }],
      propagation: PARENTS,
      selection: ['c2'],
      itemValue: 'c1',
      checked: true,
      expected: ['c2', 'c1'],
    },
    {
      name: 'checking an item propagates nothing without propagation',
      items: family(),
      propagation: NONE,
      selection: ['c2'],
      itemValue: 'c1',
      checked: true,
      expected: ['c2', 'c1'],
    },
    {
      name: 'unchecking a parent unchecks its descendants',
      items: family(),
      propagation: DESCENDANTS,
      selection: ['p', 'c1', 'c2'],
      itemValue: 'p',
      checked: false,
      expected: [],
    },
    {
      name: 'unchecking a parent keeps its selected disabled descendants',
      items: family({ value: 'c1' }, { value: 'c2', disabled: true }, { value: 'c3' }),
      propagation: DESCENDANTS,
      selection: ['p', 'c1', 'c2', 'c3'],
      itemValue: 'p',
      checked: false,
      expected: ['c2'],
    },
    {
      name: 'unchecking a child keeps the parent without parents propagation',
      items: family(),
      propagation: DESCENDANTS,
      selection: ['p', 'c1', 'c2'],
      itemValue: 'c1',
      checked: false,
      expected: ['p', 'c2'],
    },
    {
      name: 'unchecking a child unchecks its ancestors with parents propagation',
      items: deepFamily(),
      propagation: PARENTS,
      selection: ['a', 'p', 'c1'],
      itemValue: 'c1',
      checked: false,
      expected: [],
    },
    {
      name: 'unchecking a child keeps a selected disabled ancestor, and unchecks the ones above it',
      items: deepFamily({ disabled: true }),
      propagation: PARENTS,
      selection: ['a', 'p', 'c1'],
      itemValue: 'c1',
      checked: false,
      expected: ['p'],
    },
    {
      name: 'toggling an unchecked item checks it',
      items: family(),
      propagation: NONE,
      selection: [],
      itemValue: 'c1',
      checked: undefined,
      expected: ['c1'],
    },
    {
      name: 'toggling a checked item unchecks it',
      items: family(),
      propagation: NONE,
      selection: ['c1'],
      itemValue: 'c1',
      checked: undefined,
      expected: [],
    },
    {
      name: 'toggling a partially checked parent checks it with its descendants',
      items: family(),
      propagation: BOTH,
      selection: ['c1'],
      itemValue: 'p',
      checked: undefined,
      expected: ['c1', 'p', 'c2'],
    },
    {
      name: 'toggling a parent its descendants check unchecks them',
      items: family(),
      propagation: BOTH,
      selection: ['c1', 'c2'],
      itemValue: 'p',
      checked: undefined,
      expected: [],
    },
  ])('$name', ({ items, propagation, selection, itemValue, checked, expected }) => {
    expect(
      setItemChecked(buildHierarchy(items, propagation), selection, itemValue, checked),
    ).toEqual(expected);
  });
});

describe('reconcileCheckboxSelection', () => {
  function reconcile({
    before,
    after,
    propagation,
    selection,
    changedParents,
    checkboxItems = true,
  }: {
    before: TestItem[];
    after: TestItem[];
    propagation: TreeCheckboxSelectionPropagation;
    selection: TreeItemValue[];
    /** The parents the change touched, which default to the ones whose children differ. */
    changedParents?: TreeItemValue[];
    /** Whether the items render a checkbox. */
    checkboxItems?: boolean;
  }) {
    const previousItems = buildItemsState(before, TEST_COLLECTION);
    const hierarchy = buildHierarchy(after, propagation);
    return reconcileCheckboxSelection(
      hierarchy,
      selection,
      {
        previousItems,
        changedParentValues:
          changedParents === undefined
            ? getChangedParentValues(
                previousItems.itemOrderedChildValuesLookup,
                hierarchy.itemOrderedChildValuesLookup,
              )
            : new Set(changedParents),
      },
      () => checkboxItems,
    );
  }

  it.each<{
    name: string;
    before: TestItem[];
    after: TestItem[];
    propagation: TreeCheckboxSelectionPropagation;
    selection: TreeItemValue[];
    changedParents?: TreeItemValue[];
    checkboxItems?: boolean;
    expected: TreeItemValue[] | null;
  }>([
    {
      name: 'checks a child added to a checked parent',
      before: family(),
      after: family({ value: 'c1' }, { value: 'c2' }, { value: 'c3' }),
      propagation: DESCENDANTS,
      selection: ['p', 'c1', 'c2'],
      expected: ['p', 'c1', 'c2', 'c3'],
    },
    {
      name: 'checks a subtree added to a checked parent',
      before: family(),
      after: family(
        { value: 'c1' },
        { value: 'c2' },
        { value: 'c3', children: [{ value: 'c3a' }] },
      ),
      propagation: DESCENDANTS,
      selection: ['p', 'c1', 'c2'],
      expected: ['p', 'c1', 'c2', 'c3', 'c3a'],
    },
    {
      name: 'checks a child moved into a checked parent',
      before: [
        { value: 'p', children: [{ value: 'c1' }] },
        { value: 'q', children: [{ value: 'm' }] },
      ],
      after: [{ value: 'p', children: [{ value: 'c1' }, { value: 'm' }] }, { value: 'q' }],
      propagation: DESCENDANTS,
      selection: ['p', 'c1'],
      expected: ['p', 'c1', 'm'],
    },
    {
      name: 'leaves the unchecked children of a checked parent unchecked when a child is added',
      before: family(),
      after: family({ value: 'c1' }, { value: 'c2' }, { value: 'c3' }),
      propagation: DESCENDANTS,
      selection: ['p', 'c2'],
      expected: ['p', 'c2', 'c3'],
    },
    {
      name: 'leaves a disabled child added to a checked parent unchecked',
      before: family(),
      after: family({ value: 'c1' }, { value: 'c2' }, { value: 'c3', disabled: true }),
      propagation: DESCENDANTS,
      selection: ['p', 'c1', 'c2'],
      expected: null,
    },
    {
      name: "makes a child added to a parent that doesn't support selection follow the closest checkable ancestor",
      before: [
        { value: 'a', children: [{ value: 'f', locked: true, children: [{ value: 'f1' }] }] },
      ],
      after: [
        {
          value: 'a',
          children: [{ value: 'f', locked: true, children: [{ value: 'f1' }, { value: 'f2' }] }],
        },
      ],
      propagation: DESCENDANTS,
      selection: ['a', 'f1'],
      expected: ['a', 'f1', 'f2'],
    },
    {
      name: 'checks no other child when a child of a checked parent is removed',
      before: family(),
      after: family({ value: 'c1' }),
      propagation: DESCENDANTS,
      selection: ['p'],
      expected: null,
    },
    {
      name: 'checks a parent and its ancestors once the last unchecked child is removed',
      before: [
        {
          value: 'a',
          children: [{ value: 'p', children: [{ value: 'c1' }, { value: 'c2' }] }, { value: 'b' }],
        },
      ],
      after: [
        { value: 'a', children: [{ value: 'p', children: [{ value: 'c1' }] }, { value: 'b' }] },
      ],
      propagation: BOTH,
      selection: ['b', 'c1'],
      expected: ['b', 'c1', 'p', 'a'],
    },
    {
      name: "checks a parent whose only checkable descendants are added under items that can't be checked",
      before: [
        { value: 'a', children: [{ value: 'f', locked: true, children: [{ value: 'x' }] }] },
      ],
      after: [
        {
          value: 'a',
          children: [
            {
              value: 'f',
              locked: true,
              children: [{ value: 'g', locked: true, children: [{ value: 'g1' }] }],
            },
          ],
        },
        { value: 'x' },
      ],
      propagation: BOTH,
      selection: ['x'],
      expected: ['x', 'g1', 'a'],
    },
    {
      name: "leaves a parent unchecked once its only children left can't be checked",
      before: [...family({ value: 'c1', disabled: true }, { value: 'c2' }), { value: 'q' }],
      after: [...family({ value: 'c1', disabled: true }), { value: 'q' }],
      propagation: BOTH,
      selection: ['q'],
      expected: null,
    },
    {
      name: "leaves a parent unchecked once its only children left are selected but can't be checked",
      before: family({ value: 'c1', disabled: true }, { value: 'c2' }),
      after: family({ value: 'c1', disabled: true }),
      propagation: BOTH,
      selection: ['c1'],
      expected: null,
    },
    {
      name: 'leaves the parents the change did not touch',
      before: family(),
      after: family({ value: 'c1' }),
      propagation: BOTH,
      selection: ['c1'],
      changedParents: [],
      expected: null,
    },
    {
      name: 'leaves a selection of items without a checkbox when a child is added',
      before: family(),
      after: family({ value: 'c1' }, { value: 'c2' }, { value: 'c3' }),
      propagation: BOTH,
      selection: ['p'],
      checkboxItems: false,
      expected: null,
    },
    {
      name: 'leaves a selection of items without a checkbox when the last unselected child is removed',
      before: family(),
      after: family({ value: 'c1' }),
      propagation: BOTH,
      selection: ['c1'],
      checkboxItems: false,
      expected: null,
    },
    {
      name: 'leaves the selection without propagation',
      before: family(),
      after: family({ value: 'c1' }, { value: 'c2' }, { value: 'c3' }),
      propagation: NONE,
      selection: ['p', 'c1', 'c2'],
      expected: null,
    },
  ])('$name', ({ expected, ...change }) => {
    expect(reconcile(change)).toEqual(expected);
  });

  // The reconcile and the checkbox status must agree on which descendants count.
  it.each<{ name: string; children: TestItem[]; selection: TreeItemValue[]; checked: boolean }>([
    {
      name: 'all its children are selected',
      children: [{ value: 'c1' }, { value: 'c2' }],
      selection: ['c1', 'c2'],
      checked: true,
    },
    {
      name: 'some of its children are selected',
      children: [{ value: 'c1' }, { value: 'c2' }],
      selection: ['c1'],
      checked: false,
    },
    {
      name: 'the children left unselected are disabled',
      children: [{ value: 'c1' }, { value: 'c2', disabled: true }],
      selection: ['c1'],
      checked: true,
    },
    {
      name: 'its selected children are all disabled',
      children: [
        { value: 'c1', disabled: true },
        { value: 'c2', disabled: true },
      ],
      selection: ['c1'],
      checked: false,
    },
    {
      name: "its selected children don't support selection",
      children: [
        { value: 'c1', locked: true },
        { value: 'c2', locked: true },
      ],
      selection: ['c1'],
      checked: false,
    },
  ])(
    'checks a child added to a parent exactly when its checkbox showed checked: $name',
    ({ children, selection, checked }) => {
      const before = family(...children);
      const status = getCheckboxStatus(buildHierarchy(before, BOTH), new Set(selection), 'p');
      expect(status === 'checked').toBe(checked);

      const reconciled = reconcile({
        before,
        after: family(...children, { value: 'c3' }),
        propagation: BOTH,
        selection,
      });
      expect(reconciled?.includes('c3') ?? false).toBe(checked);
    },
  );
});
