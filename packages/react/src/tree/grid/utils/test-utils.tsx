import type * as React from 'react';
import { DirectionProvider } from '../../../direction-provider';
import { Tree } from '../..';

/**
 * @internal
 */
export interface Item {
  id: string;
  label: string;
  disabled?: boolean | undefined;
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
 * Renders `ITEMS` with a checkbox, a summary holding an expansion trigger, and two
 * controls in each row: Edit and Info.
 * @internal
 */
export function TestTree(props: {
  defaultExpandedItems?: string[] | undefined;
  direction?: 'ltr' | 'rtl' | undefined;
  onItemHighlighted?: Tree.Root.Props['onItemHighlighted'] | undefined;
}) {
  const grid = (
    <Tree.ActionProvider>
      <Tree.Root
        items={ITEMS}
        multiple="opt-in"
        defaultExpandedItems={props.defaultExpandedItems}
        onItemHighlighted={props.onItemHighlighted}
      >
        <Tree.List aria-label="Files">
          {(item: Item) => (
            <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
              <Tree.Checkbox data-testid={`checkbox-${item.id}`}>
                <Tree.CheckboxIndicator />
              </Tree.Checkbox>
              <Tree.Summary data-testid={`summary-${item.id}`}>
                <Tree.ItemExpansionTrigger />
                {item.label}
              </Tree.Summary>
              <Tree.Action>
                <button type="button" data-testid={`edit-${item.id}`}>
                  Edit
                </button>
              </Tree.Action>
              <Tree.Action>
                <button type="button" data-testid={`action-${item.id}`}>
                  Info
                </button>
              </Tree.Action>
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>
    </Tree.ActionProvider>
  );

  return props.direction ? (
    <DirectionProvider direction={props.direction}>{grid}</DirectionProvider>
  ) : (
    grid
  );
}

/**
 * Renders `children`, such as `Tree.Action` parts, after the summary of the first of
 * two leaf rows.
 * @internal
 */
export function SingleRowTree(props: {
  children: React.ReactNode;
  /** Renders in the summary of the first row, after its label. */
  summary?: React.ReactNode;
  direction?: 'ltr' | 'rtl' | undefined;
  /** Disables the first row. */
  itemDisabled?: boolean | undefined;
  root?: Pick<Tree.Root.Props, 'disabled' | 'itemFocusableWhenDisabled'> | undefined;
}) {
  return (
    <DirectionProvider direction={props.direction ?? 'ltr'}>
      <Tree.ActionProvider>
        <Tree.Root
          items={
            props.itemDisabled ? [{ ...FLAT_ITEMS[0], disabled: true }, FLAT_ITEMS[1]] : FLAT_ITEMS
          }
          {...props.root}
        >
          <Tree.List aria-label="Files">
            {(item: Item) => (
              <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
                <Tree.Summary data-testid={`summary-${item.id}`}>
                  {item.label}
                  {item.id === 'documents' ? props.summary : null}
                </Tree.Summary>
                {item.id === 'documents' ? props.children : null}
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ActionProvider>
    </DirectionProvider>
  );
}
