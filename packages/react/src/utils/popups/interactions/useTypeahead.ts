'use client';
import type * as React from 'react';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { useTimeout } from '@base-ui/utils/useTimeout';
import type { Timeout } from '@base-ui/utils/useTimeout';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { isListIndexDisabled } from '../../../internals/composite/listIndex';
import type { DisabledIndices } from '../../../internals/composite/listIndex';
import { stopEvent } from '../event';

export interface UseTypeaheadProps {
  /**
   * Returns the label of the item at an index, or `null` when it has none. Labels are read one at
   * a time, so a match near the active item doesn't read the rest.
   */
  getLabel: (index: number) => string | null;
  /**
   * Returns how many items there are.
   */
  getCount: () => number;
  /**
   * Returns the index of the active (focused or highlighted) item in the list. It's read when a
   * key is pressed, so the active item doesn't have to be known during render.
   */
  getActiveIndex: () => number | null;
  /**
   * Callback invoked with the matching index if found as the user types.
   */
  onMatch?: ((index: number, event: React.KeyboardEvent) => void) | undefined;
  /**
   * Optional list of item elements, by index.
   * When an element exists for an index, typeahead skips it if it is hidden by
   * `display: none`, `visibility: hidden|collapse`, other browser-reported
   * visibility checks, or native disabled state.
   */
  elementsRef?: React.RefObject<Array<HTMLElement | null>> | undefined;
  /**
   * Indices that are disabled, either as an array or a predicate (the same shape as
   * `useListNavigation`'s `disabledIndices`). Disabled items are skipped while matching,
   * so a single keypress advances to the next selectable item (matching native `<select>`
   * and arrow-key navigation). The explicit disabled check doesn't read `elementsRef`, so
   * consumers whose items stay mounted-but-hidden while closed can still skip disabled items
   * without passing `elementsRef`.
   */
  disabledIndices?: DisabledIndices | undefined;
  /**
   * Callback invoked with the current typing activity as the user types.
   */
  onTyping?: ((isTyping: boolean) => void) | undefined;
  /**
   * The number of milliseconds to wait before resetting the typed string.
   * @default 750
   */
  resetMs?: number | undefined;
  /**
   * The index of the selected item in the list, if available.
   * @default null
   */
  selectedIndex?: number | null | undefined;
  /**
   * Whether typing keys are stopped from reaching other handlers. Space is always stopped while
   * the user is typing.
   * @default false
   */
  stopTypingKeys?: boolean | undefined;
}

export interface UseTypeaheadReturnValue {
  /**
   * Handles a key press, matching the typed string against the list.
   */
  onKeyDown: (event: React.KeyboardEvent) => void;
  /** Whether a key would continue an existing search. */
  isTyping: () => boolean;
  /**
   * Ends the typing session, so the next key press starts a new search from the active item.
   */
  endSession: () => void;
  /**
   * Ends the typing session and forgets the last match.
   */
  reset: () => void;
}

/**
 * Matches items as the user types. Keys typed in quick succession build one search, which
 * starts from the item after the active one and resets after a pause. Typing the same letter
 * again cycles through the items that start with it.
 */
export function useTypeahead(props: UseTypeaheadProps): UseTypeaheadReturnValue {
  const timeout = useTimeout();
  const getProps = useStableCallback(() => props);
  return useRefWithInit(() => createTypeahead(timeout, getProps)).current;
}

function createTypeahead(
  timeout: Timeout,
  getProps: () => UseTypeaheadProps,
): UseTypeaheadReturnValue {
  let search = '';
  // Where the current search starts, after the item that was active when it began.
  let startIndex = 0;
  let matchIndex = 0;

  function setTyping(typing: boolean) {
    getProps().onTyping?.(typing);
  }

  function getMatchingIndex(string: string, start: number) {
    const { getCount, getLabel, elementsRef, disabledIndices = EMPTY_ARRAY } = getProps();
    const count = getCount();
    const lowerString = string.toLowerCase();

    for (let offset = 0; offset < count; offset += 1) {
      const index = (start + offset) % count;
      if (
        getLabel(index)?.toLowerCase().startsWith(lowerString) &&
        // `disabledIndices` is always passed, so an `aria-disabled` element isn't skipped.
        !isListIndexDisabled(elementsRef?.current ?? EMPTY_ARRAY, index, disabledIndices)
      ) {
        return index;
      }
    }
    return -1;
  }

  function endSession() {
    timeout.clear();
    search = '';
    setTyping(false);
  }

  return {
    onKeyDown(event) {
      const { getActiveIndex, onMatch, resetMs = 750, selectedIndex, stopTypingKeys } = getProps();
      const { key } = event;
      const isSpace = key === ' ';

      if (search) {
        if (isSpace) {
          // Space should continue the in-progress typeahead session.
          stopEvent(event);
          setTyping(true);
        } else if (search[0] !== ' ' && getMatchingIndex(search, 0) === -1) {
          setTyping(false);
        }
      }

      if (
        // Character key.
        key.length !== 1 ||
        // Modifier key.
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return;
      }

      if (stopTypingKeys && !isSpace) {
        stopEvent(event);
        setTyping(true);
      }

      if (!search) {
        startIndex = (selectedIndex ?? getActiveIndex() ?? -1) + 1;
      } else if (search === key && getMatchingIndex(key + key, 0) === -1) {
        // Cycle on a repeated letter unless the doubled prefix itself matches an available
        // item. For example, "aa" finds Aaron, but Aaron doesn't prevent cycling with "bb".
        search = '';
        startIndex = matchIndex + 1;
      }

      search += key;
      timeout.start(resetMs, endSession);

      const index = getMatchingIndex(search, startIndex);
      if (index !== -1) {
        onMatch?.(index, event);
        matchIndex = index;
      } else if (!isSpace) {
        search = '';
        setTyping(false);
      }
    },
    isTyping: () => search !== '',
    endSession,
    reset() {
      timeout.clear();
      matchIndex = 0;
      if (search) {
        endSession();
      }
    },
  };
}
