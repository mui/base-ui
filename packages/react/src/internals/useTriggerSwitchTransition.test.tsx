import { beforeEach, describe, expect, it } from 'vitest';
import * as React from 'react';
import { act, flushMicrotasks, waitFor } from '@mui/internal-test-utils';
import { ReactStore } from '@base-ui/utils/store';
import { createRenderer } from '#test-utils';
import { useTriggerSwitchTransition } from './useTriggerSwitchTransition';

interface State {
  open: boolean;
  instantType: 'trigger-change' | undefined;
}

function createStore() {
  return new ReactStore<State, {}, { open: (state: State) => boolean }>(
    { open: true, instantType: undefined },
    {},
    { open: (state) => state.open },
  );
}

function Test(props: {
  store: ReturnType<typeof createStore>;
  trigger: Element;
  positioner: HTMLElement | null;
}) {
  useTriggerSwitchTransition({
    store: props.store,
    domReference: props.trigger,
    positionerElement: props.positioner,
    open: true,
  });
  return null;
}

describe('useTriggerSwitchTransition', () => {
  const { render } = createRenderer();

  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
  });

  it('restores the instant state when the positioner element is replaced during the move', async () => {
    const store = createStore();
    const [firstTrigger, secondTrigger] = [0, 1].map(() => document.createElement('button'));
    let finish!: () => void;
    let lookups = 0;
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const positioner = document.createElement('div');
    positioner.getAnimations = () => {
      lookups += 1;
      return [{ finished, effect: null } as unknown as Animation];
    };
    const replacement = document.createElement('div');
    replacement.getAnimations = () => [];

    const { setProps } = await render(
      <Test store={store} trigger={firstTrigger} positioner={positioner} />,
    );
    await setProps({ store, trigger: secondTrigger, positioner });
    await waitFor(() => expect(lookups).toBe(1));
    expect(store.state.instantType).toBe(undefined);

    await setProps({ store, trigger: secondTrigger, positioner: replacement });
    await act(async () => {
      finish();
      await flushMicrotasks();
    });
    expect(store.state.instantType).toBe('trigger-change');
  });
});
