'use client';
import * as React from 'react';

const noop = () => {};

// eslint-disable-next-line no-restricted-syntax -- The useIsoLayoutEffect implementation.
export const useIsoLayoutEffect = typeof document !== 'undefined' ? React.useLayoutEffect : noop;
