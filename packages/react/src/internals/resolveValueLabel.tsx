'use client';
import * as React from 'react';
import { serializeValue } from './serializeValue';

type ItemRecord = Record<string, React.ReactNode>;
type ItemArray = ReadonlyArray<LabeledItem> | ReadonlyArray<Group<any>>;
type ItemsInput = ItemRecord | ItemArray | undefined;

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

function findLabeledItem(
  items: ItemArray,
  predicate: (item: LabeledItem) => boolean,
): LabeledItem | undefined {
  if (isGroupedItems(items)) {
    for (const group of items) {
      const item = group.items.find(predicate);
      if (item !== undefined) {
        return item;
      }
    }
    return undefined;
  }

  return items.find(predicate);
}

function isLabeledNullItem(item: LabeledItem) {
  return item != null && item.value == null && item.label != null;
}

/**
 * Checks if the items array contains an item with a null value that has a non-null label.
 */
export function hasNullItemLabel(items: ItemsInput): boolean {
  if (!Array.isArray(items)) {
    return items != null && 'null' in items;
  }

  return findLabeledItem(items, isLabeledNullItem) != null;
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
  if (item && typeof item === 'object' && 'value' in item && 'label' in item) {
    return serializeValue(item.value);
  }
  return serializeValue(item);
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
      label = findLabeledItem(items, (item) => item != null && item.value === itemValue)?.label;
    }
  } else if (items && Object.hasOwn(items, value)) {
    label = (items as ItemRecord)[value];
  }

  return label ?? stringifyAsLabel(value, itemToStringLabel);
}

export function resolveMultipleLabels(
  values: any[],
  items: ItemsInput,
  itemToStringLabel?: (item: any) => string,
): React.ReactNode {
  return values.reduce((acc, value, index) => {
    if (index > 0) {
      acc.push(', ');
    }
    acc.push(
      <React.Fragment key={index}>
        {resolveSelectedLabel(value, items, itemToStringLabel)}
      </React.Fragment>,
    );
    return acc;
  }, []);
}
