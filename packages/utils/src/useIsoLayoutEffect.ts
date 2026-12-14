'use client';
import * as React from 'react';

const noop = () => {};

// eslint-disable-next-line mui/no-react-use-layout-effect -- Use `React.useLayoutEffect` when a document is available.
export const useIsoLayoutEffect = typeof document !== 'undefined' ? React.useLayoutEffect : noop;
