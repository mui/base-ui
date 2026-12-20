'use client';
import * as React from 'react';
import { OTPField } from '@base-ui/react/otp-field';
import { useInvalidFeedback } from '../useInvalidFeedback';
import styles from './index.module.css';

const CODE_LENGTH = 6;

function normalizeRecoveryCode(value: string) {
  return value.toUpperCase();
}

export default function OTPFieldCustomNormalizeDemo() {
  const id = React.useId();
  const descriptionId = `${id}-description`;

  const { focusedIndexRef, feedback, clearInvalidFeedback, handleValueChange, handleValueInvalid } =
    useInvalidFeedback();

  // Alternate animations so consecutive invalid edits restart the feedback.
  const invalidClassName =
    feedback && feedback.pulse % 2 === 0 ? styles.InputInvalidB : styles.InputInvalidA;

  return (
    <div className={styles.Field}>
      <label htmlFor={id} className={styles.Label}>
        Recovery code
      </label>
      <OTPField.Root
        id={id}
        length={CODE_LENGTH}
        validationType="alphanumeric"
        normalizeValue={normalizeRecoveryCode}
        onValueChange={handleValueChange}
        onValueInvalid={handleValueInvalid}
        aria-describedby={descriptionId}
        className={styles.Root}
      >
        {Array.from({ length: CODE_LENGTH }, (_, index) => (
          <OTPField.Input
            key={index}
            className={`${styles.Input} ${feedback?.index === index ? invalidClassName : ''}`.trim()}
            aria-label={index === 0 ? undefined : `Character ${index + 1} of ${CODE_LENGTH}`}
            onFocus={() => {
              focusedIndexRef.current = index;
            }}
            onAnimationEnd={feedback?.index === index ? clearInvalidFeedback : undefined}
          />
        ))}
      </OTPField.Root>
      <p id={descriptionId} className={styles.Description}>
        Letters and digits only. Letters are converted to uppercase.
      </p>
      <span aria-live="polite" className={styles.ScreenReaderOnly}>
        {feedback && 'Some characters were ignored. Enter six letters or digits.'}
      </span>
    </div>
  );
}
