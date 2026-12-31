import { expect, describe, it } from 'vitest';
import * as React from 'react';
import { useSyncExternalStore } from '@base-ui/utils/useSyncExternalStore';

describe('useSyncExternalStore', () => {
  it('is the React implementation when React provides one', () => {
    expect(React.useSyncExternalStore).toBeTypeOf('function');
    expect(useSyncExternalStore).toBe(React.useSyncExternalStore);
  });
});
