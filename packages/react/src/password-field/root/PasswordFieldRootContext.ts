'use client';
import * as React from 'react';
import type { PasswordFieldRoot } from './PasswordFieldRoot';

export interface PasswordFieldRootContext {
  /**
   * The Root's state, the single source of truth for the visibility, the disabled and read-only
   * states and the Field state that every part reads.
   */
  state: PasswordFieldRoot.State;
  /**
   * Requests a visibility change for the reason: the toggle flips it, a form submit hides it and a
   * form reset restores the initial visibility. Runs `onRevealedChange` and respects cancellation.
   */
  requestRevealed: (
    reason: PasswordFieldRoot.ChangeEventReason,
    event: Event,
    trigger?: Element,
  ) => void;
  /**
   * The id the input renders with, used by the toggle's `aria-controls`.
   */
  inputId: string | undefined;
  /**
   * The id the input falls back to: Root's `id`, or a generated one outside a Field. The input's
   * Field control logic resolves it against a surrounding Field.
   */
  fallbackInputId: string | undefined;
  /**
   * Publishes an id set on the input's render element, so `inputId` follows it.
   */
  setRenderedInputId: (id: string | undefined) => void;
  /**
   * The native input, which the toggle reads to keep focus on it.
   */
  inputRef: React.RefObject<HTMLInputElement | null>;
}

export const PasswordFieldRootContext = React.createContext<PasswordFieldRootContext | undefined>(
  undefined,
);

export function usePasswordFieldRootContext() {
  const context = React.useContext(PasswordFieldRootContext);

  if (context === undefined) {
    throw new Error(
      'Base UI: PasswordFieldRootContext is missing. PasswordField parts must be placed within <PasswordField.Root>.',
    );
  }

  return context;
}
