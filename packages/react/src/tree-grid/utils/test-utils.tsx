import * as React from 'react';
import { DirectionProvider } from '../../direction-provider';
import { TreeGrid } from '..';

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
 * Renders `ITEMS` with an expansion trigger, a row checkbox, a hidden button and a
 * visible button in each row.
 * @internal
 */
export function TestTree(props: {
  defaultExpandedItems?: string[] | undefined;
  direction?: 'ltr' | 'rtl' | undefined;
  onItemHighlighted?: TreeGrid.Root.Props['onItemHighlighted'] | undefined;
}) {
  const grid = (
    <TreeGrid.Root
      items={ITEMS}
      multiple="opt-in"
      defaultExpandedItems={props.defaultExpandedItems}
      onItemHighlighted={props.onItemHighlighted}
    >
      <TreeGrid.Table aria-label="Files">
        {(item: Item) => (
          <TreeGrid.Row itemId={item.id} data-testid={`row-${item.id}`}>
            <TreeGrid.Cell>
              <TreeGrid.RowExpansionTrigger />
              <TreeGrid.RowCheckbox data-testid={`checkbox-${item.id}`}>
                <TreeGrid.RowCheckboxIndicator />
              </TreeGrid.RowCheckbox>
              {item.label}
              <TreeGrid.CellButton style={{ display: 'none' }}>Hidden action</TreeGrid.CellButton>
              <TreeGrid.CellButton data-testid={`action-${item.id}`}>Info</TreeGrid.CellButton>
            </TreeGrid.Cell>
          </TreeGrid.Row>
        )}
      </TreeGrid.Table>
    </TreeGrid.Root>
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
      <TreeGrid.Root items={FLAT_ITEMS}>
        <TreeGrid.Table aria-label="Files">
          {(item: Item) => (
            <TreeGrid.Row itemId={item.id} data-testid={`row-${item.id}`}>
              <TreeGrid.Cell>
                {item.label}
                {item.id === 'documents' ? props.children : null}
              </TreeGrid.Cell>
            </TreeGrid.Row>
          )}
        </TreeGrid.Table>
      </TreeGrid.Root>
    </DirectionProvider>
  );
}
