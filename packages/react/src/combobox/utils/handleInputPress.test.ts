import { expect, vi, describe, it } from 'vitest';
import type * as React from 'react';
import { handleInputPress } from './handleInputPress';
import type { ComboboxStore } from '../store';

describe('handleInputPress', () => {
  it('handles an event whose target is not an Element', () => {
    const focus = vi.fn();
    const preventDefault = vi.fn();
    const currentTarget = document.createElement('div');
    const textNode = document.createTextNode('padding');
    currentTarget.appendChild(textNode);
    const nativeEvent = { target: textNode } as unknown as MouseEvent;
    const event = {
      currentTarget,
      nativeEvent,
      preventDefault,
    } as unknown as React.MouseEvent<HTMLElement>;
    const store = {
      state: {
        openOnInputClick: false,
      },
      context: {
        inputRef: { current: { focus } },
      },
    } as unknown as ComboboxStore;

    handleInputPress(event, store, false);

    expect(preventDefault).toHaveBeenCalledOnce();
    expect(focus).toHaveBeenCalledOnce();
  });
});
