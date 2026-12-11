import { describe, it, expect, vi } from 'vitest';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import type { BaseUIChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { buildItemsState } from './itemIndex';
import { EMPTY_SET } from './selectors';
import { TreeControlledValue } from './controlledValue';
import type { TreeValueChange } from './controlledValue';
import type { TreeItemValue, TreeState } from './types';

const readers = {
  itemToValue: (item: { value: string }) => item.value,
  itemToStringLabel: (item: { value: string }) => item.value,
  itemToChildren: () => undefined,
  isItemDisabled: () => false,
  isItemSelectionDisabled: () => false,
};

type Model = readonly TreeItemValue[];
type Callback = (model: TreeItemValue[], details: BaseUIChangeEventDetails<string>) => void;

/**
 * A value on the items `a`, `b` and `c`, which a parent controls when `controlled`. The parent
 * passes a prop with `pass`, as its render does. `keptMissingValues` are the values without an
 * item that the tree reports, all of them by default, as for a selection.
 */
function setup({
  value = [] as Model,
  controlled = false,
  keptMissingValues = null as ReadonlySet<TreeItemValue> | null,
  onChange = (() => {}) as Callback,
} = {}) {
  let items = ['a', 'b', 'c'];
  let state = {
    ...buildItemsState(
      items.map((itemValue) => ({ value: itemValue })),
      readers,
    ),
    selectedValue: value,
    selectedValueProp: controlled ? value : undefined,
  } as TreeState;
  const callback = vi.fn(onChange);
  const controlledValue = new TreeControlledValue<Model, string>(
    {
      get state() {
        return state;
      },
    },
    {
      key: 'selectedValue',
      report: callback,
      write: (model) => {
        state = { ...state, selectedValue: model };
      },
      getKeptMissingValues: () => keptMissingValues,
    },
  );
  const changes: TreeValueChange<Model, string>[] = [];
  controlledValue.subscribe((change) => changes.push(change));

  return {
    controlledValue,
    changes,
    getValue: () => state.selectedValue as Model,
    /** The models the callback received. */
    getReports: () => callback.mock.calls.map(([model]) => model),
    getReasons: () => callback.mock.calls.map(([, details]) => details.reason),
    propose(model: Model, payload?: string) {
      controlledValue.propose(model, createChangeEventDetails(REASONS.itemPress), payload);
    },
    /** The parent passes a prop. */
    pass(prop: Model) {
      state = { ...state, selectedValueProp: prop };
      controlledValue.handlePropChange(prop);
    },
    /** Removes items, as a transaction does. */
    remove(...removedValues: TreeItemValue[]) {
      const pruning = controlledValue.prune(new Set(removedValues), state);
      items = items.filter((itemValue) => !removedValues.includes(itemValue));
      state = {
        ...state,
        ...buildItemsState(
          items.map((itemValue) => ({ value: itemValue })),
          readers,
        ),
        ...pruning.updates,
      };
      pruning.dispatch();
    },
  };
}

describe('TreeControlledValue', () => {
  describe('while uncontrolled', () => {
    it('writes a change and passes its payload once the callback took it', () => {
      const tree = setup();

      tree.propose(['a'], 'anchor');

      expect(tree.getReports()).toEqual([['a']]);
      expect(tree.getValue()).toEqual(['a']);
      expect(tree.changes).toEqual([
        { value: ['a'], previous: [], proposal: expect.objectContaining({ payload: 'anchor' }) },
      ]);
    });

    it('leaves the value as it is when the callback cancels the change', () => {
      const tree = setup({ onChange: (_model, details) => details.cancel() });

      tree.propose(['a'], 'anchor');

      expect(tree.getReports()).toEqual([['a']]);
      expect(tree.getValue()).toEqual([]);
      expect(tree.changes).toEqual([]);
    });

    it('runs an action called from the callback once the change is written, on top of it', () => {
      const tree = setup({
        onChange: (model) => {
          if (model.length === 1) {
            tree.controlledValue.run(() => tree.propose([...tree.getValue(), 'b']));
          }
        },
      });

      tree.propose(['a']);

      expect(tree.getReports()).toEqual([['a'], ['a', 'b']]);
      expect(tree.getValue()).toEqual(['a', 'b']);
    });

    it('writes a change to values the parent is not told about without reporting it', () => {
      // As for the expansion: the values without an item are only reported while the parent passes them.
      const tree = setup({ keptMissingValues: EMPTY_SET });

      tree.propose(['added-later'], 'anchor');

      expect(tree.getReports()).toEqual([]);
      expect(tree.getValue()).toEqual(['added-later']);
      expect(tree.changes).toEqual([
        {
          value: ['added-later'],
          previous: [],
          proposal: expect.objectContaining({ payload: 'anchor' }),
        },
      ]);
    });

    it('writes a change made after an items change even when the callback cancels it', () => {
      const tree = setup({ onChange: (_model, details) => details.cancel() });

      tree.controlledValue.adjust(['a'], createChangeEventDetails(REASONS.none));

      expect(tree.getReports()).toEqual([['a']]);
      expect(tree.getValue()).toEqual(['a']);
    });
  });

  describe('while controlled', () => {
    it('reports a change and waits for the parent to pass it back', () => {
      const tree = setup({ controlled: true });

      tree.propose(['a'], 'anchor');
      expect(tree.getReports()).toEqual([['a']]);
      expect(tree.getValue()).toEqual([]);
      expect(tree.changes).toEqual([]);

      tree.pass(['a']);

      expect(tree.getValue()).toEqual(['a']);
      expect(tree.changes).toEqual([
        { value: ['a'], previous: [], proposal: expect.objectContaining({ payload: 'anchor' }) },
      ]);
    });

    it('takes a change the parent passes back from its callback', () => {
      const tree = setup({ controlled: true, onChange: (model) => tree.pass(model) });

      tree.propose(['a'], 'anchor');

      expect(tree.getValue()).toEqual(['a']);
      expect(tree.changes).toEqual([
        { value: ['a'], previous: [], proposal: expect.objectContaining({ payload: 'anchor' }) },
      ]);
    });

    it('takes a change the parent passes back in another order', () => {
      const tree = setup({ controlled: true });

      tree.propose(['a', 'b'], 'anchor');
      tree.pass(['b', 'a']);

      expect(tree.changes).toEqual([
        {
          value: ['b', 'a'],
          previous: [],
          proposal: expect.objectContaining({ payload: 'anchor' }),
        },
      ]);
    });

    it('keeps waiting while the parent passes a copy of the value', () => {
      const tree = setup({ value: ['a'], controlled: true });

      tree.propose(['a', 'b'], 'anchor');
      tree.pass(['a']);
      expect(tree.changes).toEqual([]);
      tree.pass(['a', 'b']);

      expect(tree.changes).toEqual([
        {
          value: ['a', 'b'],
          previous: ['a'],
          proposal: expect.objectContaining({ payload: 'anchor' }),
        },
      ]);
    });

    it('treats a value the parent passes instead of the change as its own', () => {
      const tree = setup({ controlled: true });

      tree.propose(['a'], 'anchor');
      tree.pass(['b']);
      // The change is dropped, so the same value later is the parent's too.
      tree.pass(['a']);

      expect(tree.getValue()).toEqual(['a']);
      expect(tree.changes).toEqual([
        { value: ['b'], previous: [], proposal: null },
        { value: ['a'], previous: ['b'], proposal: null },
      ]);
    });

    it("treats the value of a change the callback canceled as the parent's own", () => {
      const tree = setup({ controlled: true, onChange: (_model, details) => details.cancel() });

      tree.propose(['a'], 'anchor');
      tree.pass(['a']);

      expect(tree.changes).toEqual([{ value: ['a'], previous: [], proposal: null }]);
    });

    it('passes the payload of a change that leaves the value as it is at once', () => {
      const tree = setup({ value: ['a'], controlled: true });

      tree.propose(['a'], 'anchor');

      expect(tree.getReports()).toEqual([]);
      expect(tree.changes).toEqual([
        { value: ['a'], previous: ['a'], proposal: expect.objectContaining({ payload: 'anchor' }) },
      ]);
    });

    it('keeps the values without an item that the parent passes in a report', () => {
      // As for the expansion, which only reports these while the parent passes them.
      const tree = setup({
        value: ['a', 'filtered-out'],
        controlled: true,
        keptMissingValues: new Set(['filtered-out']),
      });

      tree.propose(['a', 'filtered-out', 'b', 'unknown']);

      expect(tree.getReports()).toEqual([['a', 'filtered-out', 'b']]);
    });
  });

  describe('removals', () => {
    it('writes the value without the removed items while uncontrolled, and reports it', () => {
      const tree = setup({ value: ['a', 'b'], onChange: (_model, details) => details.cancel() });

      tree.remove('a');

      expect(tree.getValue()).toEqual(['b']);
      expect(tree.getReports()).toEqual([['b']]);
      expect(tree.getReasons()).toEqual([REASONS.missing]);
    });

    it('does not report a removed value the parent still passes', () => {
      const tree = setup({ value: ['a', 'b'], controlled: true });

      tree.remove('a');
      // The parent hasn't passed the value without `a` yet.
      tree.propose(['a', 'b', 'c']);

      expect(tree.getValue()).toEqual(['a', 'b']);
      expect(tree.getReports()).toEqual([['b'], ['b', 'c']]);
    });

    it('does not report a value an earlier removal dropped in the report of a later one', () => {
      const tree = setup({ value: ['a', 'b', 'c'], controlled: true });

      tree.remove('a');
      tree.remove('b');

      expect(tree.getReports()).toEqual([['b', 'c'], ['c']]);
    });

    it('does not report a removed value the parent passes again before applying the removal', () => {
      const tree = setup({ value: ['a', 'b'], controlled: true });

      tree.remove('a');
      // The parent renders again, with a copy of the value it had.
      tree.pass(['a', 'b']);
      tree.propose(['a', 'b', 'c']);

      expect(tree.getReports()).toEqual([['b'], ['b', 'c']]);
    });

    it('reports a removed value again once the parent passed the value without it', () => {
      const tree = setup({ value: ['a', 'b'], controlled: true });

      tree.remove('a');
      tree.pass(['b']);
      // Such as an item added in the same handler, which renders later.
      tree.propose(['b', 'a']);

      expect(tree.getReports()).toEqual([['b'], ['b', 'a']]);
    });

    it('takes a removal the parent passes back without moving the payload', () => {
      const tree = setup({ value: ['a', 'b'], controlled: true });

      tree.remove('a');
      tree.pass(['b']);

      expect(tree.changes).toEqual([
        {
          value: ['b'],
          previous: ['a', 'b'],
          proposal: expect.objectContaining({ reason: REASONS.missing, payload: undefined }),
        },
      ]);
    });
  });
});
