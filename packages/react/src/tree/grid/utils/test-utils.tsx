import * as React from 'react';
import { DirectionProvider } from '../../../direction-provider';
import { Tree } from '../..';

/**
 * @internal
 */
export interface Item {
  id: string;
  label: string;
  children?: Item[] | undefined;
}

/**
 * @internal
 */
export const ITEMS: Item[] = [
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

/**
 * @internal
 */
export const FLAT_ITEMS: Item[] = [
  { id: 'documents', label: 'Documents' },
  { id: 'music', label: 'Music' },
];

/**
 * Renders `ITEMS` with an expansion trigger, a checkbox, a hidden button and two
 * visible buttons in each row.
 * @internal
 */
export function TestTree(props: {
  defaultExpandedItems?: string[] | undefined;
  direction?: 'ltr' | 'rtl' | undefined;
  onItemHighlighted?: Tree.Root.Props['onItemHighlighted'] | undefined;
}) {
  const grid = (
    <Tree.ControlProvider>
      <Tree.Root
        items={ITEMS}
        multiple="opt-in"
        defaultExpandedItems={props.defaultExpandedItems}
        onItemHighlighted={props.onItemHighlighted}
      >
        <Tree.List aria-label="Files">
          {(item: Item) => (
            <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
              <Tree.Cell>
                <Tree.ItemExpansionTrigger />
                <Tree.Checkbox data-testid={`checkbox-${item.id}`}>
                  <Tree.CheckboxIndicator />
                </Tree.Checkbox>
                {item.label}
                <Tree.CellButton style={{ display: 'none' }}>Hidden action</Tree.CellButton>
                <Tree.CellButton data-testid={`edit-${item.id}`}>Edit</Tree.CellButton>
                <Tree.CellButton data-testid={`action-${item.id}`}>Info</Tree.CellButton>
              </Tree.Cell>
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>
    </Tree.ControlProvider>
  );

  return props.direction ? (
    <DirectionProvider direction={props.direction}>{grid}</DirectionProvider>
  ) : (
    grid
  );
}

/**
 * Renders `children` as the controls of the first of two leaf rows.
 * @internal
 */
export function SingleRowTree(props: {
  children: React.ReactNode;
  direction?: 'ltr' | 'rtl' | undefined;
}) {
  return (
    <DirectionProvider direction={props.direction ?? 'ltr'}>
      <Tree.ControlProvider>
        <Tree.Root items={FLAT_ITEMS}>
          <Tree.List aria-label="Files">
            {(item: Item) => (
              <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
                <Tree.Cell>
                  {item.label}
                  {item.id === 'documents' ? props.children : null}
                </Tree.Cell>
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ControlProvider>
    </DirectionProvider>
  );
}
