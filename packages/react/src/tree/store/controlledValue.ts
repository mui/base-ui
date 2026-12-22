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

type TreeValueModel = readonly TreeItemValue[] | TreeItemValue | null;

/** Mutable, as the callback receives a copy. */
type ReportedModel<Model> = Model extends readonly (infer Value)[] ? Value[] : Model;

interface TreeControlledValueAdapter<Model extends TreeValueModel, Reason extends string> {
  key: 'selectedValue' | 'expandedValue';
  report: (model: ReportedModel<Model>, details: BaseUIChangeEventDetails<Reason>) => void;
  write: (model: Model, previous: Model) => void;
  /**
   * The values without an item that the tree reports, such as the ones the app filters out of
   * the items itself, or `null` for all of them.
   */
  getKeptMissingValues: (state: TreeState<any>) => ReadonlySet<TreeItemValue> | null;
}

export interface TreeValueProposal<Model, Payload> {
  model: Model;
  reason: string;
  /** What the change sets along with the value, such as the range anchor of a selection. */
  payload: Payload | undefined;
}

export interface TreeValueChange<Model, Payload> {
  /** The same as `previous` when the change left it as it was. */
  value: Model;
  previous: Model;
  /** The proposal the change takes, or `null` when a controlled parent passed another value. */
  proposal: TreeValueProposal<Model, Payload> | null;
}

const NOTHING_PRUNED = { updates: EMPTY_OBJECT, dispatch: NOOP };

/**
 * While controlled, a proposed change only takes effect once the parent passes it back, in any
 * order.
 */
export class TreeControlledValue<
  Model extends TreeValueModel,
  Payload = never,
  Reason extends string = string,
> {
  private pending: TreeValueProposal<Model, Payload> | null = null;

  /** Consecutive actions in one handler build on the last uncanceled proposal. */
  private actionDraft: Model | undefined;

  /** The values a removal dropped that the controlled prop still holds. */
  private pruned: ReadonlySet<TreeItemValue> | null = null;

  private queue: Array<() => void> | null = null;

  private listeners = new Set<(change: TreeValueChange<Model, Payload>) => void>();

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
   * An action called while a change is written, such as from its callback, waits for the write,
   * which would overwrite it.
   */
  public run(action: () => void): void {
    if (this.queue == null) {
      action();
    } else {
      this.queue.push(action);
    }
  }

  /**
   * `apply` writes what goes with the change, such as a filtered view's part of it, unless the
   * callback cancels it.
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
   * The prop can be the proposal passed back, a value the parent replaced it with, or a copy of the
   * current value, such as on a parent render, which changes nothing.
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
   * Returns the update to apply along with the removal, and a `dispatch` that reports the change
   * once it's applied. The removal already happened, so the change can't be canceled.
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

  /** Records the proposal before the callback, which can pass it back synchronously. */
  private report(
    proposal: TreeValueProposal<Model, Payload>,
    details: BaseUIChangeEventDetails<Reason>,
  ): void {
    if (this.getProp(this.store.state) !== undefined) {
      this.pending = proposal;
    }
    this.adapter.report(copyModel(proposal.model), details);
  }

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

  /** The parent can render again, and pass a copy of its value, before it applies the removal. */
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

function areModelsEqual(a: TreeValueModel, b: TreeValueModel): boolean {
  return a === b || (Array.isArray(a) && Array.isArray(b) && areArraysEqual(a, b));
}

function copyModel<Model extends TreeValueModel>(model: Model): ReportedModel<Model> {
  return (Array.isArray(model) ? [...model] : model) as ReportedModel<Model>;
}

/** Returns the same model when it keeps every value. */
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
