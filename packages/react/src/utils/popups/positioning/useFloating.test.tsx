import { expect, test, vi } from 'vitest';
import * as React from 'react';
import { flushMicrotasks, render } from '@mui/internal-test-utils';
import type { VirtualElement } from '@floating-ui/react-dom';
import { createRenderer } from '#test-utils';
import { PopupTreeRegistry } from '../tree/PopupTreeRegistry';
import { PopupTriggerMap } from '../popupTriggerMap';
import { FloatingRootStore } from '../floating-root/FloatingRootStore';
import type { UseFloatingReturn } from '../types';
import { useBaseUIFloating } from './useFloating';

const { render: renderPositioner } = createRenderer();

function Test({
  rootStore,
  onRender,
}: {
  rootStore: FloatingRootStore;
  onRender(value: UseFloatingReturn): void;
}) {
  onRender(useBaseUIFloating({ rootStore }));
  return null;
}

test('uses the supplied root store while preserving DOM and position references', async () => {
  const referenceElement = document.createElement('button');
  const positionerElement = document.createElement('div');
  document.body.append(referenceElement, positionerElement);

  try {
    const store = new FloatingRootStore({
      open: true,
      anchorElement: referenceElement,
      positionerElement,
      triggerElements: new PopupTriggerMap(),
      defaultPopupId: undefined,
      onOpenChange: vi.fn(),
    });
    let floating: UseFloatingReturn | undefined;

    render(
      <Test
        rootStore={store}
        onRender={(value) => {
          floating = value;
        }}
      />,
    );
    await flushMicrotasks();

    expect(floating?.context.rootStore).toBe(store);
    expect(store.context.positioning).toBe(floating?.context);
    expect(floating?.refs.floating.current).toBe(positionerElement);
    expect(floating?.elements.domReference).toBe(referenceElement);

    const anchorOverride: VirtualElement = {
      getBoundingClientRect: () => new DOMRect(1, 2, 3, 4),
    };

    await React.act(async () => {
      floating?.refs.setPositionReference(anchorOverride);
    });

    expect(floating?.refs.reference.current).toBe(anchorOverride);
    expect(floating?.elements.reference).toBe(anchorOverride);
    expect(store.state.anchorElement).toBe(referenceElement);
    expect(floating?.elements.domReference).toBe(referenceElement);
  } finally {
    referenceElement.remove();
    positionerElement.remove();
  }
});

test('releases the positioning context from the store and tree on unmount', async () => {
  const tree = new PopupTreeRegistry();
  const node = { id: 'popup', parentId: null };
  tree.addNode(node);
  const store = new FloatingRootStore({
    open: true,
    anchorElement: null,
    positionerElement: document.createElement('div'),
    popupTree: tree,
    popupNodeId: node.id,
    triggerElements: new PopupTriggerMap(),
    defaultPopupId: undefined,
    onOpenChange: vi.fn(),
  });
  const { unmount } = await renderPositioner(<Test rootStore={store} onRender={vi.fn()} />);

  const positioned = store.context.positioning;
  expect(positioned?.elements.floating).toBe(store.state.positionerElement);
  expect(tree.getNode(node.id)?.context).toBe(positioned);

  await unmount();

  expect(store.context.positioning).toBeUndefined();
  expect(tree.getNode(node.id)?.context).toBeUndefined();
});
