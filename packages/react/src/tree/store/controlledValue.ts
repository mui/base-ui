import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { EMPTY_OBJECT, NOOP } from '@base-ui/utils/empty';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import type {
  BaseUIChangeEventDetails,
  ReasonToEvent,
} from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { haveSameMembers } from '../utils/haveSameMembers';
import { normalizeSelectedItems, selectors } from './selectors';
import type { TreeItemValue, TreeState } from './types';

/** A selection or an expansion: its values, or one value or `null` with single selection. */
type TreeValueModel = readonly TreeItemValue[] | TreeItemValue | null;

/** What a change callback receives: a copy, so it can't change the array the tree keeps. */
type ReportedModel<Model> = Model extends readonly (infer Value)[] ? Value[] : Model;

/** What a selection or an expansion does in its own domain. */
interface TreeControlledValueAdapter<Model extends TreeValueModel, Reason extends string> {
  /** The key of the value in the state. The controlled prop is the same key with `Prop`. */
  key: 'selectedValue' | 'expandedValue';
  /** Calls the change callback. */
  report: (model: ReportedModel<Model>, details: BaseUIChangeEventDetails<Reason>) => void;
  /**
   * Writes a value the tree takes in place of `previous`: a change while uncontrolled, or the
   * prop a controlled parent passes.
   */
  write: (model: Model, previous: Model) => void;
  /**
   * The values without an item that the tree reports, such as the ones the app filters out of
   * the items itself, or `null` for all of them.
   */
  getKeptMissingValues: (state: TreeState<any>) => ReadonlySet<TreeItemValue> | null;
}

/** A change the tree proposed. */
export interface TreeValueProposal<Model, Payload> {
  /** The value reported to the parent. */
  model: Model;
  /** The reason the change was reported with. */
  reason: string;
  /** What the change sets along with the value, such as the range anchor of a selection. */
  payload: Payload | undefined;
}

/** A change the tree took. */
export interface TreeValueChange<Model, Payload> {
  /** The value now. The same as `previous` when the change left it as it was. */
  value: Model;
  previous: Model;
  /** The proposal the change takes, or `null` when a controlled parent passed another value. */
  proposal: TreeValueProposal<Model, Payload> | null;
}

const NOTHING_PRUNED = { updates: EMPTY_OBJECT, dispatch: NOOP };

/**
 * A value of the tree with its controlled prop, such as the selection and `selectedValue`. The
 * tree proposes a change through the change callback, which can cancel it. The tree then writes
 * the change while uncontrolled, or waits for the parent to pass it back, in any order, before
 * the change takes effect. A removal drops the removed items at once, and the removed values
 * a controlled parent still passes aren't reported again until it passes a value without them.
 */
export class TreeControlledValue<
  Model extends TreeValueModel,
  Payload = never,
  Reason extends string = string,
> {
  /** The latest change proposed to a controlled parent, until it passes the change back. */
  private pending: TreeValueProposal<Model, Payload> | null = null;

  /** Consecutive actions in one handler build on the last uncanceled proposal. */
  private actionDraft: Model | undefined;

  /** The values a removal dropped that the controlled prop still holds. */
  private pruned: ReadonlySet<TreeItemValue> | null = null;

  /** The actions called while a change is written, which run once it is. */
  private queue: Array<() => void> | null = null;

  private listeners = new Set<(change: TreeValueChange<Model, Payload>) => void>();

  /** The key of the controlled prop in the state. */
  declare private readonly propKey: 'selectedValueProp' | 'expandedValueProp';

  constructor(
    private readonly store: { readonly state: TreeState<any> },
    private readonly adapter: TreeControlledValueAdapter<Model, Reason>,
  ) {
    this.propKey = `${adapter.key}Prop`;
  }

  /** Only imperative actions see the draft. Rendering and queries still read the prop. */
  public getActionState<State extends TreeState>(state: State, reason: Reason): State {
    if (reason !== REASONS.imperativeAction || this.actionDraft === undefined) {
      return state;
    }
    return { ...state, [this.adapter.key]: this.actionDraft };
  }

  /**
   * Runs an action now, or, when called while a change is written, such as from its callback,
   * once the change is: the change would overwrite it otherwise.
   */
  public run(action: () => void): void {
    if (this.queue == null) {
      action();
    } else {
      this.queue.push(action);
    }
  }

  /**
   * Proposes a change the user or the app makes: reports `model` with the `reason` and `event`
   * of the change, unless the parent would see no change. Unless the callback cancels it,
   * `apply` writes what goes with the change, such as a filtered view's part of it, and the
   * change takes effect.
   */
  public propose(
    model: Model,
    reason: Reason,
    event?: ReasonToEvent<Reason>,
    payload?: Payload,
    apply?: () => void,
  ): void {
    this.commit(model, createChangeEventDetails(reason, event), payload, apply, true);
  }

  /** Proposes a change the tree makes after an items change, which can't be canceled. */
  public adjust(model: Model): void {
    this.commit(
      model,
      createChangeEventDetails(REASONS.none as Reason),
      undefined,
      undefined,
      false,
    );
  }

  /**
   * Takes a new controlled prop: the proposal it passes back, in any order, or a value the
   * parent replaced it with. A copy of the value, such as on a parent render, changes nothing.
   */
  public handlePropChange = (prop: Model | undefined): void => {
    this.actionDraft = undefined;
    this.keepPrunedValuesIn(prop);
    if (prop === undefined) {
      return;
    }
    const previous = this.getValue(this.store.state);
    let proposal: TreeValueProposal<Model, Payload> | null | undefined = this.pending;
    // Without a pending proposal, only the listeners tell a copy of the value from a new one.
    if (proposal == null && this.listeners.size === 0) {
      this.adapter.write(prop, previous);
      return;
    }
    if (proposal != null && haveSameMembers(proposal.model, prop)) {
      this.pending = null;
    } else if (haveSameMembers(previous, prop)) {
      proposal = undefined;
    } else {
      this.pending = null;
      proposal = null;
    }
    this.adapter.write(prop, previous);
    if (proposal !== undefined) {
      this.emit({ value: prop, previous, proposal });
    }
  };

  /**
   * Drops removed items from the value of `state`. Returns the update to apply along with the
   * removal, and a `dispatch` that reports the change once it's applied. The removal already
   * happened, so the change can't be canceled.
   */
  public prune(
    removedValues: ReadonlySet<TreeItemValue>,
    state: TreeState<any>,
  ): { updates: Partial<TreeState<any>>; dispatch: () => void } {
    const value = this.getValue(state);
    const next =
      removedValues.size === 0
        ? value
        : filterModel(value, (itemValue) => !removedValues.has(itemValue));
    if (next === value) {
      return NOTHING_PRUNED;
    }
    const controlled = this.getProp(state) !== undefined;
    if (controlled) {
      // The prop holds them until the parent applies the removal, so a change made meanwhile
      // must not report them again.
      const pruned = new Set(this.pruned);
      for (const itemValue of normalizeSelectedItems(value)) {
        if (removedValues.has(itemValue)) {
          pruned.add(itemValue);
        }
      }
      this.pruned = pruned;
    }
    return {
      updates: controlled ? EMPTY_OBJECT : { [this.adapter.key]: next },
      dispatch: () => {
        this.report(
          {
            model: this.getReported(next, this.store.state),
            reason: REASONS.missing,
            payload: undefined,
          },
          createChangeEventDetails(REASONS.missing as Reason),
        );
      },
    };
  }

  /** Calls `listener` with each change that takes effect. Returns the unsubscriber. */
  public subscribe(listener: (change: TreeValueChange<Model, Payload>) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private commit(
    model: Model,
    details: BaseUIChangeEventDetails<Reason>,
    payload: Payload | undefined,
    apply: (() => void) | undefined,
    cancelable: boolean,
  ): void {
    // An action called from the callback waits for the write, which would overwrite it.
    this.holdNestedChanges(() => {
      const { state } = this.store;
      const proposal = { model: this.getReported(model, state), reason: details.reason, payload };
      // A change the parent can't see, such as expanding an item added in the same handler,
      // isn't reported, and takes effect at once.
      const current =
        details.reason === REASONS.imperativeAction && this.actionDraft !== undefined
          ? this.actionDraft
          : this.getValue(state);
      const visible = !areModelsEqual(this.getReported(current, state), proposal.model);
      if (visible) {
        const previousPending = this.pending;
        this.report(proposal, details);
        if (details.isCanceled && cancelable) {
          if (this.pending === proposal) {
            this.pending = previousPending;
          }
          return;
        }
      }
      apply?.();
      const controlled = this.getProp(this.store.state) !== undefined;
      if (visible && controlled) {
        if (details.reason === REASONS.imperativeAction && this.pending === proposal) {
          if (this.actionDraft === undefined) {
            queueMicrotask(() => {
              this.actionDraft = undefined;
            });
          }
          this.actionDraft = proposal.model;
        }
        return;
      }
      const previous = this.getValue(this.store.state);
      if (!controlled && !areModelsEqual(previous, model)) {
        this.adapter.write(model, previous);
      }
      this.emit({ value: this.getValue(this.store.state), previous, proposal });
    });
  }

  /**
   * Reports a proposal, which a controlled parent passes back to accept it. Recorded before the
   * callback, which can pass it back synchronously.
   */
  private report(
    proposal: TreeValueProposal<Model, Payload>,
    details: BaseUIChangeEventDetails<Reason>,
  ): void {
    if (this.getProp(this.store.state) !== undefined) {
      this.pending = proposal;
    }
    this.adapter.report(copyModel(proposal.model), details);
  }

  /**
   * The model without the values the tree has no item for that it doesn't report: the ones the
   * adapter doesn't keep, and the ones a removal dropped that a controlled parent still passes
   * because it hasn't rendered since. Returns the same model when it keeps every value.
   */
  private getReported(model: Model, state: TreeState<any>): Model {
    const kept = this.adapter.getKeptMissingValues(state);
    const pruned = this.pruned;
    if (kept == null && pruned == null) {
      return model;
    }
    return filterModel(
      model,
      (itemValue) =>
        selectors.hasItem(state, itemValue) ||
        ((kept == null || kept.has(itemValue)) && !pruned?.has(itemValue)),
    );
  }

  /**
   * Keeps leaving out the values a removal dropped that a new prop still holds, such as a copy
   * the parent passes as it renders again before applying the removal.
   */
  private keepPrunedValuesIn(prop: Model | undefined): void {
    const pruned = this.pruned;
    if (pruned == null) {
      return;
    }
    const held = new Set<TreeItemValue>();
    for (const itemValue of prop === undefined ? [] : normalizeSelectedItems(prop)) {
      if (pruned.has(itemValue)) {
        held.add(itemValue);
      }
    }
    this.pruned = held.size > 0 ? held : null;
  }

  private getValue(state: TreeState<any>): Model {
    return state[this.adapter.key] as Model;
  }

  private getProp(state: TreeState<any>): Model | undefined {
    return state[this.propKey] as Model | undefined;
  }

  private emit(change: TreeValueChange<Model, Payload>): void {
    for (const listener of this.listeners) {
      listener(change);
    }
  }

  /** Writes a change, then runs the actions called meanwhile. */
  private holdNestedChanges(write: () => void): void {
    if (this.queue != null) {
      write();
      return;
    }
    const queue: Array<() => void> = [];
    this.queue = queue;
    try {
      write();
    } finally {
      this.queue = null;
    }
    for (const action of queue) {
      action();
    }
  }
}

/** Whether two models hold the same values in the same order. */
function areModelsEqual(a: TreeValueModel, b: TreeValueModel): boolean {
  return a === b || (Array.isArray(a) && Array.isArray(b) && areArraysEqual(a, b));
}

function copyModel<Model extends TreeValueModel>(model: Model): ReportedModel<Model> {
  return (Array.isArray(model) ? [...model] : model) as ReportedModel<Model>;
}

/**
 * The model without the values `keep` rejects, keeping its shape: an array stays an array, and
 * a rejected single value becomes `null`. Returns the same model when it keeps every value.
 */
function filterModel<Model extends TreeValueModel>(
  model: Model,
  keep: (itemValue: TreeItemValue) => boolean,
): Model {
  const value: TreeValueModel = model;
  let kept: TreeValueModel;
  if (value == null) {
    kept = value;
  } else if (Array.isArray(value)) {
    kept = value.filter(keep);
    kept = kept.length === value.length ? value : kept;
  } else {
    kept = keep(value as TreeItemValue) ? value : null;
  }
  return kept as Model;
}
