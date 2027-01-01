'use client';
import type * as React from 'react';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { useTimeout } from '@base-ui/utils/useTimeout';
import type { Timeout } from '@base-ui/utils/useTimeout';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { isListIndexDisabled } from '../../../internals/composite/listIndex';
import type { DisabledIndices } from '../../../internals/composite/listIndex';
import { TYPEAHEAD_RESET_MS } from '../../../internals/constants';
import { stopEvent } from '../event';

export interface UseTypeaheadProps {
  /**
   * Returns the label of the item at an index, or `null` when it has none. Labels are read one at
   * a time, so a match near the active item doesn't read the rest.
   */
  getLabel: (index: number) => string | null;
  /**
   * Returns how many items there are. Each scan calls it before `getLabel`, so it can refresh the
   * list that `getLabel` reads.
   */
  getCount: () => number;
  /**
   * Returns the index after which a new search begins. Read on keydown so the index
   * doesn't have to be known during render.
   */
  getActiveIndex: () => number | null;
  /**
   * Callback invoked with the matching index if found as the user types.
   */
  onMatch: (index: number, event: React.KeyboardEvent) => void;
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
  /** Whether a typed space also matches other whitespace in a label. Defaults to true. */
  normalizeSpaces?: boolean | undefined;
  /**
   * Whether typing keys are stopped from reaching other handlers. A Space that continues the search
   * is always stopped.
   * @default false
   */
  stopTypingKeys?: boolean | undefined;
}

export interface UseTypeaheadReturnValue {
  /**
   * Handles a key press, matching the typed string against the list.
   */
  onKeyDown: (event: React.KeyboardEvent) => void;
  /**
   * Whether Space continues a search or repeats a held key.
   * Any other Space activates the focused item or trigger.
   */
  isSearchSpace: (event: React.KeyboardEvent) => boolean;
  /**
   * Ends the typing session, so the next key press starts a new search.
   */
  endSession: () => void;
}

// A label can contain spaces that no key types, such as a non-breaking one.
function normalizeText(text: string, normalizeSpaces: boolean) {
  const lower = text.toLowerCase();
  return normalizeSpaces ? lower.replace(/\s/g, ' ') : lower;
}

/**
 * Matches items as the user types. The search resets after a one-second pause. Typing the same
 * letter again cycles through the items that start with it. Space only joins the search when an
 * item matches with it.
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

  // Keep the starting point as the highlight moves during a search.
  let startIndex = 0;
  let matchIndex = 0;

  function getMatchingIndex(string: string, start: number) {
    const {
      getCount,
      getLabel,
      elementsRef,
      disabledIndices = EMPTY_ARRAY,
      normalizeSpaces = true,
    } = getProps();

    const count = getCount();
    // Whitespace in a label only matters when the search includes whitespace too.
    const matchSpaces = normalizeSpaces && /\s/.test(string);
    const lowerString = normalizeText(string, matchSpaces);

    for (let offset = 0; offset < count; offset += 1) {
      const index = (start + offset) % count;
      if (
        normalizeText(getLabel(index) ?? '', matchSpaces).startsWith(lowerString) &&
        // `disabledIndices` is always passed, so an `aria-disabled` element isn't skipped.
        !isListIndexDisabled(elementsRef?.current ?? EMPTY_ARRAY, index, disabledIndices)
      ) {
        return index;
      }
    }

    return -1;
  }

  // Capture decides whether to suppress activation. Reuse that lookup when the same key
  // bubbles, especially for Listbox where reading a label can walk the item's DOM.
  let spaceMatch: { event: KeyboardEvent; index: number } | undefined;

  function getSpaceMatch(event: React.KeyboardEvent) {
    if (!search) {
      return -1;
    }
    if (spaceMatch?.event !== event.nativeEvent) {
      spaceMatch = { event: event.nativeEvent, index: getMatchingIndex(`${search} `, startIndex) };
    }
    return spaceMatch.index;
  }

  function isSearchSpace(event: React.KeyboardEvent) {
    return event.key === ' ' && (event.repeat || getSpaceMatch(event) !== -1);
  }

  function endSession() {
    spaceMatch = undefined;
    timeout.clear();
    search = '';
  }

  return {
    onKeyDown(event) {
      const { getActiveIndex, onMatch, stopTypingKeys } = getProps();

      const { key } = event;

      // Moving away from the match ends the search, so Space activates the new item.
      if (/^(Arrow|Home|End)/.test(key)) {
        endSession();
        return;
      }

      let index: number | undefined;
      if (key === ' ') {
        // Holding Space must not turn a search into a press on the first repeat.
        if (event.repeat) {
          stopEvent(event);
          return;
        }
        index = getSpaceMatch(event);
        spaceMatch = undefined;
        if (index === -1) {
          endSession();
          return;
        }

        stopEvent(event);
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

      if (stopTypingKeys && key !== ' ') {
        stopEvent(event);
      }

      if (!search) {
        startIndex = (getActiveIndex() ?? -1) + 1;
      } else if (search === key && getMatchingIndex(key + key, 0) === -1) {
        // Cycle on a repeated letter unless the doubled prefix itself matches an available
        // item. For example, "aa" finds Aaron, but Aaron doesn't prevent cycling with "bb".
        search = '';
        startIndex = matchIndex + 1;
      }

      search += key;
      timeout.start(TYPEAHEAD_RESET_MS, endSession);

      index ??= getMatchingIndex(search, startIndex);

      if (index !== -1) {
        onMatch(index, event);
        matchIndex = index;
      } else {
        search = '';
      }
    },

    isSearchSpace,
    endSession,
  };
}
