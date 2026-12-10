'use client';
import * as React from 'react';
import { findLastTextNode, LIVE_REGION_MARKER } from './useInitialLiveRegionTextMutation';

function removeMarkers(text: string) {
  return text.split(LIVE_REGION_MARKER).join('');
}

/**
 * Makes a live region announce a new message whose text repeats the previous one, such as
 * "1 result." for two queries in a row. Screen readers only announce a live region when its
 * text changes, so this adds or removes an invisible Word Joiner at the end of its text.
 *
 * @param rootRef The live region.
 * @param announcement Changes with each new message, even when its text is the same.
 */
export function useRepeatedLiveRegionTextMutation(
  rootRef: React.RefObject<HTMLElement | null>,
  announcement: unknown,
) {
  const previousRef = React.useRef<{ announcement: unknown; text: string } | null>(null);

  React.useEffect(() => {
    const root = rootRef.current;
    if (root == null) {
      return;
    }
    const text = removeMarkers(root.textContent ?? '');
    const previous = previousRef.current;
    previousRef.current = { announcement, text };
    // The effect also runs on mount, twice in Strict Mode, with the same announcement.
    if (previous == null || previous.announcement === announcement || text !== previous.text) {
      return;
    }
    const textNode = findLastTextNode(root);
    if (textNode == null) {
      return;
    }
    const value = textNode.data;
    textNode.nodeValue = value.endsWith(LIVE_REGION_MARKER)
      ? value.slice(0, -LIVE_REGION_MARKER.length)
      : `${value}${LIVE_REGION_MARKER}`;
  }, [rootRef, announcement]);
}
