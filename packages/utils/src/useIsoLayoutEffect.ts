'use client';
import * as React from 'react';

const noop = () => {};

// eslint-disable-next-line no-restricted-syntax -- Use `React.useLayoutEffect` when a document is available.
export const useIsoLayoutEffect = typeof document !== 'undefined' ? React.useLayoutEffect : noop;
