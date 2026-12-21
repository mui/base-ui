'use client';
import * as React from 'react';
import type { OTPField } from '@base-ui/react/otp-field';

export function useInvalidFeedback() {
  const focusedIndexRef = React.useRef(0);
  const invalidEventRef = React.useRef<Event | null>(null);
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const [invalidPulse, setInvalidPulse] = React.useState(0);
  const [invalidIndex, setInvalidIndex] = React.useState(-1);
  const [statusMessage, setStatusMessage] = React.useState('');

  React.useEffect(() => () => clearTimeout(timeoutRef.current), []);

  function handleValueChange(_value: string, details: OTPField.Root.ChangeEventDetails) {
    // A paste can contain both accepted and rejected characters.
    if (details.event === invalidEventRef.current) {
      return;
    }

    clearTimeout(timeoutRef.current);
    setInvalidIndex(-1);
    setStatusMessage('');
  }

  function handleValueInvalid(value: string, details: OTPField.Root.InvalidEventDetails) {
    invalidEventRef.current = details.event;
    setInvalidPulse((current) => current + 1);
    setInvalidIndex(focusedIndexRef.current);
    setStatusMessage(`Unsupported characters were ignored from ${value}.`);

    // Only the styling times out. The message stays until the next accepted edit
    // so screen readers have time to announce it.
    clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setInvalidIndex(-1), 400);
  }

  return {
    focusedIndexRef,
    invalidIndex,
    invalidPulse,
    statusMessage,
    handleValueChange,
    handleValueInvalid,
  };
}
