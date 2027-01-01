import { ownerDocument } from '@base-ui/utils/owner';
import { isListIndexDisabled } from '../../../internals/composite/listIndex';
import type { DisabledIndices } from '../../../internals/composite/listIndex';
import { findScrollableAncestor } from '../../scrollable';

/** The index one page away from `currentIndex`, keeping the current item in view at the edge. */
export function pageNavigation(
  list: ReadonlyArray<HTMLElement | null>,
  currentIndex: number,
  decrement: boolean,
  disabledIndices: DisabledIndices | undefined,
  minIndex: number,
  maxIndex: number,
): number {
  // Without a highlight, enter the list at the same end as the arrow keys.
  if (currentIndex < minIndex || currentIndex > maxIndex) {
    return decrement ? maxIndex : minIndex;
  }

  const edgeIndex = decrement ? minIndex : maxIndex;
  const currentItem = list[currentIndex];
  const scroller =
    currentItem && findScrollableAncestor(currentItem, ownerDocument(currentItem).body, 'vertical');

  if (!currentItem || !scroller) {
    return edgeIndex;
  }

  const pageHeight = scroller.getBoundingClientRect().height;
  const currentRect = currentItem.getBoundingClientRect();
  const step = decrement ? -1 : 1;

  let pageIndex = currentIndex;
  let distance = currentRect.height;

  for (let index = currentIndex + step; index !== edgeIndex + step; index += step) {
    if (isListIndexDisabled(list, index, disabledIndices)) {
      continue;
    }

    const rect = list[index]?.getBoundingClientRect();

    if (rect) {
      distance = decrement ? currentRect.bottom - rect.top : rect.bottom - currentRect.top;
    } else {
      // A virtualized item that isn't rendered is assumed to be as tall as the current one.
      distance += currentRect.height;
    }

    if (distance > pageHeight && pageIndex !== currentIndex) {
      break;
    }

    pageIndex = index;
  }

  return pageIndex;
}
