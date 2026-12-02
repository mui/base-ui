'use client';
import * as React from 'react';
import type { FieldControlState } from './FieldControl';

/**
 * Set by a component that runs `useFieldControl` around a render element, such as
 * `PasswordField.Input`. A `Field.Control` or Input used as that render element receives the
 * owner's id, Field props and handlers, so it passes them through instead of registering with the
 * Field and handling its events a second time. Holds the owner's state for its style callbacks.
 * `Field.Root` resets it, so a separate field in a render callback is unaffected.
 */
export const FieldControlOwnerContext = React.createContext<FieldControlState | undefined>(
  undefined,
);
