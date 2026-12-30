import { gridNavigation } from '../../src/utils/popups/interactions/gridNavigation';

export function gridNavigationWithColumns(cols: number): typeof gridNavigation {
  return (event, prevIndex, listRef, loopFocus, disabledIndices, minIndex, maxIndex) =>
    gridNavigation(event, prevIndex, listRef, loopFocus, disabledIndices, minIndex, maxIndex, cols);
}
