'use client';
import * as React from 'react';
import { platform } from '@base-ui/utils/platform';

/**
 * Holds the text of an input while an IME composes it, so `onCommit` gets it once when the
 * composition ends rather than on every intermediate change.
 */
export function useImeComposition(
  onCommit: (value: string, event: React.SyntheticEvent<HTMLInputElement>) => void,
): UseImeCompositionReturnValue {
  const [value, setValue] = React.useState<string | null>(null);
  const composingRef = React.useRef(false);

  function bufferChange(event: React.ChangeEvent<HTMLInputElement>) {
    if (!composingRef.current) {
      return false;
    }
    setValue(event.currentTarget.value);
    return true;
  }

  return {
    value,
    onCompositionStart(event) {
      // Some Android keyboards treat all typing as one composition, so Android commits every
      // change instead.
      // https://github.com/mui/base-ui/issues/2942
      if (platform.os.android) {
        return;
      }
      composingRef.current = true;
      setValue(event.currentTarget.value);
    },
    onCompositionEnd(event) {
      if (!composingRef.current) {
        return;
      }
      composingRef.current = false;
      setValue(null);
      onCommit(event.currentTarget.value, event);
    },
    onChange(event) {
      if (!bufferChange(event)) {
        onCommit(event.currentTarget.value, event);
      }
    },
    bufferChange,
  };
}

export interface UseImeCompositionReturnValue {
  /** The text the input shows in place of its value, or `null` outside a composition. */
  value: string | null;
  onCompositionStart: (event: React.CompositionEvent<HTMLInputElement>) => void;
  onCompositionEnd: (event: React.CompositionEvent<HTMLInputElement>) => void;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  /**
   * For inputs that commit changes themselves: returns `true` during a composition, when the
   * change must not be committed.
   */
  bufferChange: (event: React.ChangeEvent<HTMLInputElement>) => boolean;
}
