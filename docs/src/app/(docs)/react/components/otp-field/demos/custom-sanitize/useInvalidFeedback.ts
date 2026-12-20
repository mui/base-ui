'use client';
import * as React from 'react';
import type { OTPField } from '@base-ui/react/otp-field';

export function useInvalidFeedback() {
  const focusedIndexRef = React.useRef(0);
  const invalidEventRef = React.useRef<Event | null>(null);
  const [feedback, setFeedback] = React.useState<{ index: number; pulse: number } | null>(null);

  function clearInvalidFeedback() {
    invalidEventRef.current = null;
    setFeedback(null);
  }

  function handleValueChange(_value: string, details: OTPField.Root.ChangeEventDetails) {
    // A paste can contain both accepted and rejected characters.
    if (details.event !== invalidEventRef.current) {
      clearInvalidFeedback();
    }
  }

  function handleValueInvalid(_value: string, details: OTPField.Root.InvalidEventDetails) {
    invalidEventRef.current = details.event;
    const index = focusedIndexRef.current;
    setFeedback((previous) => ({ index, pulse: (previous?.pulse ?? 0) + 1 }));
  }

  return {
    focusedIndexRef,
    feedback,
    clearInvalidFeedback,
    handleValueChange,
    handleValueInvalid,
  };
}
