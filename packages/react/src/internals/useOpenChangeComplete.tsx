'use client';
import { flushBeforePaint, lookupBatched } from './useAnimationsFinished';
import { usePopupChangeComplete } from './usePopupChangeComplete';
import type { UsePopupChangeCompleteParameters } from './usePopupChangeComplete';

/**
 * Calls the provided function when the CSS open/close animation or transition completes.
 */
export function useOpenChangeComplete(parameters: UseOpenChangeCompleteParameters) {
  usePopupChangeComplete(
    parameters,
    lookupBatched,
    parameters.batch ? flushBeforePaint : undefined,
  );
}

export interface UseOpenChangeCompleteParameters extends UsePopupChangeCompleteParameters {
  /**
   * Whether completions ready in the same microtask may be coalesced into a single commit.
   * Only safe when `onComplete` doesn't read state that another completion can change.
   * @default false
   */
  batch?: boolean | undefined;
}

export interface UseOpenChangeCompleteState {}
