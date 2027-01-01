'use client';
import * as React from 'react';
import { serializeValue } from './serializeValue';

type ItemRecord = Record<string, React.ReactNode>;
type ItemArray = ReadonlyArray<LabeledItem> | ReadonlyArray<Group<any>>;
type ItemsInput = ItemRecord | ItemArray | ReadonlyArray<unknown> | undefined;

interface LabeledItem {
  value: any;
  label: React.ReactNode;
}

export interface Group<Item = any> {
  [key: string]: unknown;
  items: ReadonlyArray<Item>;
}

function isGroup(item: any): item is Group<any> {
  return typeof item === 'object' && item != null && Array.isArray(item.items);
}

export function isGroupedItems(
  items: ReadonlyArray<any | Group<any>> | undefined,
): items is ReadonlyArray<Group<any>> {
  // A group must carry an actual `items` array: key presence alone would misclassify an item
  // with an unrelated or optional `items` field.
  return isGroup(items?.[0]);
}

export function flattenLeafItems<Item>(
  items: readonly Item[] | readonly Group<Item>[],
): readonly Item[] {
  return isGroupedItems(items)
    ? (items as readonly Group<Item>[]).flatMap((group) => group.items)
    : (items as readonly Item[]);
}

function someLabeledItem(items: ItemArray, predicate: (item: LabeledItem) => boolean): boolean {
  return isGroupedItems(items)
    ? items.some((group) => group.items.some(predicate))
    : items.some(predicate);
}

/**
 * Checks if the items array contains an item with a null value that has a non-null label.
 */
export function hasNullItemLabel(items: ItemsInput): boolean {
  if (!Array.isArray(items)) {
    return items != null && 'null' in items;
  }

  return someLabeledItem(items, (item) => item != null && item.value == null && item.label != null);
}

/**
 * Whether an item is in the `{ label, value }` shape that the `items` prop accepts alongside plain
 * values.
 */
function isLabeledItem(item: unknown): item is LabeledItem {
  return item != null && typeof item === 'object' && 'value' in item && 'label' in item;
}

/**
 * The value an item stands for, not serialized, so that it can be compared with a selected value.
 */
export function getItemValue(item: unknown): any {
  return isLabeledItem(item) ? item.value : item;
}

export function stringifyAsLabel(item: any, itemToStringLabel?: (item: any) => string) {
  if (itemToStringLabel && item != null) {
    return itemToStringLabel(item) ?? '';
  }
  if (item && typeof item === 'object') {
    if ('label' in item && item.label != null) {
      return String(item.label);
    }
    if ('value' in item) {
      return String(item.value);
    }
  }
  return serializeValue(item);
}

export function stringifyAsValue(item: any, itemToStringValue?: (item: any) => string) {
  if (itemToStringValue && item != null) {
    return itemToStringValue(item) ?? '';
  }
  return serializeValue(getItemValue(item));
}

export function resolveSelectedLabel(
  value: any,
  items: ItemsInput,
  itemToStringLabel?: (item: any) => string,
): React.ReactNode {
  if (itemToStringLabel && value != null) {
    return itemToStringLabel(value);
  }

  // Custom object with explicit label takes precedence
  const isObjectValue = value != null && typeof value === 'object';
  if (isObjectValue && 'label' in value && value.label != null) {
    return value.label;
  }

  let label: React.ReactNode;
  if (Array.isArray(items)) {
    if (!isObjectValue || 'value' in value) {
      const itemValue = isObjectValue ? value.value : value;
      someLabeledItem(items, (item) => {
        if (item != null && item.value === itemValue) {
          label = item.label;
          return true;
        }
        return false;
      });
    }
  } else if (items && Object.hasOwn(items, value)) {
    label = (items as ItemRecord)[value];
  }

  return label ?? stringifyAsLabel(value);
}

export function resolveMultipleLabels(
  values: any[],
  items: ItemsInput,
  itemToStringLabel?: (item: any) => string,
): React.ReactNode {
  const labels: React.ReactNode[] = [];
  values.forEach((value, index) => {
    if (index > 0) {
      labels.push(', ');
    }
    labels.push(
      <React.Fragment key={index}>
        {resolveSelectedLabel(value, items, itemToStringLabel)}
      </React.Fragment>,
    );
  });
  return labels;
}
