import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { describe, it, expect } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { INITIAL_LIVE_REGION_TEXT_MUTATION_RESET_DELAY } from '../../internals/useInitialLiveRegionTextMutation';
import { FILTER_ANNOUNCEMENT_DELAY } from '../plugins/TreeStatusPlugin';
import { Tree } from '..';

const { render, clock } = createRenderer();

/** The text of a live region without the invisible marker that makes it change. */
function getMessage(element: HTMLElement) {
  return element.textContent!.replaceAll('\u2060', '');
}

interface Item {
  value: string;
  label: string;
  children?: Item[];
}

const ITEMS: Item[] = [
  {
    value: 'documents',
    label: 'Documents',
    children: [
      { value: 'invoice-q1', label: 'Invoice Q1' },
      { value: 'invoice-q2', label: 'Invoice Q2' },
    ],
  },
  { value: 'notes', label: 'Notes' },
];

function renderRow(item: Item) {
  return (
    <Tree.Item value={item.value} data-testid={item.value}>
      {item.label}
    </Tree.Item>
  );
}

/** Names the item too, which the default message leaves to the screen reader. */
function NamedStatus() {
  return (
    <Tree.Status data-testid="status">
      {({ change, message }) => {
        if (change?.type !== 'selection' || change.item == null) {
          return message;
        }
        const { label, selected } = change.item;
        return `${label} ${selected ? 'selected' : 'not selected'}. ${message}`.trim();
      }}
    </Tree.Status>
  );
}

function FilterableTree(props: {
  value: string;
  filteredItems?: readonly Item[];
  multiple?: boolean;
  status?: React.ReactNode;
  showStatus?: boolean;
  empty?: boolean;
}) {
  const { showStatus = true } = props;
  return (
    <Tree.FilterProvider value={props.value} filteredItems={props.filteredItems}>
      <Tree.Root items={ITEMS} multiple={props.multiple}>
        <Tree.List>{renderRow}</Tree.List>
        {showStatus && (props.status ?? <Tree.Status data-testid="status" />)}
        {props.empty && <Tree.Empty data-testid="empty">No files</Tree.Empty>}
      </Tree.Root>
    </Tree.FilterProvider>
  );
}

describe('<Tree.Status />', () => {
  describe('filter', () => {
    clock.withFakeTimers();

    it('announces the number of matches once the query settles', async () => {
      const view = await render(<FilterableTree value="" />);
      const status = screen.getByTestId('status');
      expect(status).toHaveAttribute('role', 'status');
      expect(status).toBeEmptyDOMElement();

      await view.setProps({ value: 'n' });
      clock.tick(FILTER_ANNOUNCEMENT_DELAY - 1);
      await view.setProps({ value: 'no' });
      clock.tick(FILTER_ANNOUNCEMENT_DELAY - 1);
      expect(status).toBeEmptyDOMElement();

      clock.tick(1);
      expect(status.textContent).toBe('1 result.');

      await view.setProps({ value: 'invoice' });
      clock.tick(FILTER_ANNOUNCEMENT_DELAY);
      expect(status.textContent).toBe('2 results.');

      await view.setProps({ value: '' });
      expect(status).toBeEmptyDOMElement();
    });

    it('changes the text when the next query has as many matches, so that it is announced again', async () => {
      const view = await render(<FilterableTree value="" />);
      const status = screen.getByTestId('status');

      await view.setProps({ value: 'notes' });
      clock.tick(FILTER_ANNOUNCEMENT_DELAY);
      expect(status.textContent).toBe('1 result.');

      await view.setProps({ value: 'q1' });
      clock.tick(FILTER_ANNOUNCEMENT_DELAY);
      const second = status.textContent;
      expect(second).not.toBe('1 result.');
      expect(getMessage(status)).toBe('1 result.');

      await view.setProps({ value: 'q2' });
      clock.tick(FILTER_ANNOUNCEMENT_DELAY);
      expect(status.textContent).not.toBe(second);
      expect(getMessage(status)).toBe('1 result.');
    });

    it('does not announce the matches of the initial query', async () => {
      await render(<FilterableTree value="invoice" />);
      clock.tick(FILTER_ANNOUNCEMENT_DELAY);

      expect(screen.getByTestId('status')).toBeEmptyDOMElement();
    });

    it('announces that nothing matches without an Empty part', async () => {
      const view = await render(<FilterableTree value="" />);

      await view.setProps({ value: 'missing' });
      clock.tick(FILTER_ANNOUNCEMENT_DELAY);
      expect(screen.getByTestId('status').textContent).toBe('No results.');
    });

    it('leaves the announcement that nothing matches to an Empty part', async () => {
      const view = await render(<FilterableTree value="" empty />);

      await view.setProps({ value: 'missing' });
      clock.tick(FILTER_ANNOUNCEMENT_DELAY);
      expect(screen.getByTestId('empty')).toHaveTextContent('No files');
      expect(screen.getByTestId('status')).toBeEmptyDOMElement();
    });

    it('announces new external matches, not a query that has none yet', async () => {
      const view = await render(<FilterableTree value="" filteredItems={[ITEMS[1]]} />);
      const status = screen.getByTestId('status');

      await view.setProps({ value: 'invoice' });
      clock.tick(FILTER_ANNOUNCEMENT_DELAY);
      expect(status).toBeEmptyDOMElement();

      await view.setProps({ filteredItems: ITEMS[0].children });
      clock.tick(FILTER_ANNOUNCEMENT_DELAY);
      expect(status.textContent).toBe('2 results.');
    });

    it('does not announce the matches again when a parent re-renders with an equal filteredItems array', async () => {
      const view = await render(
        <FilterableTree value="" filteredItems={ITEMS[0].children!.slice()} multiple />,
      );
      const status = screen.getByTestId('status');
      fireEvent.click(screen.getByTestId('invoice-q1'));
      fireEvent.click(screen.getByTestId('invoice-q2'));
      expect(status.textContent).toBe('2 items selected.');

      await view.setProps({ filteredItems: ITEMS[0].children!.slice() });
      clock.tick(FILTER_ANNOUNCEMENT_DELAY);
      expect(status.textContent).toBe('2 items selected.');
    });

    it('lets a selection change replace the pending number of matches', async () => {
      const view = await render(<FilterableTree value="" multiple />);
      const status = screen.getByTestId('status');

      await view.setProps({ value: 'invoice' });
      fireEvent.click(screen.getByTestId('invoice-q1'));
      fireEvent.click(screen.getByTestId('invoice-q2'));
      clock.tick(FILTER_ANNOUNCEMENT_DELAY);
      expect(status.textContent).toBe('2 items selected.');
    });

    it('does not replay the last message when it mounts again', async () => {
      const view = await render(<FilterableTree value="" />);
      await view.setProps({ value: 'invoice' });
      clock.tick(FILTER_ANNOUNCEMENT_DELAY);
      expect(screen.getByTestId('status').textContent).toBe('2 results.');

      await view.setProps({ showStatus: false });
      await view.setProps({ value: '' });
      await view.setProps({ showStatus: true });
      expect(screen.getByTestId('status')).toBeEmptyDOMElement();
    });

    it('renders custom content instead of the message', async () => {
      const view = await render(
        <FilterableTree
          value=""
          status={
            <Tree.Status data-testid="status">
              {(state) =>
                state.change?.type === 'filter'
                  ? `${state.change.matchCount} files (${state.message})`
                  : null
              }
            </Tree.Status>
          }
        />,
      );

      await view.setProps({ value: 'invoice' });
      clock.tick(FILTER_ANNOUNCEMENT_DELAY);
      expect(screen.getByTestId('status')).toHaveTextContent('2 files (2 results.)');
    });
  });

  describe('selection', () => {
    function renderCheckboxItem(item: Item) {
      return (
        <Tree.Item value={item.value} data-testid={item.value}>
          <Tree.Checkbox />
          {item.label}
        </Tree.Item>
      );
    }

    function SelectionTree(props: Omit<Tree.Root.Props<Item, true | 'opt-in'>, 'children'>) {
      return (
        <Tree.Root defaultExpandedValue={['documents']} {...props}>
          <Tree.List>{renderCheckboxItem}</Tree.List>
          <NamedStatus />
        </Tree.Root>
      );
    }

    function press(itemValue: string, key: string, options: object = {}) {
      act(() => screen.getByTestId(itemValue).focus());
      fireEvent.keyDown(screen.getByTestId(itemValue), { key, ...options });
    }

    it('names the item a single selection selects or deselects', async () => {
      await render(
        <Tree.Root items={ITEMS} defaultExpandedValue={['documents']}>
          <Tree.List>{renderCheckboxItem}</Tree.List>
          <NamedStatus />
        </Tree.Root>,
      );
      const status = screen.getByTestId('status');

      fireEvent.click(screen.getByTestId('notes'));
      expect(status).toHaveTextContent('Notes selected.');

      fireEvent.click(screen.getByTestId('invoice-q1'));
      expect(status).toHaveTextContent('Invoice Q1 selected.');

      press('invoice-q1', ' ');
      expect(status).toHaveTextContent('Invoice Q1 not selected.');
    });

    it('leaves a single selection to the screen reader', async () => {
      await render(
        <Tree.Root items={ITEMS}>
          <Tree.List>{renderRow}</Tree.List>
          <Tree.Status data-testid="status" />
        </Tree.Root>,
      );

      fireEvent.click(screen.getByTestId('notes'));
      expect(screen.getByTestId('notes')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByTestId('status')).toBeEmptyDOMElement();
    });

    it('counts a multiple selection unless the state of the item is enough', async () => {
      await render(
        <SelectionTree
          items={ITEMS}
          multiple="opt-in"
          checkboxSelectionPropagation={{ parents: false, descendants: false }}
        />,
      );
      const status = screen.getByTestId('status');

      fireEvent.click(screen.getByTestId('notes'));
      expect(status.textContent).toBe('Notes selected.');

      fireEvent.click(screen.getByTestId('invoice-q1'));
      expect(status.textContent).toBe('Invoice Q1 selected. 2 items selected.');

      fireEvent.click(screen.getByTestId('notes'));
      expect(status.textContent).toBe('Notes not selected. 1 item selected.');

      fireEvent.click(screen.getByTestId('invoice-q2'));
      expect(status.textContent).toBe('Invoice Q2 selected. 2 items selected.');

      press('invoice-q2', 'a', { ctrlKey: true });
      expect(status.textContent).toBe('4 items selected.');
    });

    it('changes the text when the next change selects as many items, so that it is announced again', async () => {
      await render(
        <Tree.Root items={ITEMS} multiple="opt-in" defaultExpandedValue={['documents']}>
          <Tree.List>{renderRow}</Tree.List>
          <Tree.Status data-testid="status" />
        </Tree.Root>,
      );
      const status = screen.getByTestId('status');

      fireEvent.click(screen.getByTestId('invoice-q1'));
      fireEvent.click(screen.getByTestId('invoice-q2'), { shiftKey: true });
      expect(status.textContent).toBe('2 items selected.');

      // The range from Invoice Q1 now goes up to Documents instead of down to Invoice Q2.
      fireEvent.click(screen.getByTestId('documents'), { shiftKey: true });
      expect(screen.getByTestId('documents')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByTestId('invoice-q2')).toHaveAttribute('aria-selected', 'false');
      expect(status.textContent).not.toBe('2 items selected.');
      expect(getMessage(status)).toBe('2 items selected.');
    });

    it('names no item when a deselection removes several items', async () => {
      await render(<SelectionTree items={ITEMS} multiple />);
      const status = screen.getByTestId('status');
      fireEvent.click(screen.getByTestId('invoice-q1'));
      fireEvent.click(screen.getByTestId('invoice-q2'));
      expect(screen.getByTestId('documents')).toHaveAttribute('aria-selected', 'true');

      // Deselects its parent too.
      fireEvent.click(screen.getByTestId('invoice-q2'));

      expect(status.textContent).toBe('1 item selected.');
    });

    it('counts the selected items left out of the items', async () => {
      const view = await render(
        <Tree.Root items={ITEMS} multiple defaultSelectedValue={['invoice-q1', 'invoice-q2']}>
          <Tree.List>{renderRow}</Tree.List>
          <NamedStatus />
        </Tree.Root>,
      );
      // The app filters the items itself.
      await view.setProps({ items: [ITEMS[1]] });

      fireEvent.click(screen.getByTestId('notes'));

      expect(screen.getByTestId('status').textContent).toBe('Notes selected. 3 items selected.');
    });

    it('announces the changes the user makes once a controlled parent applies them', async () => {
      const actionsRef = React.createRef<Tree.Root.Actions<Item>>();
      let applySelection!: () => void;
      function ControlledTree() {
        const [selectedValue, setSelectedItems] = React.useState<readonly Tree.ItemValue[]>([]);
        return (
          <SelectionTree
            items={ITEMS}
            multiple="opt-in"
            checkboxSelectionPropagation={{ parents: false, descendants: false }}
            actionsRef={actionsRef}
            selectedValue={selectedValue}
            onSelectedValueChange={(value) => {
              applySelection = () => setSelectedItems(value as readonly Tree.ItemValue[]);
            }}
          />
        );
      }
      await render(<ControlledTree />);
      const status = screen.getByTestId('status');

      fireEvent.click(screen.getByTestId('notes'));
      expect(status).toBeEmptyDOMElement();
      await act(async () => applySelection());
      expect(status).toHaveTextContent('Notes selected.');

      // A change made through `actionsRef` has its own feedback.
      await act(async () => actionsRef.current!.setItemSelection('invoice-q1', true));
      await act(async () => applySelection());
      expect(status).toHaveTextContent('Notes selected.');

      fireEvent.click(screen.getByTestId('invoice-q2'));
      await act(async () => applySelection());
      expect(status).toHaveTextContent('Invoice Q2 selected. 3 items selected.');
    });

    it('announces a change a controlled parent applies from its callback', async () => {
      function ControlledTree() {
        const [selectedValue, setSelectedItems] = React.useState<Tree.ItemValue | null>(null);
        return (
          <Tree.Root
            items={ITEMS}
            selectedValue={selectedValue}
            onSelectedValueChange={(value) => ReactDOM.flushSync(() => setSelectedItems(value))}
          >
            <Tree.List>{renderRow}</Tree.List>
            <NamedStatus />
          </Tree.Root>
        );
      }
      await render(<ControlledTree />);

      fireEvent.click(screen.getByTestId('notes'));
      expect(screen.getByTestId('notes')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByTestId('status')).toHaveTextContent('Notes selected.');
    });

    it('does not announce a change made through `actionsRef` that replaces the one the user proposed', async () => {
      const actionsRef = React.createRef<Tree.Root.Actions<Item>>();
      let applySelection!: () => void;
      function ControlledTree() {
        const [selectedValue, setSelectedItems] = React.useState<Tree.ItemValue | null>(null);
        return (
          <Tree.Root
            items={ITEMS}
            defaultExpandedValue={['documents']}
            actionsRef={actionsRef}
            selectedValue={selectedValue}
            onSelectedValueChange={(value) => {
              applySelection = () => setSelectedItems(value);
            }}
          >
            <Tree.List>{renderRow}</Tree.List>
            <NamedStatus />
          </Tree.Root>
        );
      }
      await render(<ControlledTree />);

      // The parent never applies the proposal of the click, but applies the same
      // selection once it comes from `actionsRef`.
      fireEvent.click(screen.getByTestId('notes'));
      await act(async () => actionsRef.current!.setItemSelection('notes', true));
      await act(async () => applySelection());

      expect(screen.getByTestId('notes')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByTestId('status')).toBeEmptyDOMElement();
    });
  });

  describe('with fake timers', () => {
    clock.withFakeTimers();

    it('marks the content it mounts with so that Safari announces it', async () => {
      await render(
        <Tree.Root items={ITEMS}>
          <Tree.List>{renderRow}</Tree.List>
          <Tree.Status data-testid="status">Ready</Tree.Status>
        </Tree.Root>,
      );
      expect(screen.getByTestId('status').textContent).toBe('Ready⁠');

      clock.tick(INITIAL_LIVE_REGION_TEXT_MUTATION_RESET_DELAY);
      expect(screen.getByTestId('status').textContent).toBe('Ready');
    });
  });
});
