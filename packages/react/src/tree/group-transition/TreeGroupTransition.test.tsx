import * as React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { screen, fireEvent, waitFor, act } from '@mui/internal-test-utils';
import { createRenderer, isJSDOM, waitSingleFrame } from '#test-utils';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import { Tree } from '..';

const { render } = createRenderer();

interface Item {
  value: string;
  label: string;
  children?: Item[];
}

const ITEMS: Item[] = [
  {
    value: 'parent',
    label: 'Parent',
    children: Array.from({ length: 5 }, (_, i) => ({
      value: `child-${i + 1}`,
      label: `Child ${i + 1}`,
    })),
  },
  { value: 'sibling', label: 'Sibling' },
];

function AnimatedTree(props: {
  actionsRef: React.RefObject<Tree.Root.Actions | null>;
  defaultExpandedValue?: string[];
  groupRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <Tree.Root
      items={ITEMS}
      actionsRef={props.actionsRef}
      defaultExpandedValue={props.defaultExpandedValue}
    >
      <Tree.List aria-label="Files">
        {(item: Item) => (
          <React.Fragment>
            <Tree.Item value={item.value} data-testid={`item-${item.value}`}>
              <Tree.ItemExpansionTrigger data-testid={`trigger-${item.value}`} />
              {item.label}
              <button type="button" data-testid={`action-${item.value}`}>
                Action
              </button>
            </Tree.Item>
            <Tree.GroupTransition
              ref={props.groupRef}
              className="TestGroupTransition"
              data-testid={`gt-${item.value}`}
            />
          </React.Fragment>
        )}
      </Tree.List>
    </Tree.Root>
  );
}

const SHADOW_INPUT_TAG = 'tree-test-shadow-input';

// An input in the open shadow root of its host, set up as the host is created so the
// input exists as soon as React mounts it.
if (typeof customElements !== 'undefined' && !customElements.get(SHADOW_INPUT_TAG)) {
  customElements.define(
    SHADOW_INPUT_TAG,
    class extends HTMLElement {
      constructor() {
        super();
        const input = document.createElement('input');
        input.setAttribute('aria-label', 'Rename');
        input.value = 'Child';
        this.attachShadow({ mode: 'open' }).append(input);
      }
    },
  );
}

function RowInput(props: { item: Item; shadow?: boolean }) {
  if (props.shadow) {
    return React.createElement(SHADOW_INPUT_TAG, { 'data-testid': `host-${props.item.value}` });
  }
  return (
    <input
      aria-label={`Rename ${props.item.label}`}
      defaultValue={props.item.label}
      data-testid={`input-${props.item.value}`}
    />
  );
}

function getRowInput(shadow: boolean | undefined) {
  if (shadow) {
    return screen.getByTestId('host-child').shadowRoot!.querySelector('input')!;
  }
  return screen.getByTestId<HTMLInputElement>('input-child');
}

function ControlTree(props: { shadow?: boolean }) {
  return (
    <Tree.ActionProvider>
      <Tree.Root
        items={[
          { value: 'parent', label: 'Parent', children: [{ value: 'child', label: 'Child' }] },
        ]}
      >
        <Tree.List aria-label="Files">
          {(item: Item) => (
            <React.Fragment>
              <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
                <Tree.Summary>{item.label}</Tree.Summary>
                <Tree.Action>
                  <RowInput item={item} shadow={props.shadow} />
                  {/* One of the other elements of the cell, out of the tab order as in a combobox. */}
                  <button type="button" tabIndex={-1} data-testid={`clear-${item.value}`}>
                    Clear
                  </button>
                </Tree.Action>
              </Tree.Item>
              <Tree.GroupTransition
                className="TestGroupTransition"
                data-testid={`gt-${item.value}`}
              />
            </React.Fragment>
          )}
        </Tree.List>
      </Tree.Root>
    </Tree.ActionProvider>
  );
}

function PlainControlTree(props: { shadow?: boolean; onEdit?: (value: string) => void }) {
  return (
    <Tree.Root
      items={[{ value: 'parent', label: 'Parent', children: [{ value: 'child', label: 'Child' }] }]}
    >
      <Tree.List aria-label="Files">
        {(item: Item) => (
          <React.Fragment>
            <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
              {item.label}
              <span>
                <button
                  type="button"
                  data-testid={`edit-${item.value}`}
                  onClick={() => props.onEdit?.(item.value)}
                >
                  Edit
                </button>
                <RowInput item={item} shadow={props.shadow} />
              </span>
            </Tree.Item>
            <Tree.GroupTransition
              className="TestGroupTransition"
              data-testid={`gt-${item.value}`}
            />
          </React.Fragment>
        )}
      </Tree.List>
    </Tree.Root>
  );
}

// The focus loss happens as the group-transition wrapper mounts/unmounts and
// the focused row is re-parented between the list and the wrapper — a real CSS
// transition and real focus tracking are only faithful in Chromium.
describe.skipIf(isJSDOM)('<Tree.GroupTransition /> focus preservation', () => {
  let style: HTMLStyleElement;

  beforeEach(() => {
    // The test setup disables animations globally; these tests need the real
    // 500ms transition to observe the group mid-flight.
    globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
    style = document.createElement('style');
    style.textContent = `
      .TestGroupTransition {
        overflow: hidden;
        height: var(--tree-group-transition-height);
        transition: height 500ms linear;
      }
      .TestGroupTransition[data-starting-style],
      .TestGroupTransition[data-ending-style] {
        height: 0;
      }
    `;
    document.head.appendChild(style);
  });

  afterEach(() => {
    style.remove();
  });

  it('forwards its ref to the animated group element', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions>();
    const groupRef = React.createRef<HTMLDivElement>();
    await render(<AnimatedTree actionsRef={actionsRef} groupRef={groupRef} />);

    act(() => actionsRef.current!.setItemExpansion('parent', true));

    expect(groupRef.current).toBe(screen.getByTestId('gt-parent'));
    await act(async () => {
      await waitSingleFrame();
      await waitSingleFrame();
    });
    // Still mid-transition: the wrapper waits for the real animation to finish.
    expect(screen.getByTestId('gt-parent')).toBe(groupRef.current);
    await waitFor(() => expect(screen.queryByTestId('gt-parent')).toBeNull());
    expect(groupRef.current).toBe(null);
  });

  it('moves focus to the collapsing ancestor when a collapse hides the focused row', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions>();
    await render(<AnimatedTree actionsRef={actionsRef} defaultExpandedValue={['parent']} />);

    // Focus a child that is currently a top-level row of the list.
    const child = screen.getByTestId('item-child-2') as HTMLElement;
    await act(async () => {
      child.focus();
    });
    expect(document.activeElement).toBe(child);

    // Collapse the parent programmatically (as e.g. a "collapse all" control
    // would). The child is hidden and its row unmounts as the group animates
    // out; before the fix this dropped focus to <body> and left `focusedItemValue`
    // pointing at the now-hidden child, killing keyboard navigation.
    act(() => {
      actionsRef.current!.setItemExpansion('parent', false);
    });
    // The collapse animates out. React 18 defers the work scheduled inside an
    // async `act` until it resolves, so wait on the DOM rather than on frames.
    await waitFor(() =>
      expect(screen.getByTestId('gt-parent')).toHaveAttribute('data-ending-style'),
    );

    await waitFor(() => expect(screen.queryByTestId('gt-parent')).toBeNull());
    expect(document.activeElement).toBe(screen.getByTestId('item-parent'));
    expect(actionsRef.current!.getFocusedValue()).toBe('parent');
  });

  it('immediately removes collapsing descendants from focus and the accessibility tree', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions>();
    await render(<AnimatedTree actionsRef={actionsRef} defaultExpandedValue={['parent']} />);

    const parent = screen.getByTestId('item-parent');
    act(() => {
      parent.focus();
      actionsRef.current!.setItemExpansion('parent', false);
    });

    const transition = screen.getByTestId('gt-parent');
    expect(transition).toHaveAttribute('aria-hidden', 'true');
    expect(transition).toHaveAttribute('inert');

    // The collapse moved the rows into the transition, so query the action again.
    const childAction = screen.getByTestId('action-child-1');
    expect(transition).toContainElement(childAction);
    childAction.focus();
    expect(document.activeElement).toBe(parent);
  });

  it('keeps focus on a child navigated to while the expand animation is running', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions>();
    await render(<AnimatedTree actionsRef={actionsRef} />);

    // Focus the collapsed parent, then expand it with the keyboard.
    const parent = screen.getByTestId('item-parent') as HTMLElement;
    await act(async () => {
      parent.focus();
    });
    fireEvent.keyDown(parent, { key: 'ArrowRight' });

    // The children render inside the transition wrapper while the group animates
    // in (500ms). Move focus into the first child while it still lives in the
    // wrapper, then verify the store registered the focus.
    const gt = await screen.findByTestId('gt-parent');
    const child = screen.getByTestId('item-child-1') as HTMLElement;
    expect(gt.contains(child)).toBe(true);
    await act(async () => {
      child.focus();
    });
    expect(actionsRef.current!.getFocusedValue()).toBe('child-1');

    // When the animation completes the wrapper unmounts and the child remounts
    // as a top-level row; before the fix its DOM node was destroyed and focus
    // fell to <body>.
    await waitFor(() => expect(screen.queryByTestId('gt-parent')).toBeNull());
    expect(document.activeElement).toBe(screen.getByTestId('item-child-1'));
    expect(actionsRef.current!.getFocusedValue()).toBe('child-1');
  });
  it('puts a child reached with the keyboard during the expand animation in its final place before focusing it', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions>();
    await render(<AnimatedTree actionsRef={actionsRef} />);
    const parent = screen.getByTestId('item-parent');
    act(() => parent.focus());
    fireEvent.keyDown(parent, { key: 'ArrowRight' });
    expect(screen.getByTestId('gt-parent')).toContainElement(screen.getByTestId('item-child-1'));

    fireEvent.keyDown(parent, { key: 'ArrowDown' });

    const child = screen.getByTestId('item-child-1');
    expect(child).toHaveFocus();
    expect(screen.queryByTestId('gt-parent')).toBe(null);
    let blurred = false;
    child.addEventListener('focusout', () => {
      blurred = true;
    });
    // Longer than the 500ms transition the group would have run.
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 600);
      });
    });
    expect(child).toHaveFocus();
    expect(blurred).toBe(false);
  });

  it('keeps an input of a row reached with the keyboard during the expand animation', async () => {
    await render(<ControlTree />);
    const parent = screen.getByTestId('row-parent');
    act(() => parent.focus());
    fireEvent.keyDown(parent, { key: 'ArrowRight' });
    expect(screen.getByTestId('gt-parent')).toContainElement(screen.getByTestId('row-child'));

    fireEvent.keyDown(parent, { key: 'ArrowDown' });
    const child = screen.getByTestId('row-child');
    fireEvent.keyDown(child, { key: 'ArrowRight' });
    // The summary of the row, then its input.
    const summary = screen.getByRole('rowheader', { name: 'Child' });
    expect(summary).toHaveFocus();
    fireEvent.keyDown(summary, { key: 'ArrowRight' });
    const input = screen.getByTestId<HTMLInputElement>('input-child');
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: 'Child X' } });
    await waitFor(() => {
      expect(screen.queryByTestId('gt-parent')).toBe(null);
    });

    expect(screen.getByTestId('input-child')).toBe(input);
    expect(input).toHaveFocus();
    expect(input.value).toBe('Child X');
  });

  it.each([
    { name: 'a data grid', TestTree: ControlTree },
    { name: 'a plain tree', TestTree: PlainControlTree },
    { name: 'a data grid, inside a shadow root', TestTree: ControlTree, shadow: true },
    { name: 'a plain tree, inside a shadow root', TestTree: PlainControlTree, shadow: true },
  ])(
    'keeps an input of a row pressed during the expand animation in $name',
    async ({ TestTree, shadow }) => {
      const { userEvent: browserUser } = await import('vitest/browser');
      // Longer than any browser latency, so the press lands while the group animates,
      // and at its full height from the start, so the input shows right away. The test
      // then finishes the animation itself.
      style.textContent += '.TestGroupTransition { transition: height 60s steps(1, jump-start); }';
      await render(<TestTree shadow={shadow} />);
      const parent = screen.getByTestId('row-parent');
      act(() => parent.focus());
      fireEvent.keyDown(parent, { key: 'ArrowRight' });
      const group = screen.getByTestId('gt-parent');
      // The press waits until the input shows in the growing group.
      await waitFor(() => {
        expect(group).not.toHaveAttribute('data-starting-style');
      });
      expect(contains(group, getRowInput(shadow))).toBe(true);

      await act(async () => {
        await browserUser.click(getRowInput(shadow));
      });
      await act(async () => {
        await browserUser.keyboard('X');
      });
      act(() => {
        screen
          .queryByTestId('gt-parent')
          ?.getAnimations()
          .forEach((animation) => animation.finish());
      });
      await waitFor(() => {
        expect(screen.queryByTestId('gt-parent')).toBe(null);
      });

      const input = getRowInput(shadow);
      // `toHaveFocus` doesn't look into shadow roots.
      expect(activeElement(document)).toBe(input);
      expect(input.value).toContain('X');
    },
  );

  it.each([{ name: 'a plain tree' }, { name: 'a plain tree, inside a shadow root', shadow: true }])(
    'keeps an input of a row reached with Tab during the expand animation in $name',
    async ({ shadow }) => {
      const { userEvent: browserUser } = await import('vitest/browser');
      // As above: the group animates at its full height until the test finishes it.
      style.textContent += '.TestGroupTransition { transition: height 60s steps(1, jump-start); }';
      await render(<PlainControlTree shadow={shadow} />);
      const parent = screen.getByTestId('row-parent');
      act(() => parent.focus());
      fireEvent.keyDown(parent, { key: 'ArrowRight' });
      const group = screen.getByTestId('gt-parent');
      await waitFor(() => {
        expect(group).not.toHaveAttribute('data-starting-style');
      });
      expect(contains(group, getRowInput(shadow))).toBe(true);

      // Past the Edit button and the input of the parent's row, then the Edit button and the
      // input of the child's row.
      await act(async () => {
        await browserUser.keyboard('{Tab}{Tab}{Tab}{Tab}X');
      });
      act(() => {
        screen
          .queryByTestId('gt-parent')
          ?.getAnimations()
          .forEach((animation) => animation.finish());
      });
      await waitFor(() => {
        expect(screen.queryByTestId('gt-parent')).toBe(null);
      });

      const input = getRowInput(shadow);
      // `toHaveFocus` doesn't look into shadow roots.
      expect(activeElement(document)).toBe(input);
      expect(input.value).toContain('X');
    },
  );

  it('clicks a button of a row pressed during the expand animation', async () => {
    const { userEvent: browserUser } = await import('vitest/browser');
    // As above: the press lands while the group animates, at its full height.
    style.textContent += '.TestGroupTransition { transition: height 60s steps(1, jump-start); }';
    const onEdit = vi.fn();
    await render(<PlainControlTree onEdit={onEdit} />);
    const parent = screen.getByTestId('row-parent');
    act(() => parent.focus());
    fireEvent.keyDown(parent, { key: 'ArrowRight' });
    const group = screen.getByTestId('gt-parent');
    await waitFor(() => {
      expect(group).not.toHaveAttribute('data-starting-style');
    });
    expect(group).toContainElement(screen.getByTestId('edit-child'));

    await act(async () => {
      await browserUser.click(screen.getByTestId('edit-child'));
    });

    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledWith('child');
    expect(screen.queryByTestId('gt-parent')).toBe(null);
    expect(screen.getByTestId('edit-child')).toHaveFocus();
  });

  it('keeps focus on an element of a cell that is not its control, pressed during the expand animation', async () => {
    const { userEvent: browserUser } = await import('vitest/browser');
    // As above: the press lands while the group animates, at its full height.
    style.textContent += '.TestGroupTransition { transition: height 60s steps(1, jump-start); }';
    await render(<ControlTree />);
    const parent = screen.getByTestId('row-parent');
    act(() => parent.focus());
    fireEvent.keyDown(parent, { key: 'ArrowRight' });
    const group = screen.getByTestId('gt-parent');
    await waitFor(() => {
      expect(group).not.toHaveAttribute('data-starting-style');
    });
    expect(group).toContainElement(screen.getByTestId('clear-child'));

    await act(async () => {
      await browserUser.click(screen.getByTestId('clear-child'));
    });
    act(() => {
      screen
        .queryByTestId('gt-parent')
        ?.getAnimations()
        .forEach((animation) => animation.finish());
    });
    await waitFor(() => {
      expect(screen.queryByTestId('gt-parent')).toBe(null);
    });

    expect(screen.getByTestId('clear-child')).toHaveFocus();
  });
});
