'use client';
import * as React from 'react';
import type { OTPField } from '@base-ui/react/otp-field';

// Matches the shake animation duration.
const FEEDBACK_DURATION = 400;

export function useInvalidFeedback() {
  const focusedIndexRef = React.useRef(0);
  const invalidEventRef = React.useRef<Event | null>(null);
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const [feedback, setFeedback] = React.useState<{ index: number; pulse: number } | null>(null);

  React.useEffect(() => () => clearTimeout(timeoutRef.current), []);

  function clearInvalidFeedback() {
    clearTimeout(timeoutRef.current);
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
    clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(clearInvalidFeedback, FEEDBACK_DURATION);
  }

  return {
    focusedIndexRef,
    feedback,
    handleValueChange,
    handleValueInvalid,
  };
}
