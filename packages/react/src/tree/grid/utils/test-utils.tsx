import type * as React from 'react';
import { DirectionProvider } from '../../../direction-provider';
import { Tree } from '../..';

/**
 * @internal
 */
export interface Item {
  value: string;
  label: string;
  disabled?: boolean | undefined;
  children?: Item[] | undefined;
}

/**
 * @internal
 */
export const ITEMS: Item[] = [
  {
    value: 'documents',
    label: 'Documents',
    children: [
      { value: 'resume', label: 'Resume' },
      { value: 'cover-letter', label: 'Cover Letter' },
    ],
  },
  { value: 'music', label: 'Music' },
];

/**
 * @internal
 */
export const FLAT_ITEMS: Item[] = [
  { value: 'documents', label: 'Documents' },
  { value: 'music', label: 'Music' },
];

/**
 * Renders `ITEMS` with a checkbox, a summary holding an expansion trigger, and two
 * controls in each row: Edit and Info.
 * @internal
 */
export function TestTree(props: {
  defaultExpandedValue?: string[] | undefined;
  direction?: 'ltr' | 'rtl' | undefined;
  onItemHighlighted?: Tree.Root.Props['onItemHighlighted'] | undefined;
}) {
  const grid = (
    <Tree.ActionProvider>
      <Tree.Root
        items={ITEMS}
        multiple="opt-in"
        defaultExpandedValue={props.defaultExpandedValue}
        onItemHighlighted={props.onItemHighlighted}
      >
        <Tree.List aria-label="Files">
          {(item: Item) => (
            <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
              <Tree.Checkbox data-testid={`checkbox-${item.value}`}>
                <Tree.CheckboxIndicator />
              </Tree.Checkbox>
              <Tree.Summary data-testid={`summary-${item.value}`}>
                <Tree.ItemExpansionTrigger />
                {item.label}
              </Tree.Summary>
              <Tree.Action>
                <button type="button" data-testid={`edit-${item.value}`}>
                  Edit
                </button>
              </Tree.Action>
              <Tree.Action>
                <button type="button" data-testid={`action-${item.value}`}>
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
              <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
                <Tree.Summary data-testid={`summary-${item.value}`}>
                  {item.label}
                  {item.value === 'documents' ? props.summary : null}
                </Tree.Summary>
                {item.value === 'documents' ? props.children : null}
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ActionProvider>
    </DirectionProvider>
  );
}
